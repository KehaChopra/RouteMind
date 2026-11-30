import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import { createApp } from "./app.mjs"
import { openDatabase } from "./database.mjs"
import { addTestVehicle } from "./test-fixtures.mjs"
import { addressKey } from "./travel.mjs"

const date = "2026-11-01"
const draft = {
  customer: "Customer", address: "7 Ashok Lane, West End", date,
  priority: "Standard", parcelCount: 1, loadValue: 5, serviceMinutes: 5,
  windowStart: "09:00", windowEnd: "10:00",
}

test("a delay reassigns a pending delivery while preserving the completed stop and capacity limits", async () => {
  const db = openDatabase(":memory:")
  try {
    const firstVehicle = addTestVehicle(db)
    const backup = db.fleet.createDriver({ name: "Backup", phone: "", shiftStart: "09:25", shiftEnd: "10:30" })
    const secondVehicle = db.fleet.createVehicle({
      registration: "BACKUP", type: "Delivery van", capacity: 10, driverId: backup.id,
    }).vehicle
    const first = db.orders.create({ ...draft, priority: "High", windowEnd: "09:20" })
    const second = db.orders.create({ ...draft, priority: "High", windowStart: "09:25", loadValue: 10 })
    const third = db.orders.create({ ...draft, windowStart: "09:35", loadValue: 1 })
    const { plan } = await db.delivery.generate(date)
    assert.deepEqual(plan.routes.map((route) => route.vehicleId), [firstVehicle.id])
    assert.deepEqual(plan.routes[0].stops.map((stop) => stop.orderId), [first.id, second.id, third.id])

    const completed = db.delivery.record({
      date, planId: plan.id, vehicleId: firstVehicle.id, type: "delivered", orderId: first.id, at: "09:20",
    }).plan
    const delayed = db.delivery.record({
      date, planId: completed.id, vehicleId: firstVehicle.id, type: "delay", minutes: 60,
    })
    assert.equal(delayed.status, 201)
    const [original, reassigned] = delayed.plan.routes
    assert.deepEqual(original.stops, [completed.routes[0].stops[0]])
    assert.equal(original.readyAt, "10:20")
    assert.equal(reassigned.vehicleId, secondVehicle.id)
    assert.equal(reassigned.loadKg, 10)
    assert.deepEqual(reassigned.stops.map(({ orderId, eta }) => [orderId, eta]), [[second.id, "09:37"]])
    assert.equal(reassigned.returnAt, "09:54")
    assert.deepEqual(delayed.plan.unassigned.map(({ orderId }) => orderId), [third.id])
    assert.equal(delayed.plan.previousPlanId, completed.id)
    assert.equal(db.plans.analytics(date).delayMinutes, 60)
  } finally {
    db.close()
  }
})

test("the HTTP workflow handles new addresses, edited windows and cancellation with revised tracking and history", async () => {
  const roadCalls = []
  const db = openDatabase(":memory:", {
    depotCoordinates: "77.2,28.6",
    roadProvider: async (addresses) => {
      roadCalls.push(addresses)
      const keys = [...new Set(addresses.map(addressKey))]
      const legs = Array.from({ length: keys.length + 1 }, (_, from) =>
        Array.from({ length: keys.length + 1 }, (_, to) => from === to ? [0, 0] : [2, 5]),
      )
      return { snapshot: { addresses: keys, legs } }
    },
  })
  const vehicle = addTestVehicle(db)
  const server = createApp(db).listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const base = `http://127.0.0.1:${server.address().port}/api`
    const send = async (path, body, status, method = "POST") => {
      const response = await fetch(base + path, {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      })
      const result = await response.json()
      assert.equal(response.status, status, `${method} ${path}: ${result.error ?? ""}`)
      return result
    }
    const first = await send("/orders", { ...draft, priority: "High", coordinates: "77.21,28.61", windowEnd: "09:25" }, 201)
    const remainingDraft = {
      ...draft, address: "Library entrance", coordinates: "77.22,28.61", windowStart: "09:35", windowEnd: "11:00",
    }
    const second = await send("/orders", remainingDraft, 201)
    const cancelled = await send("/orders", { ...remainingDraft, address: "Cancel address", windowStart: "10:30", windowEnd: "11:30" }, 201)
    const { token } = await send(`/orders/${cancelled.id}/tracking-link`, {}, 200)
    const original = await send("/plans", { date, travelMode: "coordinates" }, 201)
    const delivered = await send("/delivery-events", {
      date, planId: original.id, vehicleId: vehicle.id, type: "delivered", orderId: first.id, at: "09:24",
    }, 201)
    const edited = { ...remainingDraft, address: "New library entrance", coordinates: "77.23,28.61", windowStart: "10:15" }
    await send(`/orders/${second.id}`, edited, 200, "PATCH")
    await send(`/orders/${cancelled.id}`, { cancel: true }, 200, "PATCH")
    await send(`/orders/${first.id}`, { cancel: true }, 409, "PATCH")
    await send("/delivery-events", {
      date, planId: delivered.id, vehicleId: vehicle.id, type: "delivered", orderId: second.id, at: "09:40",
    }, 409)
    const urgent = await send("/orders", {
      ...draft, priority: "High", address: "A new location", coordinates: "77.22,28.62", windowStart: "09:40",
    }, 201)
    const stale = await send("/plans/replan", { date, planId: original.id }, 409)
    assert.match(stale.error, /changed/)
    const revised = await send("/plans/replan", { date, planId: delivered.id }, 201)
    assert.equal(revised.replanned, true)
    assert.equal(revised.previousPlanId, delivered.id)
    assert.deepEqual(revised.routes[0].stops[0], delivered.routes[0].stops[0])
    assert.deepEqual(revised.routes[0].stops.map(({ orderId }) => orderId), [first.id, urgent.id, second.id])
    assert.equal(revised.routes[0].stops[2].address, edited.address)
    assert.equal(revised.routes[0].stops[2].eta, "10:15")
    assert.equal(revised.orderCount, 3)
    assert.deepEqual(revised.unassigned, [])
    assert.equal(db.plans.list(date).length, 3)
    assert.equal(db.plans.loadTravel(revised.id).addresses.includes(addressKey(urgent.address)), true)
    assert.equal((await (await fetch(`${base}/customer-tracking/${token}`)).json()).status, "Cancelled")
    await send("/plans", { date, travelMode: "coordinates" }, 409)
    const afterSecond = await send("/delivery-events", {
      date, planId: revised.id, vehicleId: vehicle.id, type: "delivered", orderId: urgent.id, at: "09:45",
    }, 201)
    const road = await send("/plans/replan", {
      date, planId: afterSecond.id, travelMode: "road", strategy: "graph",
    }, 201)
    assert.equal(road.travelMode, "road")
    assert.match(road.method, /^GNN/)
    assert.deepEqual(road.routes[0].stops.slice(0, 2), afterSecond.routes[0].stops.slice(0, 2))
    assert.deepEqual(roadCalls, [[first.address, urgent.address, edited.address]])
    assert.equal(db.plans.loadTravel(road.id).addresses.includes(addressKey(edited.address)), true)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    db.close()
  }
})

test("a road replan keeps the previous plan on provider failure or a concurrent edit", async () => {
  let fail = false
  let blocked
  const roadProvider = async (addresses) => {
    if (fail) return { status: 502, error: "Provider unavailable." }
    if (blocked) await blocked
    const keys = [...new Set(addresses.map(addressKey))]
    const legs = Array.from({ length: keys.length + 1 }, (_, from) =>
      Array.from({ length: keys.length + 1 }, (_, to) => from === to ? [0, 0] : [2, 5]),
    )
    return { snapshot: { addresses: keys, legs } }
  }
  const db = openDatabase(":memory:", { roadProvider })
  try {
    addTestVehicle(db)
    const order = db.orders.create(draft)
    const { plan } = await db.delivery.generate(date, "road")
    fail = true
    assert.equal((await db.delivery.replan(date, plan.id)).status, 502)
    fail = false
    const gate = Promise.withResolvers()
    blocked = gate.promise
    const result = db.delivery.replan(date, plan.id)
    db.orders.update(Number(order.id.slice(3)), { ...draft, windowStart: "09:30" })
    gate.resolve()
    assert.equal((await result).status, 409)
    assert.deepEqual(db.plans.list(date), [plan])
    const [retried, duplicate] = await Promise.all([
      db.delivery.replan(date, plan.id), db.delivery.replan(date, plan.id),
    ])
    assert.equal(retried.status, 201)
    assert.equal(duplicate.status, 409)
    assert.equal(db.plans.list(date).length, 2)
    assert.equal(retried.plan.routes[0].stops[0].eta, "09:30")
  } finally {
    db.close()
  }
})
