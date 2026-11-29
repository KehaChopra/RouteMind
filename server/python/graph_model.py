"""Score delivery conflicts using RouteMind's one-layer graph model."""

import json
import math
import sys
from pathlib import Path


def sigmoid(value):
    return 1 / (1 + math.exp(-value))


def predict(weights, features):
    return sigmoid(sum(weight * value for weight, value in zip(weights, features)))


def graph_features(nodes, depot_minutes, travel_minutes):
    own = [
        [
            min(1, (node["end"] - node["start"]) / 120),
            min(1, node["end"] / 1440),
            min(1, node["service"] / 60),
            min(1, (120 if minutes is None else minutes) / 120),
        ]
        for node, minutes in zip(nodes, depot_minutes)
    ]
    for index, row in enumerate(travel_minutes):
        message = [0.0] * 4
        total = 0.0
        for neighbor, minutes in enumerate(row):
            if neighbor == index or minutes is None:
                continue
            weight = 1 / (1 + minutes / 20)
            total += weight
            for feature in range(4):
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
        nodes.append({"start": start, "end": start + 15 + random(85), "service": 5 + random(16)})
        random(36)  # Match the load draw in the shared synthetic scenarios.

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

    weights = [0.0] * 9
    for epoch in range(30):
        rate = 0.12 / (1 + epoch / 10)
        for features, target in examples:
            error = predict(weights, features) - target
            for index, value in enumerate(features):
                weights[index] -= rate * error * value
    return weights


def score_graph(graph, weights):
    features = graph_features(graph["nodes"], graph["depotMinutes"], graph["travelMinutes"])
    return [predict(weights, row) for row in features]


if __name__ == "__main__":
    if sys.argv[1:] == ["--train"]:
        json.dump(train(), sys.stdout, indent=2, allow_nan=False)
        print()
    else:
        weights_path = Path(__file__).with_name("graph_weights.json")
        weights = json.loads(weights_path.read_text(encoding="utf-8"))
        if len(weights) != 9 or not all(math.isfinite(weight) for weight in weights):
            raise ValueError("Expected nine finite graph model weights")
        json.dump(score_graph(json.load(sys.stdin), weights), sys.stdout, allow_nan=False)
