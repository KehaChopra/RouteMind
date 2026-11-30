import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import { createApp } from "./app.mjs"
import { openDatabase } from "./database.mjs"
import { addTestOrder, addTestVehicle } from "./test-fixtures.mjs"

test("customers can correct the address, set a preferred window and add instructions", async () => {
  const db = openDatabase(":memory:")
  const server = createApp(db).listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const base = `http://127.0.0.1:${server.address().port}/api`
    const date = "2026-11-01"
    addTestVehicle(db)
    const order = addTestOrder(db, date)
    const { token } = db.customerTracking.share(Number(order.id.slice(3)))
    const patch = (body) => fetch(`${base}/customer-tracking/${token}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    })
    assert.equal((await patch({})).status, 400)
    assert.equal((await patch({ windowStart: "11:00", windowEnd: "10:00" })).status, 400)
    const response = await patch({ address: "42 Riverside Road", windowStart: "09:30", windowEnd: "11:00", note: "Ring the bell twice" })
    assert.equal(response.status, 200)
    const tracking = await response.json()
    assert.equal(tracking.window, "09:30–11:00")
    assert.equal(tracking.deliveryNote, "Ring the bell twice")
    assert.equal(tracking.updates[0].title, "Request received")

    const updated = db.orders.list().find((item) => item.id === order.id)
    assert.equal(updated.address, "42 Riverside Road")
    assert.equal(updated.deliveryNote, "Ring the bell twice")
    const business = db.notifications.list().items.find((item) => item.audience === "business")
    assert.match(business.message, /corrected the delivery address/)

    // The corrected address and window are used by the next plan.
    const { plan } = await db.delivery.generate(date, "demo")
    assert.equal(plan.routes[0].stops[0].address, "42 Riverside Road")
    assert.equal(plan.routes[0].stops[0].window, "09:30–11:00")

    db.orders.cancel(Number(order.id.slice(3)))
    assert.equal((await patch({ note: "Too late" })).status, 409)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    db.close()
  }
})
