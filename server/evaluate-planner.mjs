import { performance } from "node:perf_hooks"
import { createAiPipeline } from "./ai-pipeline.mjs"
import { buildPlan, checkConstraints, clock } from "./planner.mjs"
import { syntheticScenario } from "./graph-model.mjs"

const date = "2000-01-01"
const fleet = {
  drivers: ["A", "B"].map((id) => ({ id, name: id, status: "Available", shiftStart: "09:00", shiftEnd: "13:30" })),
  vehicles: ["A", "B"].map((id) => ({ id, driverId: id, status: "Available", capacity: 100 })),
}
const optimizeOrder = createAiPipeline(process.env.ROUTEMIND_PYTHON ?? "python3")
const strategies = ["greedy", "graph", "midea"]
const labels = { greedy: "Greedy insertion", graph: "GNN-assisted greedy", midea: "GNN + MIDEA (Python)" }
const totals = strategies.map((strategy) => ({
  method: labels[strategy], assigned: 0, unassigned: 0, highPriorityUnassigned: 0, distanceKm: 0, violations: 0, plannerMs: 0,
}))

for (let seed = 1001; seed <= 1040; seed++) {
  const graph = syntheticScenario(seed)
  const positions = new Map(graph.nodes.map((node) => [node.id, node.location]))
  const travel = { ...graph, find: (id) => positions.get(id), optimizeOrder }
  const orders = graph.nodes.map((node) => ({
    id: node.id, date, address: node.id, status: "Unassigned", priority: node.priorityLabel,
    windowStart: clock(node.start), windowEnd: clock(node.end),
    window: `${clock(node.start)}–${clock(node.end)}`, loadValue: node.load, serviceMinutes: node.service,
  }))
  const high = new Set(orders.filter((order) => order.priority === "High").map((order) => order.id))
  strategies.forEach((strategy, index) => {
    const total = totals[index]
    const started = performance.now()
    const plan = buildPlan(date, orders, fleet, travel, strategy)
    total.plannerMs += performance.now() - started
    total.unassigned += plan.unassigned.length
    total.highPriorityUnassigned += plan.unassigned.filter((item) => high.has(item.orderId)).length
    total.assigned += plan.orderCount - plan.unassigned.length
    total.distanceKm += plan.routes.reduce((sum, route) => sum + route.distanceKm, 0)
    total.violations += checkConstraints(plan.routes).length
  })
}

console.log("40 held-out synthetic scenarios (8 orders, 2 vehicles each). Distance covers assigned orders only.")
console.table(totals.map((total) => ({
  ...total, distanceKm: Number(total.distanceKm.toFixed(1)), plannerMs: Number(total.plannerMs.toFixed(1)),
})))
