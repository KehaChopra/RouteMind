import assert from "node:assert/strict"
import { test } from "node:test"
import { createAiPipeline } from "../ai-pipeline.mjs"
import { openDatabase } from "../database.mjs"
import { syntheticScenario } from "../graph-model.mjs"
import { aiMethod, buildPlan, checkConstraints, clock } from "../planner.mjs"
import { addTestOrder, addTestVehicle } from "../test-fixtures.mjs"

const date = "2000-01-01"
const fleet = {
  drivers: ["A", "B"].map((id) => ({ id, name: id, status: "Available", shiftStart: "09:00", shiftEnd: "13:30" })),
  vehicles: ["A", "B"].map((id) => ({ id, driverId: id, status: "Available", capacity: 100 })),
}
const penalty = { High: 3, Standard: 2, Low: 1 }

function scenario(seed) {
  const graph = syntheticScenario(seed)
  const positions = new Map(graph.nodes.map((node) => [node.id, node.location]))
  const orders = graph.nodes.map((node) => ({
    id: node.id, date, address: node.id, status: "Unassigned", priority: node.priorityLabel,
    windowStart: clock(node.start), windowEnd: clock(node.end),
    window: `${clock(node.start)}–${clock(node.end)}`, loadValue: node.load, serviceMinutes: node.service,
  }))
  return { orders, travel: { ...graph, find: (id) => positions.get(id) } }
}

const cost = (plan, orders) => {
  const priorities = new Map(orders.map((order) => [order.id, order.priority]))
  return plan.unassigned.reduce((sum, item) => sum + penalty[priorities.get(item.orderId)] * 10000, 0) +
    plan.routes.reduce((sum, route) => sum + route.distanceKm, 0)
}

test("the GNN + MIDEA pipeline returns feasible plans that are never worse than GNN-guided greedy", () => {
  const optimizeOrder = createAiPipeline("python3", { maxEvaluations: 600 })
  for (const seed of [1001, 1007, 1018, 1029, 1040]) {
    const { orders, travel } = scenario(seed)
    const baseline = buildPlan(date, orders, fleet, travel, "graph")
    const plan = buildPlan(date, orders, fleet, { ...travel, optimizeOrder }, "midea")
    assert.equal(plan.method, aiMethod)
    assert.deepEqual(checkConstraints(plan.routes), [])
    assert.ok(cost(plan, orders) <= cost(baseline, orders) + 1e-9, `seed ${seed}`)
    assert.equal(plan.optimization.pipeline, "Python GNN + MIDEA")
    assert.equal(plan.optimization.graph.nodes, orders.length + 1)
    assert.ok(plan.optimization.stats.generations > 0)
    // History starts at the GNN-guided plan and never gets worse; every order has a GNN score.
    const history = plan.optimization.stats.history
    assert.deepEqual(history[0], [plan.optimization.baseline.assigned, plan.optimization.baseline.distanceKm])
    assert.equal(history.length, plan.optimization.stats.generations + 2)
    assert.deepEqual(history.at(-1), [plan.optimization.selected.assigned, plan.optimization.selected.distanceKm])
    assert.equal(Object.keys(plan.optimization.scores).length, orders.length)
    // The Python decoder and the Node planner agree on the selected plan's distance.
    const distance = plan.routes.reduce((sum, route) => sum + route.distanceKm, 0)
    assert.ok(Math.abs(distance - plan.optimization.selected.distanceKm) < 1e-6, `seed ${seed}`)
  }
})

test("the constraint check reports capacity, window and shift violations", () => {
  const violations = checkConstraints([{
    vehicleId: "V1", capacityKg: 50, loadKg: 60, shiftEnd: "12:00", returnAt: "12:30",
    stops: [{ orderId: "O1", eta: "11:00", window: "09:00–10:00" }, { orderId: "O2", eta: "08:00", window: "09:00–10:00", completedAt: "08:00" }],
  }])
  assert.equal(violations.length, 3)
})

test("generation, manual replanning and delay replanning all run the Python pipeline", async () => {
  let calls = 0
  const pipeline = createAiPipeline("python3", { maxEvaluations: 200 })
  const db = openDatabase(":memory:", { optimizeRoutes: (problem) => (calls++, pipeline(problem)) })
  try {
    const day = "2026-11-01"
    const vehicle = addTestVehicle(db)
    const first = addTestOrder(db, day)
    const initial = await db.delivery.generate(day, "demo")
    assert.equal(initial.status, 201)
    assert.equal(initial.plan.method, aiMethod)
    const revised = await db.delivery.replan(day, initial.plan.id)
    assert.equal(revised.plan.method, aiMethod)
    const delayed = db.delivery.record({ date: day, planId: revised.plan.id, vehicleId: vehicle.id, type: "delay", minutes: 15 })
    assert.equal(delayed.status, 201)
    assert.equal(delayed.plan.routes[0].stops[0].orderId, first.id)
    assert.equal(delayed.plan.routes[0].stops[0].eta, "09:27")
    assert.equal(calls, 3)
  } finally {
    db.close()
  }
})

test("a missing Python executable falls back to GNN-guided greedy insertion", async () => {
  const db = openDatabase(":memory:", { optimizeRoutes: createAiPipeline("/nonexistent/routemind-python") })
  try {
    const day = "2026-11-01"
    addTestVehicle(db)
    addTestOrder(db, day)
    const result = await db.delivery.generate(day, "demo")
    assert.equal(result.status, 201)
    assert.equal(result.plan.method, "GNN-assisted greedy insertion")
    assert.equal(result.plan.optimization.pipeline, "JavaScript fallback")
    assert.match(result.plan.optimization.note, /could not run/)
  } finally {
    db.close()
  }
})
