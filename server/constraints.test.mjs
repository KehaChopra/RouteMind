import assert from "node:assert/strict"
import { test } from "node:test"
import { validatePlanningInputs } from "./constraints.mjs"

const date = "2026-11-01"
const order = {
  date, status: "Unassigned", address: "7 Ashok Lane, West End", priority: "Standard",
  windowStart: "09:00", windowEnd: "10:00", window: "09:00–10:00", loadValue: 10, serviceMinutes: 10,
}
const fleet = {
  drivers: [{ id: "D1", status: "Available", shiftStart: "09:00", shiftEnd: "17:00" }],
  vehicles: [{ id: "V1", driverId: "D1", status: "Available", capacity: 50 }],
}

test("constraint validation reports input problems before optimization", () => {
  assert.equal(validatePlanningInputs(date, [{ ...order, id: "A" }], fleet).valid, true)
  const result = validatePlanningInputs(date, [
    { ...order, id: "HEAVY", loadValue: 80 },
    { ...order, id: "NIGHT", windowStart: "20:00", windowEnd: "21:00", window: "20:00–21:00" },
    { ...order, id: "SHORT", address: "Somewhere" },
  ], fleet)
  assert.equal(result.valid, false)
  const messages = result.issues.map((issue) => issue.message).join("\n")
  assert.match(messages, /HEAVY weighs 80 kg/)
  assert.match(messages, /NIGHT's window/)
  assert.match(messages, /SHORT's address looks incomplete/)
  assert.match(messages, /exceeds the fleet/)
  assert.match(validatePlanningInputs(date, [{ ...order, id: "A" }], { drivers: [], vehicles: [] }).issues[0].message, /No available driver/)
})
