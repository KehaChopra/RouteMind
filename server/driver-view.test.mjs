import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import { createApp } from "./app.mjs"
import { openDatabase } from "./database.mjs"
import { addTestOrder, addTestVehicle } from "./test-fixtures.mjs"

test("a driver can share a location, read route notifications and record a delivery", async () => {
  const db = openDatabase(":memory:")
  const server = createApp(db).listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const base = `http://127.0.0.1:${server.address().port}/api`
    const post = (path, body) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const date = "2026-11-01"
    const vehicle = addTestVehicle(db)
    const order = addTestOrder(db, date)
    const { plan } = await db.delivery.generate(date, "demo")
    const driverId = plan.routes[0].driverId
    // Saving a plan marks its orders as scheduled with the assigned driver.
    const scheduled = db.orders.list().find((item) => item.id === order.id)
    assert.equal(scheduled.status, "Scheduled")
    assert.equal(scheduled.driver, plan.routes[0].driverName)

    assert.equal((await post(`/drivers/${driverId}/location`, { coordinates: "not a place" })).status, 400)
    assert.equal((await post("/drivers/DRV-99/location", { coordinates: "77.2,28.6" })).status, 404)
    const shared = await post(`/drivers/${driverId}/location`, { coordinates: "77.2, 28.6" })
    assert.equal(shared.status, 201)
    assert.deepEqual((await shared.json()).coordinates, [77.2, 28.6])
    const locations = await (await fetch(`${base}/driver-locations`)).json()
    assert.deepEqual(locations.map((item) => item.driverId), [driverId])

    const notices = await (await fetch(`${base}/drivers/${driverId}/notifications`)).json()
    assert.equal(notices[0].title, "New route assigned")
    const delivered = await post("/delivery-events", {
      date, planId: plan.id, vehicleId: vehicle.id, type: "delivered", orderId: order.id, at: "09:30",
    })
    assert.equal(delivered.status, 201)
    assert.equal((await delivered.json()).routes[0].stops[0].completedAt, "09:30")
  } finally {
    await new Promise((resolve) => server.close(resolve))
    db.close()
  }
})
