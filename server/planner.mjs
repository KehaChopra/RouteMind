import { demoTravel } from "./travel.mjs"
import { graphScores, priorityValue } from "./graph-model.mjs"

const priorityRank = { High: 0, Standard: 1, Low: 2 }
const pendingStatuses = new Set(["Scheduled", "Unassigned", "Exception"])
const method = "Greedy insertion"
export const aiMethod = "GNN + MIDEA AI pipeline"

export function strategyFor(plan) {
  if (plan.method.startsWith(aiMethod)) return "midea"
  return plan.method.startsWith("GNN") ? "graph" : "greedy"
}

// DFD 4.6: an independent check of the finished plan against every hard limit.
export function checkConstraints(routes) {
  const violations = []
  for (const route of routes) {
    if (route.loadKg - route.capacityKg > 1e-9) {
      violations.push(`${route.vehicleId} carries ${route.loadKg} kg, above its ${route.capacityKg} kg capacity.`)
    }
    for (const stop of route.stops) {
      if (stop.completedAt) continue
      const [start, end] = stop.window.split("–").map((part) => minutes(part.trim()))
      if (minutes(stop.eta) < start || minutes(stop.eta) > end) {
        violations.push(`${stop.orderId} arrives at ${stop.eta}, outside its ${stop.window} window.`)
      }
    }
    if (route.returnAt && route.shiftEnd && minutes(route.returnAt) > minutes(route.shiftEnd)) {
      violations.push(`${route.vehicleId} returns at ${route.returnAt}, after the ${route.shiftEnd} shift end.`)
    }
  }
  return violations
}

// DFD 4.4 input: the depot, each vehicle's start point and every delivery, with a travel matrix between them.
function aiProblem(travel, eligibleRoutes, located) {
  const indexes = new Map()
  const points = []
  const add = (location) => {
    const key = JSON.stringify(location)
    if (!indexes.has(key)) {
      indexes.set(key, points.length)
      points.push(location)
    }
    return indexes.get(key)
  }
  const depot = add(travel.depot)
  const routes = eligibleRoutes.map((route) => ({
    id: route.vehicle.id, start: add(route.location), readyAt: route.readyAt,
    shiftEnd: minutes(route.driver.shiftEnd), capacity: route.vehicle.capacity, load: route.loadKg,
  }))
  const orders = located.map(({ order, location }) => ({
    id: order.id, loc: add(location), start: minutes(order.windowStart), end: minutes(order.windowEnd),
    service: order.serviceMinutes, load: order.loadValue, priority: order.priority,
  }))
  const legs = points.map((from) => points.map((to) => travel.leg(from, to)))
  return {
    depot, routes, orders,
    minutes: legs.map((row) => row.map((leg) => leg ? leg.minutes : null)),
    km: legs.map((row) => row.map((leg) => leg ? leg.distanceKm : null)),
  }
}

export function minutes(time) {
  const [hours, mins] = time.split(":").map(Number)
  return hours * 60 + mins
}

export function clock(time) {
  const hours = String(Math.floor(time / 60)).padStart(2, "0")
  return `${hours}:${String(time % 60).padStart(2, "0")}`
}

export function schedule(driver, orders, travel, from = travel.depot, readyAt = minutes(driver.shiftStart)) {
  let time = readyAt
  let location = from
  let distanceKm = 0
  const stops = []
  for (const order of orders) {
    const leg = travel.leg(location, order.location)
    if (!leg) return null
    time = Math.max(time + leg.minutes, minutes(order.windowStart))
    if (time > minutes(order.windowEnd)) return null
    stops.push({
      orderId: order.id,
      address: order.address,
      eta: clock(time),
      window: order.window,
      loadKg: order.loadValue,
      serviceMinutes: order.serviceMinutes,
      coordinates: travel.coordinates?.(order.location),
    })
    time += order.serviceMinutes
    distanceKm += leg.distanceKm
    location = order.location
  }

  const back = travel.leg(location, travel.depot)
  if (!back) return null
  const returnTime = time + back.minutes
  if (returnTime > minutes(driver.shiftEnd)) return null
  return {
    stops,
    returnAt: clock(returnTime),
    distanceKm: distanceKm + back.distanceKm,
    durationMinutes: returnTime - readyAt,
  }
}

function bestInsertion(routes, order, travel) {
  let best = null
  for (const route of routes) {
    if (route.loadKg + order.loadValue - route.vehicle.capacity > 1e-9) continue
    for (let index = 0; index <= route.orders.length; index++) {
      const orders = route.orders.toSpliced(index, 0, order)
      const result = schedule(route.driver, orders, travel, route.location, route.readyAt)
      if (!result) continue
      const addedDistance = result.distanceKm - (route.schedule?.distanceKm ?? 0)
      if (!best || addedDistance < best.addedDistance ||
        (addedDistance === best.addedDistance && result.durationMinutes < best.result.durationMinutes)) {
        best = { route, orders, result, addedDistance }
      }
    }
  }
  return best
}

export function planningOrders(date, allOrders) {
  return allOrders.filter((order) => order.date === date && pendingStatuses.has(order.status))
}

export function buildPlan(date, allOrders, { drivers, vehicles }, travel = demoTravel, strategy = "greedy", previousRoutes = [], notBefore = 0) {
  const availableDrivers = new Map(drivers
    .filter((driver) => driver.status === "Available")
    .map((driver) => [driver.id, driver]))
  const previousByVehicle = new Map(previousRoutes.map((route) => [route.vehicleId, route]))
  const latestCompletion = previousRoutes.reduce((latest, route) => route.stops.reduce(
    (time, stop) => stop.completedAt ? Math.max(time, minutes(stop.completedAt)) : time, latest,
  ), notBefore)
  const routes = vehicles.flatMap((vehicle) => {
    const previous = previousByVehicle.get(vehicle.id)
    const driver = availableDrivers.get(vehicle.driverId)
    if (!previous && (vehicle.status !== "Available" || !driver)) return []
    const completed = previous?.stops.filter((stop) => stop.completedAt) ?? []
    const shift = previous?.shiftEnd
      ? { id: previous.driverId, name: previous.driverName, shiftStart: previous.shiftStart, shiftEnd: previous.shiftEnd }
      : driver
    if (!shift) return []
    const location = completed.length ? travel.find(completed.at(-1).address) : travel.depot
    const readyAt = Math.max(minutes(previous?.readyAt ?? shift.shiftStart), latestCompletion)
    const loadKg = completed.reduce((sum, stop) => sum + stop.loadKg, 0)
    const baseSchedule = location === undefined ? null : schedule(shift, [], travel, location, readyAt)
    return [{
      vehicle, driver: shift, previous, completed, location, readyAt, orders: [], loadKg, baseLoad: loadKg,
      eligible: location !== undefined && vehicle.status === "Available" && driver?.id === shift.id,
      schedule: baseSchedule, baseSchedule,
    }]
  })
  const eligibleRoutes = routes.filter((route) => route.eligible)
  const maxCapacity = eligibleRoutes.reduce((max, route) => Math.max(max, route.vehicle.capacity), 0)
  const orders = planningOrders(date, allOrders)
  const nodes = orders.map((order) => ({
    id: order.id, location: travel.find(order.address), start: minutes(order.windowStart),
    end: minutes(order.windowEnd), service: order.serviceMinutes,
    demand: Math.min(1, order.loadValue / (maxCapacity || 1)), priority: priorityValue[order.priority] ?? 0.5,
  })).filter((node) => node.location !== undefined)
  const sortOrders = (scores) => orders.toSorted((a, b) => priorityRank[a.priority] - priorityRank[b.priority] ||
    (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) ||
    a.windowEnd.localeCompare(b.windowEnd) || a.id.localeCompare(b.id))
  const gnnScores = () => (travel.scoreGraph ?? graphScores)(nodes, travel)

  // Cheapest feasible insertion in the given order. Hard limits are checked for every candidate position.
  function assign(sequence) {
    const state = routes.map((route) => ({ ...route, orders: [], loadKg: route.baseLoad, schedule: route.baseSchedule }))
    const eligible = state.filter((route) => route.eligible)
    const unassigned = []
    for (const order of sequence) {
      const location = travel.find(order.address)
      const assignment = location !== undefined && bestInsertion(eligible, { ...order, location }, travel)
      if (assignment) {
        assignment.route.orders = assignment.orders
        assignment.route.schedule = assignment.result
        assignment.route.loadKg += order.loadValue
        continue
      }

      let reason = previousRoutes.length
        ? "The updated route cannot fit this stop within delivery windows and driver shifts."
        : "No feasible insertion within delivery windows and driver shifts."
      if (!eligible.length) reason = "No available driver paired with an available vehicle."
      else if (order.loadValue - maxCapacity > 1e-9) reason = "Order exceeds the capacity of every available vehicle."
      else if (location === undefined) reason = travel.missingAddress
      else if ((!previousRoutes.length && !travel.leg(travel.depot, location)) || !travel.leg(location, travel.depot)) {
        reason = "No road route was found between this address and the depot."
      }
      else if (eligible.every((route) => route.loadKg + order.loadValue - route.vehicle.capacity > 1e-9)) {
        reason = "The remaining capacity of every available vehicle is too low."
      }
      const point = location !== undefined ? travel.coordinates?.(location) : undefined
      unassigned.push({ orderId: order.id, address: order.address, reason, ...(point ? { coordinates: point } : {}) })
    }
    return { routes: state.filter((route) => route.orders.length || route.previous?.readyAt || route.completed.length).map(format), unassigned }
  }

  function format(route) {
    let location = travel.depot
    let traveledKm = 0
    for (const stop of route.completed) {
      const next = travel.find(stop.address)
      traveledKm += travel.leg(location, next)?.distanceKm ?? 0
      location = next
    }
    const back = route.location === undefined ? null : travel.leg(route.location, travel.depot)
    const remaining = route.schedule
    return {
      vehicleId: route.vehicle.id,
      driverId: route.driver.id,
      driverName: route.driver.name,
      shiftStart: route.driver.shiftStart,
      shiftEnd: route.driver.shiftEnd,
      capacityKg: route.vehicle.capacity,
      loadKg: Number(route.loadKg.toFixed(8)),
      ...(route.readyAt > minutes(route.driver.shiftStart) || route.previous?.readyAt ? { readyAt: clock(route.readyAt) } : {}),
      stops: [...route.completed, ...(remaining?.stops ?? [])],
      returnAt: remaining?.returnAt ?? null,
      distanceKm: Number((traveledKm + (remaining?.distanceKm ?? back?.distanceKm ?? 0)).toFixed(3)),
      durationMinutes: route.readyAt - minutes(route.driver.shiftStart) + (remaining?.durationMinutes ?? back?.minutes ?? 0),
    }
  }

  let planMethod = strategy === "graph" ? "GNN-assisted greedy insertion" : method
  let result
  let optimization
  if (strategy === "midea") {
    const located = orders.map((order) => ({ order, location: travel.find(order.address) }))
      .filter(({ location }) => location !== undefined)
    let response = null
    let failure = null
    if (travel.optimizeOrder && located.length && eligibleRoutes.length) {
      try {
        response = travel.optimizeOrder(aiProblem(travel, eligibleRoutes, located))
      } catch (error) {
        failure = error.message
      }
    }
    if (response) {
      const byId = new Map(orders.map((order) => [order.id, order]))
      const rejected = []
      for (const candidate of response.candidates) {
        const chosen = new Set(candidate.order)
        const attempt = assign([...candidate.order.map((id) => byId.get(id)), ...orders.filter((order) => !chosen.has(order.id))])
        const violations = checkConstraints(attempt.routes)
        // DFD 4.6 feedback: a candidate that breaks a hard limit is rejected and the next one is checked.
        if (violations.length) {
          rejected.push({ fitness: candidate.fitness, violations })
          continue
        }
        result = attempt
        optimization = {
          pipeline: "Python GNN + MIDEA", graph: response.graph, stats: response.stats, scores: response.scores,
          baseline: response.baseline, selected: { fitness: candidate.fitness, assigned: candidate.assigned, distanceKm: candidate.distanceKm },
          candidatesChecked: rejected.length + 1, rejectedCandidates: rejected,
        }
        break
      }
      if (result) planMethod = aiMethod
      else failure = "Every AI route candidate broke a hard constraint."
    }
    if (!result) {
      result = assign(sortOrders(gnnScores()))
      planMethod = "GNN-assisted greedy insertion"
      if (located.length && eligibleRoutes.length) {
        optimization = { pipeline: "JavaScript fallback", note: failure ?? "The Python AI service is not configured." }
      }
    }
  } else {
    result = assign(sortOrders(strategy === "graph" ? gnnScores() : new Map()))
  }

  const depot = travel.coordinates?.(travel.depot)
  return {
    date,
    ...(depot ? { depot } : {}),
    method: planMethod,
    travelSource: travel.source,
    orderCount: orders.length + routes.reduce((sum, route) => sum + route.completed.length, 0),
    routes: result.routes,
    unassigned: result.unassigned,
    ...(optimization ? { optimization } : {}),
  }
}
