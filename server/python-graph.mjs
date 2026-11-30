import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const script = fileURLToPath(new URL("./python/graph_model.py", import.meta.url))

export function pythonGraphScores(nodes, travel, executable = "python3") {
  if (nodes.length === 0) return new Map()
  const payload = {
    nodes: nodes.map(({ start, end, service, demand = 0, priority = 0.5 }) => ({ start, end, service, demand, priority })),
    depotMinutes: nodes.map((node) => travel.leg(travel.depot, node.location)?.minutes ?? null),
    travelMinutes: nodes.map((from) => nodes.map((to) => travel.leg(from.location, to.location)?.minutes ?? null)),
  }
  const result = spawnSync(executable, [script], {
    input: JSON.stringify(payload), encoding: "utf8", timeout: 3000, killSignal: "SIGKILL", maxBuffer: 64 * 1024,
  })
  if (result.error || result.status !== 0) {
    throw new Error("The Python graph scorer could not run. Check ROUTEMIND_PYTHON and retry.", { cause: result.error })
  }
  const scores = JSON.parse(result.stdout)
  if (!Array.isArray(scores) || scores.length !== nodes.length ||
    scores.some((score) => !Number.isFinite(score) || score < 0 || score > 1)) {
    throw new Error("The Python graph scorer returned invalid scores.")
  }
  return new Map(nodes.map((node, index) => [node.id, scores[index]]))
}
