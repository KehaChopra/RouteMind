"""RouteMind's Python AI route-optimization pipeline (DFD process 4.4-4.7).

Reads a validated planning problem as JSON on stdin and writes the result as
JSON on stdout:

  4.4 Build delivery graph  - depot and deliveries as nodes, travel as edges
  4.5 GNN + MIDEA pipeline  - GNN scores nodes, MIDEA searches route orders
  4.6 Check constraints     - the decoder only builds feasible routes; the
                              Node.js backend re-checks the chosen plan
  4.7 Calculate metrics     - distance, duration and assignment counts

Uses only the Python standard library (Python 3.9+).
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from graph_model import PRIORITY_VALUE, load_weights, score_graph  # noqa: E402
from midea import RoutingProblem, optimise  # noqa: E402


def build_delivery_graph(payload):
    """4.4: turn orders and the travel matrix into GNN node and edge inputs."""
    orders = payload["orders"]
    capacity = max([route["capacity"] for route in payload["routes"]] or [1]) or 1
    nodes = [
        {
            "start": order["start"],
            "end": order["end"],
            "service": order["service"],
            "demand": order["load"] / capacity,
            "priority": PRIORITY_VALUE.get(order["priority"], 0.5),
        }
        for order in orders
    ]
    depot = payload["depot"]
    minutes = payload["minutes"]
    depot_minutes = [minutes[depot][order["loc"]] for order in orders]
    travel_minutes = [[minutes[first["loc"]][second["loc"]] for second in orders] for first in orders]
    edges = sum(
        1
        for row_index, row in enumerate(travel_minutes)
        for column, value in enumerate(row)
        if row_index != column and value is not None
    )
    return {"nodes": nodes, "depotMinutes": depot_minutes, "travelMinutes": travel_minutes}, edges


def run(payload):
    graph, edges = build_delivery_graph(payload)
    scores = score_graph(graph, load_weights()) if graph["nodes"] else []
    problem = RoutingProblem(payload)
    candidates, baseline, stats = optimise(
        problem,
        scores,
        seed=payload.get("seed", 7),
        max_evaluations=payload.get("maxEvaluations", 1500),
        time_budget_ms=payload.get("timeBudgetMs", 4000),
    )
    orders = payload["orders"]
    return {
        "graph": {"nodes": len(orders) + 1, "edges": edges},
        "scores": {order["id"]: score for order, score in zip(orders, scores)},
        "candidates": [
            dict(candidate, order=[orders[index]["id"] for index in candidate["order"]])
            for candidate in candidates
        ],
        "baseline": baseline,
        "stats": stats,
    }


if __name__ == "__main__":
    json.dump(run(json.load(sys.stdin)), sys.stdout, allow_nan=False)
