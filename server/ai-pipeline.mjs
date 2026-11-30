import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const script = fileURLToPath(new URL("./python/route_pipeline.py", import.meta.url))

// Node.js → Python AI/ML service bridge. Sends the delivery graph inputs and returns MIDEA route candidates.
export function createAiPipeline(executable = "python3", { maxEvaluations = 1500, timeBudgetMs = 4000 } = {}) {
  return (problem) => {
    const result = spawnSync(executable, [script], {
      input: JSON.stringify({ ...problem, seed: 7, maxEvaluations, timeBudgetMs }),
      encoding: "utf8", timeout: timeBudgetMs + 10000, killSignal: "SIGKILL", maxBuffer: 1024 * 1024,
    })
    if (result.error || result.status !== 0) {
      throw new Error("The Python GNN + MIDEA pipeline could not run. Check ROUTEMIND_PYTHON.", { cause: result.error })
    }
    const output = JSON.parse(result.stdout)
    const ids = new Set(problem.orders.map((order) => order.id))
    if (!Array.isArray(output.candidates) || !output.candidates.length || output.candidates.some((candidate) =>
      !Array.isArray(candidate.order) || candidate.order.length !== ids.size ||
      candidate.order.some((id) => !ids.has(id)) || !Number.isFinite(candidate.fitness))) {
      throw new Error("The Python GNN + MIDEA pipeline returned invalid route candidates.")
    }
    return output
  }
}
