import { randomBytes } from "node:crypto"

export function createCustomerTrackingTable(db) {
  db.exec(`
    CREATE TABLE customer_tracking (
      orderId INTEGER PRIMARY KEY REFERENCES orders (id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE
    ) STRICT;
  `)
}

export function prepareCustomerTracking(db, { plans, orders }, notifications) {
  const create = db.prepare(`
    INSERT INTO customer_tracking (orderId, token)
    SELECT id, ? FROM orders WHERE id = ?
    ON CONFLICT (orderId) DO NOTHING
  `)
  const link = db.prepare("SELECT token FROM customer_tracking WHERE orderId = ?")
  const lookup = db.prepare(`
    SELECT orders.id, orders.date, orders.status, orders.windowStart, orders.windowEnd, orders.deliveryNote
    FROM customer_tracking JOIN orders ON orders.id = customer_tracking.orderId
    WHERE customer_tracking.token = ?
  `)

  const tracking = {
    share: (id) => {
      create.run(randomBytes(24).toString("base64url"), id)
      return link.get(id) ?? null
    },
    status: (token) => {
      const order = lookup.get(token)
      if (!order) return null
      const orderId = `RM-${order.id}`
      const plan = plans.latest(order.date)
      const stop = plan?.routes.flatMap((route) => route.stops).find((item) => item.orderId === orderId)
      const delivered = Boolean(stop?.completedAt || order.status === "Delivered")
      const status = order.status === "Cancelled" ? "Cancelled" : delivered ? "Delivered" : stop ? "Scheduled" : "Awaiting scheduling"
      return {
        orderId, date: order.date, window: `${order.windowStart}–${order.windowEnd}`,
        status, eta: delivered || status === "Cancelled" ? null : stop?.eta ?? null, completedAt: stop?.completedAt ?? null,
        deliveryNote: order.deliveryNote ?? null,
        canUpdate: ["Scheduled", "Unassigned", "Exception"].includes(order.status) && !delivered,
        updates: (notifications?.forOrder(orderId) ?? []).map(({ createdAt, title, message }) => ({ createdAt, title, message })),
      }
    },
    // DFD process 1: the customer's preferences and address corrections update the order and tell the business to replan.
    update: (token, input) => {
      const order = lookup.get(token)
      if (!order) return { status: 404, error: "This tracking link was not found." }
      const updated = orders.customerUpdate(order.id, input)
      if (!updated) return { status: 409, error: "This delivery can no longer be changed." }
      const changes = [
        input.address != null && "corrected the delivery address",
        input.windowStart != null && `asked for ${input.windowStart}–${input.windowEnd}`,
        input.note != null && "added delivery instructions",
      ].filter(Boolean).join(", ")
      notifications?.notify({
        audience: "business", date: updated.date, orderId: updated.id, title: `Customer updated ${updated.id}`,
        message: `The customer ${changes}. Replan remaining stops to include the change.`,
      })
      notifications?.notify({
        audience: "customer", date: updated.date, orderId: updated.id, title: "Request received",
        message: "Your changes were sent to the business. Your estimated arrival will update after replanning.",
      })
      return { status: 200, tracking: tracking.status(token) }
    },
  }
  return tracking
}
