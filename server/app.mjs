import express from "express"
import { validateBusiness } from "./business.mjs"
import { validatePlanningInputs } from "./constraints.mjs"
import { validateDeliveryEvent } from "./delivery.mjs"
import { validateDriver, validateVehicle } from "./fleet.mjs"
import { validateCustomerUpdate, validateOrder } from "./orders.mjs"
import { isDate } from "./validation.mjs"

const strategies = new Set(["midea", "graph", "greedy"])

export function createApp({ orders, fleet, plans, delivery, customerTracking, business, notifications, driverLocations }) {
  const app = express()
  app.use(express.json({ limit: "16kb" }))

  app.get("/api/orders", (_request, response) => {
    response.json(orders.list())
  })

  app.post("/api/orders", (request, response) => {
    const error = validateOrder(request.body)
    if (error) return response.status(400).json({ error })
    response.status(201).json(orders.create(request.body))
  })

  app.patch("/api/orders/:id", (request, response) => {
    const id = Number(/^RM-(\d+)$/.exec(request.params.id)?.[1])
    if (!Number.isSafeInteger(id)) return response.status(404).json({ error: "Order not found." })
    const cancel = request.body?.cancel === true
    const error = cancel ? null : validateOrder(request.body)
    if (error) return response.status(400).json({ error })
    const result = cancel ? orders.cancel(id) : orders.update(id, request.body)
    if (!result) return response.status(409).json({ error: "Only pending orders can be changed or cancelled." })
    response.json(result)
  })

  app.post("/api/orders/:id/tracking-link", (request, response) => {
    const id = Number(/^RM-(\d+)$/.exec(request.params.id)?.[1])
    const result = Number.isSafeInteger(id) && customerTracking.share(id)
    if (!result) return response.status(404).json({ error: "Order not found." })
    response.set("Cache-Control", "no-store").json(result)
  })

  app.get("/api/customer-tracking/:token", (request, response) => {
    const { token } = request.params
    const result = /^[A-Za-z0-9_-]{32}$/.test(token) && customerTracking.status(token)
    if (!result) return response.status(404).json({ error: "This tracking link was not found." })
    response.set("Cache-Control", "no-store").json(result)
  })

  app.get("/api/notifications", (_request, response) => response.json(notifications.list()))

  app.post("/api/notifications/read", (_request, response) => response.json({ updated: notifications.markRead() }))

  app.get("/api/drivers/:id/notifications", (request, response) => {
    if (!/^DRV-\d+$/.test(request.params.id)) return response.status(404).json({ error: "Driver not found." })
    response.json(notifications.forDriver(request.params.id))
  })

  app.get("/api/driver-locations", (_request, response) => response.json(driverLocations.all()))

  app.post("/api/drivers/:id/location", (request, response) => {
    if (!/^DRV-\d+$/.test(request.params.id) || !fleet.list().drivers.some((driver) => driver.id === request.params.id)) {
      return response.status(404).json({ error: "Driver not found." })
    }
    const location = driverLocations.record(request.params.id, request.body?.coordinates)
    if (!location) return response.status(400).json({ error: "Enter the location as longitude, latitude." })
    response.status(201).json(location)
  })

  app.get("/api/business", (_request, response) => response.json(business.get()))

  app.put("/api/business", (request, response) => {
    const error = validateBusiness(request.body)
    if (error) return response.status(400).json({ error })
    response.json(business.update(request.body))
  })

  app.patch("/api/customer-tracking/:token", (request, response) => {
    const { token } = request.params
    if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return response.status(404).json({ error: "This tracking link was not found." })
    const error = validateCustomerUpdate(request.body)
    if (error) return response.status(400).json({ error })
    const result = customerTracking.update(token, request.body)
    response.status(result.status).set("Cache-Control", "no-store").json(result.tracking ?? { error: result.error })
  })

  app.get("/api/fleet", (_request, response) => response.json(fleet.list()))

  app.post("/api/drivers", (request, response) => {
    const error = validateDriver(request.body)
    if (error) return response.status(400).json({ error })
    response.status(201).json(fleet.createDriver(request.body))
  })

  app.post("/api/vehicles", (request, response) => {
    const error = validateVehicle(request.body)
    if (error) return response.status(400).json({ error })
    const result = fleet.createVehicle(request.body)
    response.status(result.status).json(result.vehicle ?? { error: result.error })
  })

  app.get("/api/plans/latest", (request, response) => {
    const { date } = request.query
    if (!isDate(date)) return response.status(400).json({ error: "Enter a valid planning date." })
    response.json(plans.latest(date))
  })

  app.get("/api/plans", (request, response) => {
    const { date } = request.query
    if (!isDate(date)) return response.status(400).json({ error: "Enter a valid planning date." })
    response.json(plans.list(date))
  })

  app.get("/api/plans/validate", (request, response) => {
    const { date } = request.query
    if (!isDate(date)) return response.status(400).json({ error: "Enter a valid planning date." })
    response.json(validatePlanningInputs(date, orders.list(), fleet.list()))
  })

  app.get("/api/analytics", (request, response) => {
    const { date } = request.query
    if (!isDate(date)) return response.status(400).json({ error: "Enter a valid planning date." })
    response.json(plans.analytics(date))
  })

  app.post("/api/plans", async (request, response) => {
    const { date, travelMode = "coordinates", strategy = "midea" } = request.body ?? {}
    if (!isDate(date)) return response.status(400).json({ error: "Enter a valid planning date." })
    if (travelMode !== "demo" && travelMode !== "road" && travelMode !== "coordinates") {
      return response.status(400).json({ error: "Select a valid travel mode." })
    }
    if (!strategies.has(strategy)) return response.status(400).json({ error: "Select a valid planning method." })
    const result = await delivery.generate(date, travelMode, strategy)
    response.status(result.status).json(result.plan ?? { error: result.error })
  })

  app.post("/api/plans/replan", async (request, response) => {
    const { date, planId, travelMode, strategy } = request.body ?? {}
    if (!isDate(date) || !Number.isSafeInteger(planId) || planId < 1) {
      return response.status(400).json({ error: "Select a valid saved plan." })
    }
    if ((travelMode !== undefined && travelMode !== "road") ||
      (strategy !== undefined && !strategies.has(strategy))) {
      return response.status(400).json({ error: "Select valid replanning settings." })
    }
    const result = await delivery.replan(date, planId, { travelMode, strategy })
    response.status(result.status).json(result.plan ?? { error: result.error })
  })

  app.post("/api/delivery-events", (request, response) => {
    const error = validateDeliveryEvent(request.body)
    if (error) return response.status(400).json({ error })
    const result = delivery.record(request.body)
    response.status(result.status).json(result.plan ?? { error: result.error })
  })

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: "API endpoint not found." })
  })

  app.use((error, _request, response, _next) => {
    if (error.type === "entity.parse.failed") {
      return response.status(400).json({ error: "Send valid JSON." })
    }
    if (error.type === "entity.too.large") {
      return response.status(413).json({ error: "The request is too large." })
    }
    console.error(error)
    response.status(500).json({ error: "RouteMind could not complete the request." })
  })

  return app
}
