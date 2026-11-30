// Publishes assigned routes, route updates and revised ETAs to the affected driver and customer (PPT slides 2, 6, 7).
export function createNotificationsTable(db) {
  db.exec(`
    CREATE TABLE notifications (
      id INTEGER PRIMARY KEY,
      createdAt TEXT NOT NULL,
      planId INTEGER REFERENCES plans (id),
      date TEXT NOT NULL,
      audience TEXT NOT NULL CHECK (audience IN ('driver', 'customer', 'business')),
      driverId TEXT,
      orderId TEXT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      readAt TEXT
    ) STRICT;
    CREATE INDEX notifications_driver ON notifications (driverId, id DESC);
    CREATE INDEX notifications_order ON notifications (orderId, id DESC);
  `)
}

function pendingStops(route) {
  return route?.stops.filter((stop) => !stop.completedAt) ?? []
}

function trigger(plan) {
  if (plan.event?.type === "delay") return `a ${plan.event.delayMinutes}-minute delay on ${plan.event.vehicleId}`
  if (plan.event?.type === "delivered") return `${plan.event.orderId} being delivered`
  return plan.replanned ? "an order change" : null
}

// Compares the new plan with the one it replaces and lists who must be told.
export function planNotifications(previous, plan) {
  const notices = []
  const cause = trigger(plan)
  const before = new Map(previous?.routes.map((route) => [route.driverId, route]) ?? [])
  for (const route of plan.routes) {
    const pending = pendingStops(route)
    const old = before.get(route.driverId)
    const oldPending = pendingStops(old)
    const signature = (stops) => stops.map((stop) => `${stop.orderId}@${stop.eta}`).join(",")
    if (!old && pending.length) {
      notices.push({
        audience: "driver", driverId: route.driverId, title: "New route assigned",
        message: `${pending.length} stop(s) on ${route.vehicleId}. First stop ${pending[0].orderId} at ${pending[0].eta}.`,
      })
    } else if (old && signature(pending) !== signature(oldPending) && !(plan.event?.type === "delivered" && sameAfterDelivery(oldPending, pending))) {
      notices.push({
        audience: "driver", driverId: route.driverId, title: "Route updated",
        message: `Your remaining route changed after ${cause ?? "replanning"}: ${pending.length} stop(s) left` +
          (pending.length ? `, next ${pending[0].orderId} at ${pending[0].eta}.` : "."),
      })
    }
  }
  for (const route of previous?.routes ?? []) {
    if (pendingStops(route).length && !plan.routes.some((item) => item.driverId === route.driverId)) {
      notices.push({ audience: "driver", driverId: route.driverId, title: "Route removed", message: "Your remaining stops were reassigned." })
    }
  }

  const oldEta = new Map(previous?.routes.flatMap((route) => pendingStops(route).map((stop) => [stop.orderId, stop.eta])) ?? [])
  for (const route of plan.routes) {
    for (const stop of pendingStops(route)) {
      const was = oldEta.get(stop.orderId)
      if (was === stop.eta) continue
      notices.push({
        audience: "customer", orderId: stop.orderId, title: was ? "Estimated arrival updated" : "Delivery scheduled",
        message: was ? `Your estimated arrival changed from ${was} to ${stop.eta}.` : `Your delivery is scheduled. Estimated arrival ${stop.eta}.`,
      })
    }
  }
  const wasUnassigned = new Set(previous?.unassigned.map((item) => item.orderId) ?? [])
  for (const item of plan.unassigned) {
    if (wasUnassigned.has(item.orderId)) continue
    notices.push({ audience: "business", orderId: item.orderId, title: `${item.orderId} needs attention`, message: item.reason })
    if (oldEta.has(item.orderId)) {
      notices.push({
        audience: "customer", orderId: item.orderId, title: "Delivery being rescheduled",
        message: "Your delivery could not stay on today's route. The business will contact you.",
      })
    }
  }
  return notices
}

function sameAfterDelivery(oldPending, pending) {
  return oldPending.slice(1).map((stop) => `${stop.orderId}@${stop.eta}`).join(",") ===
    pending.map((stop) => `${stop.orderId}@${stop.eta}`).join(",")
}

export function prepareNotifications(db) {
  const insert = db.prepare(`
    INSERT INTO notifications (createdAt, planId, date, audience, driverId, orderId, title, message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const recent = db.prepare("SELECT * FROM notifications ORDER BY id DESC LIMIT 50")
  const forDriver = db.prepare("SELECT * FROM notifications WHERE audience = 'driver' AND driverId = ? ORDER BY id DESC LIMIT 50")
  const forOrder = db.prepare("SELECT * FROM notifications WHERE audience = 'customer' AND orderId = ? ORDER BY id DESC LIMIT 20")
  const unread = db.prepare("SELECT COUNT(*) AS count FROM notifications WHERE readAt IS NULL")
  const markRead = db.prepare("UPDATE notifications SET readAt = ? WHERE readAt IS NULL AND (? IS NULL OR driverId = ?)")
  return {
    publish: (previous, plan) => {
      const createdAt = new Date().toISOString()
      for (const notice of planNotifications(previous, plan)) {
        insert.run(createdAt, plan.id, plan.date, notice.audience, notice.driverId ?? null, notice.orderId ?? null, notice.title, notice.message)
      }
    },
    notify: (notice) => insert.run(
      new Date().toISOString(), null, notice.date, notice.audience, notice.driverId ?? null, notice.orderId ?? null, notice.title, notice.message,
    ),
    list: () => ({ unread: unread.get().count, items: recent.all() }),
    forDriver: (driverId) => forDriver.all(driverId),
    forOrder: (orderId) => forOrder.all(orderId),
    markRead: (driverId = null) => markRead.run(new Date().toISOString(), driverId, driverId).changes,
  }
}
