import assert from "node:assert/strict"
import { test } from "node:test"
import { openDatabase } from "../database.mjs"
import { graphScores, syntheticScenario } from "../graph-model.mjs"
import { pythonGraphScores } from "../python-graph.mjs"
import { addTestOrder, addTestVehicle } from "../test-fixtures.mjs"

test("Python matches JavaScript on held-out graphs and missing travel connections", () => {
  for (const seed of [1001, 1018, 1040]) {
    const graph = syntheticScenario(seed)
    const travel = {
      ...graph,
      leg: (from, to) => from === graph.nodes[0].location || to === graph.nodes[1].location
        ? null
        : graph.leg(from, to),
    }
    for (const estimates of [graph, travel]) {
      const expected = graphScores(graph.nodes, estimates)
      const actual = pythonGraphScores(graph.nodes, estimates)
      assert.equal(actual.size, expected.size)
      for (const [id, score] of expected) {
        assert.ok(Math.abs(actual.get(id) - score) < 1e-12, `seed ${seed}, order ${id}`)
      }
    }
  }
  assert.deepEqual(pythonGraphScores([], {}), new Map())
})

test("the Python backend participates in plan generation, manual replanning and delay replanning", async () => {
  let calls = 0
  const scoreGraph = (nodes, travel) => {
    calls++
    return pythonGraphScores(nodes, travel)
  }
  const db = openDatabase(":memory:", { scoreGraph })
  try {
    const date = "2026-11-01"
    const vehicle = addTestVehicle(db)
    const first = addTestOrder(db, date)
    const initial = await db.delivery.generate(date, "demo", "graph")
    assert.equal(initial.status, 201)
    assert.match(initial.plan.method, /GNN/)
    const revised = await db.delivery.replan(date, initial.plan.id)
    assert.equal(revised.status, 201)
    const delayed = db.delivery.record({
      date, planId: revised.plan.id, vehicleId: vehicle.id, type: "delay", minutes: 15,
    })
    assert.equal(delayed.status, 201)
    assert.equal(delayed.plan.routes[0].stops[0].orderId, first.id)
    assert.equal(delayed.plan.routes[0].stops[0].eta, "09:27")
    assert.equal(calls, 3)
  } finally {
    db.close()
  }
})

test("a missing Python executable leaves the previous plan intact", async () => {
  const db = openDatabase(":memory:", {
    scoreGraph: (nodes, travel) => pythonGraphScores(nodes, travel, "/nonexistent/routemind-python"),
  })
  try {
    const date = "2026-11-01"
    addTestVehicle(db)
    addTestOrder(db, date)
    const original = await db.delivery.generate(date, "demo", "greedy")
    await assert.rejects(db.delivery.generate(date, "demo", "graph"), /Python graph scorer could not run/)
    assert.deepEqual(db.plans.list(date), [original.plan])
  } finally {
    db.close()
  }
})
