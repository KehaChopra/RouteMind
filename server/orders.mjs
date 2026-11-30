import { isDate, isTime, parseCoordinates } from "./validation.mjs"

// Customer inputs from the tracking link (DFD Level 0: delivery preferences, address corrections).
export function validateCustomerUpdate(input) {
  if (!input || typeof input !== "object") return "Enter your delivery preferences."
  const { address, windowStart, windowEnd, note } = input
  if (address != null && (typeof address !== "string" || !address.trim() || address.length > 300)) return "Enter a corrected address of up to 300 characters."
  if ((windowStart != null || windowEnd != null) && (!isTime(windowStart) || !isTime(windowEnd) || windowStart >= windowEnd)) {
    return "The preferred window must end after it starts."
  }
  if (note != null && (typeof note !== "string" || note.length > 500)) return "Enter delivery instructions of up to 500 characters."
  if (address == null && windowStart == null && note == null) return "Enter an address correction, a preferred window or delivery instructions."
  return null
}

export function validateOrder(input) {
  if (!input || typeof input !== "object") return "Order details are required."
  const { customer, address, date, priority, windowStart, windowEnd, parcelCount, loadValue, serviceMinutes } = input
  if (typeof customer !== "string" || !customer.trim() || customer.length > 120) return "Enter a customer name of up to 120 characters."
  if (typeof address !== "string" || !address.trim() || address.length > 300) return "Enter a delivery address of up to 300 characters."
  if (input.coordinates != null && !parseCoordinates(input.coordinates)) return "Enter coordinates as longitude, latitude."
  if (!isDate(date)) return "Enter a valid delivery date."
  if (!["Standard", "High", "Low"].includes(priority)) return "Select a valid priority."
  if (!isTime(windowStart) || !isTime(windowEnd) || windowStart >= windowEnd) return "The delivery window must end after it starts."
  if (!Number.isSafeInteger(parcelCount) || parcelCount < 1) return "Enter a whole number of parcels greater than zero."
  if (!Number.isFinite(loadValue) || loadValue <= 0) return "Enter a total weight greater than zero."
  if (!Number.isSafeInteger(serviceMinutes) || serviceMinutes < 1 || serviceMinutes > 1440) return "Enter a service time from 1 to 1440 minutes."
  return null
}

function toOrder(row) {
  const { id, ...details } = row
  return {
    ...details,
    id: `RM-${id}`,
    window: `${row.windowStart}–${row.windowEnd}`,
    service: `${row.serviceMinutes} min`,
    load: row.parcelCount === 1 ? "1 parcel" : `${row.parcelCount} parcels`,
  }
}

const insertSql = `INSERT INTO orders (
  id, customer, address, date, priority, windowStart, windowEnd, parcelCount,
  loadValue, serviceMinutes, driver, status, coordinates
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`

export function createOrdersTable(db) {
  db.exec(`
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer TEXT NOT NULL,
      address TEXT NOT NULL,
      date TEXT NOT NULL,
      priority TEXT NOT NULL,
      windowStart TEXT NOT NULL,
      windowEnd TEXT NOT NULL,
      parcelCount INTEGER NOT NULL,
      loadValue REAL NOT NULL,
      serviceMinutes INTEGER NOT NULL,
      driver TEXT NOT NULL,
      status TEXT NOT NULL
    ) STRICT
  `)
}

export function prepareOrders(db) {
  const list = db.prepare("SELECT * FROM orders ORDER BY id DESC")
  const insert = db.prepare(insertSql)
  const pending = "WHERE id = ? AND status IN ('Scheduled', 'Unassigned', 'Exception') RETURNING *"
  const update = db.prepare(`
    UPDATE orders SET customer = ?, address = ?, date = ?, priority = ?, windowStart = ?,
      windowEnd = ?, parcelCount = ?, loadValue = ?, serviceMinutes = ?,
      coordinates = CASE WHEN ? THEN coordinates ELSE ? END
    ${pending}
  `)
  const cancel = db.prepare(`UPDATE orders SET status = 'Cancelled' ${pending}`)
  const assign = db.prepare("UPDATE orders SET status = ?, driver = ? WHERE id = ? AND status IN ('Scheduled', 'Unassigned', 'Exception')")
  const customerUpdate = db.prepare(`
    UPDATE orders SET
      address = COALESCE(?, address),
      coordinates = CASE WHEN ? IS NULL THEN coordinates ELSE NULL END,
      windowStart = COALESCE(?, windowStart),
      windowEnd = COALESCE(?, windowEnd),
      deliveryNote = COALESCE(?, deliveryNote)
    ${pending}
  `)
  return {
    update: (id, input) => {
      const row = update.get(
        input.customer.trim(), input.address.trim(), input.date, input.priority, input.windowStart,
        input.windowEnd, input.parcelCount, input.loadValue, input.serviceMinutes,
        Number(input.coordinates === undefined), input.coordinates ?? null, id,
      )
      return row ? toOrder(row) : null
    },
    customerUpdate: (id, input) => {
      const address = input.address?.trim() ?? null
      const row = customerUpdate.get(address, address, input.windowStart ?? null, input.windowEnd ?? null, input.note?.trim() ?? null, id)
      return row ? toOrder(row) : null
    },
    // Keep each pending order's status and driver in line with the latest saved plan.
    applyPlan: (plan) => {
      for (const route of plan.routes) {
        for (const stop of route.stops) {
          if (!stop.completedAt) assign.run("Scheduled", route.driverName, Number(stop.orderId.slice(3)))
        }
      }
      for (const item of plan.unassigned) assign.run("Unassigned", "Unassigned", Number(item.orderId.slice(3)))
    },
    cancel: (id) => {
      const row = cancel.get(id)
      return row ? toOrder(row) : null
    },
    list: () => list.all().map(toOrder),
    create: (input) => toOrder(insert.get(
      null, input.customer.trim(), input.address.trim(), input.date, input.priority,
      input.windowStart, input.windowEnd, input.parcelCount, input.loadValue,
      input.serviceMinutes, "Unassigned", "Unassigned", input.coordinates ?? null,
    )),
  }
}
