import { minutes, planningOrders } from "./planner.mjs"

// DFD process 3 Validate Constraints: read D2 Orders, D3 Vehicles and D4 Drivers and report
// input problems to the business before route optimization runs.
export function validatePlanningInputs(date, allOrders, { drivers, vehicles }, { maxAddresses = 20 } = {}) {
  const orders = planningOrders(date, allOrders)
  const available = new Map(drivers.filter((driver) => driver.status === "Available").map((driver) => [driver.id, driver]))
  const pairs = vehicles
    .filter((vehicle) => vehicle.status === "Available" && available.has(vehicle.driverId))
    .map((vehicle) => ({ vehicle, driver: available.get(vehicle.driverId) }))
  const issues = []
  if (!orders.length) issues.push({ level: "error", message: "There are no pending orders for this date." })
  if (!pairs.length) issues.push({ level: "error", message: "No available driver is paired with an available vehicle." })
  const maxCapacity = Math.max(0, ...pairs.map(({ vehicle }) => vehicle.capacity))
  const totalCapacity = pairs.reduce((sum, { vehicle }) => sum + vehicle.capacity, 0)
  const totalLoad = orders.reduce((sum, order) => sum + order.loadValue, 0)
  const earliest = Math.min(...pairs.map(({ driver }) => minutes(driver.shiftStart)))
  const latest = Math.max(...pairs.map(({ driver }) => minutes(driver.shiftEnd)))
  for (const order of orders) {
    if (pairs.length && order.loadValue - maxCapacity > 1e-9) {
      issues.push({ level: "error", orderId: order.id, message: `${order.id} weighs ${order.loadValue} kg, more than any available vehicle (${maxCapacity} kg).` })
    }
    if (pairs.length && (minutes(order.windowEnd) < earliest || minutes(order.windowStart) > latest)) {
      issues.push({ level: "error", orderId: order.id, message: `${order.id}'s window ${order.window} is outside every available driver's shift.` })
    }
    if (order.address.trim().split(/\s+/).length < 3) {
      issues.push({ level: "warning", orderId: order.id, message: `${order.id}'s address looks incomplete. Add street, city and postal code.` })
    }
  }
  if (pairs.length && totalLoad - totalCapacity > 1e-9) {
    issues.push({ level: "warning", message: `Total load ${totalLoad} kg exceeds the fleet's ${totalCapacity} kg capacity. Some orders will stay unassigned.` })
  }
  const addresses = new Set(orders.map((order) => order.address.trim().toLowerCase()))
  if (addresses.size > maxAddresses) {
    issues.push({ level: "error", message: `Road routing supports up to ${maxAddresses} distinct addresses per plan; this date has ${addresses.size}.` })
  }
  return {
    date, orders: orders.length, vehicles: pairs.length, totalLoadKg: totalLoad, totalCapacityKg: totalCapacity,
    valid: !issues.some((issue) => issue.level === "error"), issues,
  }
}
