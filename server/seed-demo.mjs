// Loads a small New Delhi demo: business profile, 2 drivers, 2 vehicles and 6 orders.
// Usage: ROUTEMIND_DB=.route-mind/demo.sqlite npm run demo:seed [-- YYYY-MM-DD]
import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { openDatabase } from "./database.mjs"
import { isDate } from "./validation.mjs"

const filename = resolve(process.env.ROUTEMIND_DB ?? ".route-mind/demo.sqlite")
const date = process.argv[2] ?? new Date().toLocaleDateString("sv-SE")
if (!isDate(date)) throw new Error("Pass the demo date as YYYY-MM-DD.")
mkdirSync(dirname(filename), { recursive: true })
const db = openDatabase(filename)

try {
  if (db.fleet.list().drivers.length || db.orders.list().length) {
    console.error(`${filename} already has data. Delete it or set ROUTEMIND_DB to a new file.`)
    process.exitCode = 1
  } else {
    db.business.update({
      name: "RouteMind Demo Foods", contactName: "Operations desk", phone: "+91 98100 00000",
      email: "ops@routemind.demo", depotAddress: "Connaught Place, New Delhi 110001",
      currency: "INR", costPerKm: 12, costPerHour: 250,
    })
    const rahul = db.fleet.createDriver({ name: "Rahul Verma", phone: "+91 98100 11111", shiftStart: "09:00", shiftEnd: "13:00" })
    const priya = db.fleet.createDriver({ name: "Priya Singh", phone: "+91 98100 22222", shiftStart: "09:00", shiftEnd: "12:30" })
    db.fleet.createVehicle({ registration: "DL01AB1234", type: "Delivery van", capacity: 100, driverId: rahul.id })
    db.fleet.createVehicle({ registration: "DL01CD5678", type: "Mini van", capacity: 40, driverId: priya.id })
    db.orders.create({
      customer: "Khan Market Bakery", address: "Khan Market, New Delhi 110003", date, priority: "High",
      windowStart: "09:30", windowEnd: "10:30", parcelCount: 2, loadValue: 20, serviceMinutes: 10,
    })
    db.orders.create({
      customer: "India Gate Kiosk", address: "India Gate, New Delhi 110001", date, priority: "Standard",
      windowStart: "10:00", windowEnd: "11:30", parcelCount: 1, loadValue: 15, serviceMinutes: 10,
    })
    // A tight early window, a low-priority order, a late stop and one order too heavy for any van.
    db.orders.create({
      customer: "Karol Bagh Textiles", address: "Karol Bagh Market, New Delhi 110005", date, priority: "Standard",
      windowStart: "09:15", windowEnd: "10:00", parcelCount: 1, loadValue: 10, serviceMinutes: 10,
    })
    db.orders.create({
      customer: "Saket Electronics", address: "Select Citywalk, Saket, New Delhi 110017", date, priority: "Low",
      windowStart: "11:00", windowEnd: "12:30", parcelCount: 2, loadValue: 25, serviceMinutes: 10,
    })
    db.orders.create({
      customer: "Hauz Khas Cafe", address: "Hauz Khas Village, New Delhi 110016", date, priority: "Standard",
      windowStart: "11:30", windowEnd: "12:15", parcelCount: 1, loadValue: 15, serviceMinutes: 10,
    })
    db.orders.create({
      customer: "Okhla Machinery", address: "Okhla Industrial Estate Phase 3, New Delhi 110020", date, priority: "Standard",
      windowStart: "10:00", windowEnd: "12:00", parcelCount: 1, loadValue: 150, serviceMinutes: 10,
    })
    console.log(`Demo data for ${date} saved to ${filename}`)
    console.log("Start the API with ROUTEMIND_DB pointing at this file and ROUTEMIND_DEPOT_COORDINATES=77.2167,28.6315")
  }
} finally {
  db.close()
}
