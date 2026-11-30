import type { Driver, Order, Vehicle } from "./data"

export type OrderDraft = Pick<Order,
  "customer" | "address" | "date" | "priority" | "windowStart" | "windowEnd" |
  "parcelCount" | "loadValue" | "serviceMinutes"
>

export type DriverDraft = Pick<Driver, "name" | "phone" | "shiftStart" | "shiftEnd">
export type VehicleDraft = Pick<Vehicle, "type" | "capacity" | "driverId"> & {
  registration: string
}

export type TravelMode = "demo" | "road" | "coordinates"

export type RoutePlan = {
  id: number
  date: string
  createdAt: string
  method: string
  travelSource: string
  travelMode?: TravelMode
  orderCount: number
  depot?: [number, number]
  previousPlanId?: number
  replanned?: boolean
  event?: {
    vehicleId: string
    type: "delivered" | "delay"
    orderId: string | null
    at: string
    delayMinutes: number | null
  }
  routes: {
    vehicleId: string
    driverId: string
    driverName: string
    shiftStart?: string
    shiftEnd?: string
    capacityKg: number
    loadKg: number
    distanceKm: number
    durationMinutes: number
    returnAt: string | null
    readyAt?: string
    stops: {
      orderId: string
      address: string
      eta: string
      window: string
      loadKg: number
      serviceMinutes?: number
      completedAt?: string
      coordinates?: [number, number]
    }[]
  }[]
  unassigned: { orderId: string, address: string, reason: string, coordinates?: [number, number] }[]
  optimization?: OptimizationRun
  metrics?: PlanMetrics
}

export type PlanMetrics = {
  distanceKm: number
  durationMinutes: number
  assigned: number
  unassigned: number
  estimatedCost: number
  currency: string
}

export type Business = {
  name: string
  contactName: string
  phone: string
  email: string
  depotAddress: string
  currency: string
  costPerKm: number
  costPerHour: number
  updatedAt: string | null
}

export function getBusiness(signal: AbortSignal) {
  return request<Business>("/api/business", { signal })
}

export function saveBusiness(business: Omit<Business, "updatedAt">) {
  return post<Business>("/api/business", business, "PUT")
}

export type OptimizationRun = {
  pipeline: string
  note?: string
  graph?: { nodes: number, edges: number }
  stats?: {
    algorithm: string
    populationSize: number
    selectionSize: number
    generations: number
    evaluations: number
    clusters: number
    runtimeMs: number
    history?: [number, number][]
  }
  scores?: Record<string, number>
  baseline?: { fitness: number, assigned: number, distanceKm: number }
  selected?: { fitness: number, assigned: number, distanceKm: number }
  candidatesChecked?: number
  rejectedCandidates?: { fitness: number, violations: string[] }[]
}

export type PlanAnalytics = {
  planId: number
  travelMode: TravelMode
  orderCount: number
  completed: number
  pending: number
  unassigned: number
  distanceKm: number
  delayCount: number
  delayMinutes: number
  metrics: PlanMetrics | null
  routes: {
    vehicleId: string
    driverName: string
    completed: number
    pending: number
    distanceKm: number
    durationMinutes: number
  }[]
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("The RouteMind API is unavailable.")
  }

  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? "The request failed.")
  return result
}

export function listOrders(signal: AbortSignal) {
  return request<Order[]>("/api/orders", { signal })
}

export function createOrder(order: OrderDraft) {
  return post<Order>("/api/orders", order)
}

export function changeOrder(id: string, changes: OrderDraft | { cancel: true }) {
  return post<Order>(`/api/orders/${encodeURIComponent(id)}`, changes, "PATCH")
}

function post<T>(url: string, input: object, method = "POST") {
  return request<T>(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })
}

export function listFleet(signal: AbortSignal) {
  return request<{ drivers: Driver[], vehicles: Vehicle[] }>("/api/fleet", { signal })
}

export function createDriver(driver: DriverDraft) {
  return post<Driver>("/api/drivers", driver)
}

export function createVehicle(vehicle: VehicleDraft) {
  return post<Vehicle>("/api/vehicles", vehicle)
}

export function getLatestPlan(date: string, signal: AbortSignal) {
  return request<RoutePlan | null>(`/api/plans/latest?date=${encodeURIComponent(date)}`, { signal })
}

export function listPlans(date: string, signal: AbortSignal) {
  return request<RoutePlan[]>(`/api/plans?date=${encodeURIComponent(date)}`, { signal })
}

export function getAnalytics(date: string, signal: AbortSignal) {
  return request<PlanAnalytics | null>(`/api/analytics?date=${encodeURIComponent(date)}`, { signal })
}

export type PlanningCheck = {
  date: string
  orders: number
  vehicles: number
  totalLoadKg: number
  totalCapacityKg: number
  valid: boolean
  issues: { level: "error" | "warning", orderId?: string, message: string }[]
}

export function validatePlanning(date: string, signal: AbortSignal) {
  return request<PlanningCheck>(`/api/plans/validate?date=${encodeURIComponent(date)}`, { signal })
}

export function generatePlan(date: string) {
  return post<RoutePlan>("/api/plans", { date, travelMode: "road", strategy: "midea" })
}

export function replanRemaining(date: string, planId: number) {
  return post<RoutePlan>("/api/plans/replan", { date, planId, travelMode: "road", strategy: "midea" })
}

export type DeliveryUpdate =
  | { type: "delivered", orderId: string, at: string }
  | { type: "delay", minutes: number }

export function recordDeliveryEvent(date: string, planId: number, vehicleId: string, event: DeliveryUpdate) {
  return post<RoutePlan>("/api/delivery-events", { date, planId, vehicleId, ...event })
}

export type CustomerTrackingStatus = {
  orderId: string
  date: string
  window: string
  status: "Awaiting scheduling" | "Scheduled" | "Delivered" | "Cancelled"
  eta: string | null
  completedAt: string | null
  updates: { createdAt: string, title: string, message: string }[]
  deliveryNote: string | null
  canUpdate: boolean
}

export type CustomerUpdate = { address?: string, windowStart?: string, windowEnd?: string, note?: string }

export function updateCustomerTracking(token: string, update: CustomerUpdate) {
  return post<CustomerTrackingStatus>(`/api/customer-tracking/${encodeURIComponent(token)}`, update, "PATCH")
}

export type Notification = {
  id: number
  createdAt: string
  planId: number
  date: string
  audience: "driver" | "customer" | "business"
  driverId: string | null
  orderId: string | null
  title: string
  message: string
  readAt: string | null
}

export function listNotifications(signal: AbortSignal) {
  return request<{ unread: number, items: Notification[] }>("/api/notifications", { signal })
}

export function markNotificationsRead() {
  return post<{ updated: number }>("/api/notifications/read", {})
}

export type DriverLocation = { driverId: string, recordedAt: string, coordinates: [number, number] }

export function shareDriverLocation(driverId: string, coordinates: string) {
  return post<DriverLocation>(`/api/drivers/${encodeURIComponent(driverId)}/location`, { coordinates })
}

export function listDriverLocations(signal: AbortSignal) {
  return request<DriverLocation[]>("/api/driver-locations", { signal })
}

export function listDriverNotifications(driverId: string, signal: AbortSignal) {
  return request<Notification[]>(`/api/drivers/${encodeURIComponent(driverId)}/notifications`, { signal })
}

export function createTrackingLink(id: string) {
  return post<{ token: string }>(`/api/orders/${encodeURIComponent(id)}/tracking-link`, {})
}

export function getCustomerTracking(token: string, signal: AbortSignal) {
  return request<CustomerTrackingStatus>(`/api/customer-tracking/${encodeURIComponent(token)}`, { signal })
}
