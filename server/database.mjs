import { DatabaseSync } from "node:sqlite"
import { createBusinessTable, planMetrics, prepareBusiness } from "./business.mjs"
import { createNotificationsTable, prepareNotifications } from "./notifications.mjs"
import { createDriverLocationsTable, prepareDriverLocations } from "./driver-locations.mjs"
import { createCustomerTrackingTable, prepareCustomerTracking } from "./customer-tracking.mjs"
import { createDeliveryEventsTable, prepareDelivery } from "./delivery.mjs"
import { createFleetTables, prepareFleet } from "./fleet.mjs"
import { createOrdersTable, prepareOrders } from "./orders.mjs"
import { createPlansTable, createPlanTravelTable, preparePlans } from "./plans.mjs"

export function openDatabase(filename, { roadProvider, depotCoordinates, scoreGraph, optimizeRoutes } = {}) {
  const db = new DatabaseSync(filename)
  db.exec("PRAGMA busy_timeout = 5000")
  db.exec("BEGIN IMMEDIATE")
  try {
    const { user_version: version } = db.prepare("PRAGMA user_version").get()
    if (version < 1) createOrdersTable(db)
    if (version < 2) createFleetTables(db)
    if (version < 3) createPlansTable(db)
    if (version < 4) createDeliveryEventsTable(db)
    if (version < 5) createPlanTravelTable(db)
    if (version < 6) createCustomerTrackingTable(db)
    if (version < 7) db.exec("ALTER TABLE orders ADD COLUMN coordinates TEXT")
    if (version < 8) createBusinessTable(db)
    if (version < 9) createNotificationsTable(db)
    if (version < 10) createDriverLocationsTable(db)
    if (version < 11) db.exec("ALTER TABLE orders ADD COLUMN deliveryNote TEXT")
    if (version < 11) db.exec("PRAGMA user_version = 11")
    db.exec("COMMIT")
  } catch (error) {
    db.exec("ROLLBACK")
    db.close()
    throw error
  }
  const business = prepareBusiness(db)
  const plans = preparePlans(db)
  const savePlan = plans.save
  // Every saved plan carries its DFD 4.7 metrics, priced with the current D1 cost rules.
  // and the affected drivers and customers are notified of new routes and revised ETAs.
  const notifications = prepareNotifications(db)
  const orders = prepareOrders(db)
  plans.save = (plan) => {
    const previous = plan.previousPlanId ? plans.get(plan.previousPlanId) : plans.latest(plan.date)
    const saved = savePlan({ ...plan, metrics: planMetrics(plan, business.get()) })
    notifications.publish(previous, saved)
    orders.applyPlan(saved)
    return saved
  }
  const stores = { orders, fleet: prepareFleet(db), plans, business, notifications }
  return {
    ...stores, delivery: prepareDelivery(db, stores, roadProvider, depotCoordinates, scoreGraph, optimizeRoutes),
    driverLocations: prepareDriverLocations(db),
    customerTracking: prepareCustomerTracking(db, stores, notifications), close: () => db.close(),
  }
}
