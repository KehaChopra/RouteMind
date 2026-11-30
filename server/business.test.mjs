import assert from "node:assert/strict"
import { once } from "node:events"
import { test } from "node:test"
import { createApp } from "./app.mjs"
import { openDatabase } from "./database.mjs"
import { addTestOrder, addTestVehicle } from "./test-fixtures.mjs"

test("the business profile validates, saves and prices new plans", async () => {
  const db = openDatabase(":memory:")
  const server = createApp(db).listen(0, "127.0.0.1")
  try {
    await once(server, "listening")
    const url = `http://127.0.0.1:${server.address().port}/api/business`
    const put = (body) => fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const profile = {
      name: "Khurana Foods", contactName: "Keha", phone: "", email: "ops@example.com",
      depotAddress: "Sector 17", currency: "INR", costPerKm: 12, costPerHour: 300,
    }
    assert.equal((await put({ ...profile, costPerKm: -1 })).status, 400)
    assert.equal((await put({ ...profile, currency: "rupees" })).status, 400)
    const saved = await put(profile)
    assert.equal(saved.status, 200)
    assert.equal((await (await fetch(url)).json()).name, "Khurana Foods")

    const date = "2026-11-01"
    addTestVehicle(db)
    addTestOrder(db, date)
    const { plan } = await db.delivery.generate(date, "demo")
    assert.equal(plan.metrics.currency, "INR")
    const expected = plan.metrics.distanceKm * 12 + plan.metrics.durationMinutes / 60 * 300
    assert.ok(Math.abs(plan.metrics.estimatedCost - expected) < 0.01)
    assert.equal(db.plans.analytics(date).metrics.estimatedCost, plan.metrics.estimatedCost)
  } finally {
    await new Promise((resolve) => server.close(resolve))
    db.close()
  }
})
