"""RouteMind's graph neural network (GNN) layer.

The delivery network is a graph: the depot and every delivery location are
nodes, and travel connections are edges weighted by travel time. Each node
carries six features (time-window width, window end, service time, travel time
from the depot, demand relative to the largest vehicle, and priority). One
graph-convolution layer averages each node's neighbours, weighted by how close
they are, and a learned logistic layer scores how likely the delivery is to
conflict with other deliveries. The MIDEA pipeline uses these scores to seed
its search.
"""

import json
import math
import sys
from pathlib import Path

FEATURES = 6
WEIGHT_COUNT = 1 + 2 * FEATURES
PRIORITY_VALUE = {"High": 1.0, "Standard": 0.5, "Low": 0.0}


def sigmoid(value):
    return 1 / (1 + math.exp(-value))


def predict(weights, features):
    return sigmoid(sum(weight * value for weight, value in zip(weights, features)))


def node_features(node, depot_minutes):
    return [
        min(1, (node["end"] - node["start"]) / 120),
        min(1, node["end"] / 1440),
        min(1, node["service"] / 60),
        min(1, (120 if depot_minutes is None else depot_minutes) / 120),
        min(1, node.get("demand", 0)),
        node.get("priority", 0.5),
    ]


def graph_features(nodes, depot_minutes, travel_minutes):
    own = [node_features(node, minutes) for node, minutes in zip(nodes, depot_minutes)]
    for index, row in enumerate(travel_minutes):
        message = [0.0] * FEATURES
        total = 0.0
        for neighbor, minutes in enumerate(row):
            if neighbor == index or minutes is None:
                continue
            weight = 1 / (1 + minutes / 20)
            total += weight
            for feature in range(FEATURES):
                message[feature] += weight * own[neighbor][feature]
        yield [1, *own[index], *(value / total if total else 0 for value in message)]


def synthetic_graph(seed):
    state = seed

    def random(limit):
        nonlocal state
        state = (1664525 * state + 1013904223) % (2**32)
        return state * limit // (2**32)

    nodes, positions = [], []
    for _ in range(8):
        start = 540 + random(190)
        positions.append((random(28) - 14, random(28) - 14))
        end = start + 15 + random(85)
        service = 5 + random(16)
        load = 10 + random(36)
        priority = [1.0, 0.5, 0.0][random(3)]
        nodes.append({"start": start, "end": end, "service": service, "demand": load / 100, "priority": priority})

    def minutes(first, second):
        return 2 * (abs(first[0] - second[0]) + abs(first[1] - second[1]))

    return (
        nodes,
        [minutes((0, 0), point) for point in positions],
        [[minutes(first, second) for second in positions] for first in positions],
    )


def train():
    examples = []
    for seed in range(1, 97):
        nodes, depot, travel = synthetic_graph(seed)

        def fits_before(first, second):
            a, b = nodes[first], nodes[second]
            arrival = max(540 + depot[first], a["start"])
            return arrival <= a["end"] and max(
                arrival + a["service"] + travel[first][second], b["start"]
            ) <= b["end"]

        for index, features in enumerate(graph_features(nodes, depot, travel)):
            conflicts = sum(
                not fits_before(index, other) and not fits_before(other, index)
                for other in range(len(nodes))
                if other != index
            )
            examples.append((features, conflicts / (len(nodes) - 1)))

    weights = [0.0] * WEIGHT_COUNT
    for epoch in range(30):
        rate = 0.12 / (1 + epoch / 10)
        for features, target in examples:
            error = predict(weights, features) - target
            for index, value in enumerate(features):
                weights[index] -= rate * error * value
    return weights


def load_weights():
    weights_path = Path(__file__).with_name("graph_weights.json")
    weights = json.loads(weights_path.read_text(encoding="utf-8"))
    if len(weights) != WEIGHT_COUNT or not all(math.isfinite(weight) for weight in weights):
        raise ValueError("Expected %d finite graph model weights" % WEIGHT_COUNT)
    return weights


def score_graph(graph, weights):
    features = graph_features(graph["nodes"], graph["depotMinutes"], graph["travelMinutes"])
    return [predict(weights, row) for row in features]


if __name__ == "__main__":
    if sys.argv[1:] == ["--train"]:
        json.dump(train(), sys.stdout, indent=2, allow_nan=False)
        print()
    else:
        json.dump(score_graph(json.load(sys.stdin), load_weights()), sys.stdout, allow_nan=False)
