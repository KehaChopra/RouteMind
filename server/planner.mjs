import { demoTravel } from "./travel.mjs"
import { graphScores } from "./graph-model.mjs"

const priorityRank = { High: 0, Standard: 1, Low: 2 }
const pendingStatuses = new Set(["Scheduled", "Unassigned", "Exception"])
const method = "Greedy insertion"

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
    return [{
      vehicle, driver: shift, previous, completed, location, readyAt, orders: [], loadKg,
      eligible: location !== undefined && vehicle.status === "Available" && driver?.id === shift.id,
      schedule: location === undefined ? null : schedule(shift, [], travel, location, readyAt),
    }]
  })
  const eligibleRoutes = routes.filter((route) => route.eligible)
  const maxCapacity = eligibleRoutes.reduce((max, route) => Math.max(max, route.vehicle.capacity), 0)
  const orders = planningOrders(date, allOrders)
  const nodes = orders.map((order) => ({
    id: order.id, location: travel.find(order.address), start: minutes(order.windowStart),
    end: minutes(order.windowEnd), service: order.serviceMinutes,
  })).filter((node) => node.location !== undefined)
  const scores = strategy === "graph" ? (travel.scoreGraph ?? graphScores)(nodes, travel) : new Map()
  orders.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] ||
    (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) ||
    a.windowEnd.localeCompare(b.windowEnd) || a.id.localeCompare(b.id))

  const unassigned = []
  for (const order of orders) {
    const location = travel.find(order.address)
    const assignment = location !== undefined && bestInsertion(eligibleRoutes, { ...order, location }, travel)
    if (assignment) {
      assignment.route.orders = assignment.orders
      assignment.route.schedule = assignment.result
      assignment.route.loadKg += order.loadValue
      continue
    }

    let reason = previousRoutes.length
      ? "The updated route cannot fit this stop within delivery windows and driver shifts."
      : "No feasible insertion within delivery windows and driver shifts."
    if (!eligibleRoutes.length) reason = "No available driver paired with an available vehicle."
    else if (order.loadValue - maxCapacity > 1e-9) reason = "Order exceeds the capacity of every available vehicle."
    else if (location === undefined) reason = travel.missingAddress
    else if ((!previousRoutes.length && !travel.leg(travel.depot, location)) || !travel.leg(location, travel.depot)) {
      reason = "No road route was found between this address and the depot."
    }
    else if (eligibleRoutes.every((route) => route.loadKg + order.loadValue - route.vehicle.capacity > 1e-9)) {
      reason = "The remaining capacity of every available vehicle is too low."
    }
    unassigned.push({ orderId: order.id, address: order.address, reason })
  }

  return {
    date,
    method: strategy === "graph" ? "GNN-assisted greedy insertion" : method,
    travelSource: travel.source,
    orderCount: orders.length + routes.reduce((sum, route) => sum + route.completed.length, 0),
    routes: routes.filter((route) => route.orders.length || route.previous?.readyAt || route.completed.length).map((route) => {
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
    }),
    unassigned,
  }
}
