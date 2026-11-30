"""MIDEA route search for RouteMind.

MIDEA (Mixture-based Iterated Density-Estimation Evolutionary Algorithm,
Bosman & Thierens) keeps a population of candidate solutions. Each generation
it selects the best candidates, clusters them, fits a probability distribution
(a factorised normal) to each cluster and samples new candidates from that
mixture. Here a candidate is a vector of random keys, one per delivery. Sorting
the keys gives the order in which deliveries are inserted into vehicle routes.

The decoder only builds routes that satisfy the hard constraints (vehicle
capacity, delivery windows, driver shift end and road connectivity). A delivery
that cannot be placed stays unassigned, and the fitness penalty feeds that
violation back into the search so later generations favour orders that fit.
"""

import math
import random as random_module
import time

PRIORITY_RANK = {"High": 0, "Standard": 1, "Low": 2}
PRIORITY_PENALTY = {"High": 3, "Standard": 2, "Low": 1}
UNASSIGNED_PENALTY = 10000


class RoutingProblem:
    def __init__(self, payload):
        self.minutes = payload["minutes"]
        self.km = payload["km"]
        self.depot = payload["depot"]
        self.routes = payload["routes"]
        self.orders = payload["orders"]

    def leg(self, origin, destination):
        minutes = self.minutes[origin][destination]
        distance = self.km[origin][destination]
        if minutes is None or distance is None:
            return None
        return minutes, distance

    def schedule(self, route, stops):
        """Mirror of the Node planner's schedule(): None when any hard limit fails."""
        current = route["readyAt"]
        location = route["start"]
        distance = 0.0
        for index in stops:
            order = self.orders[index]
            leg = self.leg(location, order["loc"])
            if leg is None:
                return None
            current = max(current + leg[0], order["start"])
            if current > order["end"]:
                return None
            current += order["service"]
            distance += leg[1]
            location = order["loc"]
        back = self.leg(location, self.depot)
        if back is None:
            return None
        return_time = current + back[0]
        if return_time > route["shiftEnd"]:
            return None
        return distance + back[1], return_time - route["readyAt"]

    def decode(self, sequence):
        """Cheapest feasible insertion in the given order, matching the Node planner."""
        states = []
        for route in self.routes:
            empty = self.schedule(route, [])
            states.append({"stops": [], "load": route["load"], "schedule": empty})
        unassigned = []
        for index in sequence:
            order = self.orders[index]
            best = None
            for route, state in zip(self.routes, states):
                if state["load"] + order["load"] - route["capacity"] > 1e-9:
                    continue
                base = state["schedule"][0] if state["schedule"] else 0
                for position in range(len(state["stops"]) + 1):
                    stops = state["stops"][:position] + [index] + state["stops"][position:]
                    result = self.schedule(route, stops)
                    if result is None:
                        continue
                    added = result[0] - base
                    if best is None or added < best[0] or (added == best[0] and result[1] < best[3][1]):
                        best = (added, state, stops, result)
            if best is None:
                unassigned.append(index)
                continue
            _, state, stops, result = best
            state["stops"] = stops
            state["schedule"] = result
            state["load"] += order["load"]
        distance = sum(state["schedule"][0] for state in states if state["stops"])
        duration = sum(state["schedule"][1] for state in states if state["stops"])
        penalty = sum(PRIORITY_PENALTY.get(self.orders[index]["priority"], 2) for index in unassigned)
        return {
            "fitness": penalty * UNASSIGNED_PENALTY + distance + duration / 1000,
            "assigned": len(sequence) - len(unassigned),
            "unassigned": len(unassigned),
            "distanceKm": round(distance, 3),
            "durationMinutes": duration,
        }


def keys_to_sequence(keys):
    return tuple(sorted(range(len(keys)), key=lambda index: (keys[index], index)))


def baseline_sequence(orders, scores):
    """The GNN-guided order used by the greedy planner: priority, GNN score, deadline."""
    return tuple(sorted(
        range(len(orders)),
        key=lambda index: (
            PRIORITY_RANK.get(orders[index]["priority"], 1),
            -scores[index],
            orders[index]["end"],
            orders[index]["id"],
        ),
    ))


def sequence_to_keys(sequence):
    keys = [0.0] * len(sequence)
    for rank, index in enumerate(sequence):
        keys[index] = (rank + 0.5) / len(sequence)
    return keys


def distance_squared(first, second):
    return sum((a - b) ** 2 for a, b in zip(first, second))


def cluster(selection, count):
    """Simple k-means over the selected key vectors (MIDEA's mixture components)."""
    centers = [list(selection[index * len(selection) // count]) for index in range(count)]
    groups = [selection]
    for _ in range(6):
        groups = [[] for _ in centers]
        for vector in selection:
            nearest = min(range(len(centers)), key=lambda index: distance_squared(vector, centers[index]))
            groups[nearest].append(vector)
        groups = [group for group in groups if group]
        centers = [[sum(values) / len(group) for values in zip(*group)] for group in groups]
    return groups


def fit_normal(group, minimum_spread):
    means = [sum(values) / len(group) for values in zip(*group)]
    spreads = [
        max(minimum_spread, math.sqrt(sum((value - mean) ** 2 for value in values) / len(group)))
        for values, mean in zip(zip(*group), means)
    ]
    return means, spreads


def optimise(problem, scores, seed=7, max_evaluations=1500, time_budget_ms=4000):
    count = len(problem.orders)
    started = time.perf_counter()
    baseline = baseline_sequence(problem.orders, scores)
    cache = {}

    def evaluate(sequence):
        if sequence not in cache:
            cache[sequence] = problem.decode(sequence)
        return cache[sequence]

    baseline_result = evaluate(baseline)
    stats = {
        "algorithm": "MIDEA",
        "populationSize": 0,
        "selectionSize": 0,
        "generations": 0,
        "evaluations": 1,
        "clusters": 0,
        "history": [[baseline_result["assigned"], baseline_result["distanceKm"]]],
    }
    if count < 2:
        stats["runtimeMs"] = round((time.perf_counter() - started) * 1000, 1)
        return [dict(baseline_result, order=list(baseline))], baseline_result, stats

    rng = random_module.Random(seed)
    population_size = max(30, min(100, 4 * count))
    selection_size = max(6, int(population_size * 0.3))
    stats["populationSize"] = population_size
    stats["selectionSize"] = selection_size

    base_keys = sequence_to_keys(baseline)
    population = [base_keys]
    for index in range(population_size - 1):
        if index % 3 == 2:
            population.append([rng.random() for _ in range(count)])
        else:
            population.append([key + rng.gauss(0, 0.12) for key in base_keys])

    def ranked(vectors):
        return sorted(vectors, key=lambda keys: (evaluate(keys_to_sequence(keys))["fitness"], keys_to_sequence(keys)))

    population = ranked(population)
    best = evaluate(keys_to_sequence(population[0]))
    best_fitness = best["fitness"]
    stats["history"].append([best["assigned"], best["distanceKm"]])
    stagnant = 0
    while len(cache) < max_evaluations and (time.perf_counter() - started) * 1000 < time_budget_ms and stagnant < 15:
        stats["generations"] += 1
        selection = population[:selection_size]
        groups = cluster(selection, max(1, min(3, selection_size // 4)))
        stats["clusters"] = len(groups)
        components = [(len(group), fit_normal(group, 0.02)) for group in groups]
        total = sum(weight for weight, _ in components)
        offspring = []
        for _ in range(population_size - selection_size):
            pick = rng.random() * total
            for weight, (means, spreads) in components:
                pick -= weight
                if pick <= 0:
                    break
            offspring.append([rng.gauss(mean, spread) for mean, spread in zip(means, spreads)])
        population = ranked(selection + offspring)
        leader = evaluate(keys_to_sequence(population[0]))
        stats["history"].append([leader["assigned"], leader["distanceKm"]])
        current = leader["fitness"]
        if current < best_fitness - 1e-9:
            best_fitness = current
            stagnant = 0
        else:
            stagnant += 1

    stats["evaluations"] = len(cache)
    stats["runtimeMs"] = round((time.perf_counter() - started) * 1000, 1)
    candidates, seen = [], set()
    for keys in population:
        sequence = keys_to_sequence(keys)
        if sequence in seen:
            continue
        seen.add(sequence)
        candidates.append(dict(evaluate(sequence), order=list(sequence)))
        if len(candidates) == 3:
            break
    if baseline not in seen:
        candidates.append(dict(baseline_result, order=list(baseline)))
    return candidates, baseline_result, stats
