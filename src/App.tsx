import { FormEvent, useEffect, useState } from "react"
import {
  createDriver,
  createOrder,
  changeOrder,
  createTrackingLink,
  createVehicle,
  generatePlan,
  getAnalytics,
  getBusiness,
  validatePlanning,
  type PlanningCheck,
  listNotifications,
  listDriverNotifications,
  listDriverLocations,
  shareDriverLocation,
  type DriverLocation,
  markNotificationsRead,
  type Notification,
  saveBusiness,
  type Business,
  getCustomerTracking,
  updateCustomerTracking,
  type CustomerUpdate,
  getLatestPlan,
  listFleet,
  listOrders,
  listPlans,
  recordDeliveryEvent,
  replanRemaining,
  type DeliveryUpdate,
  type CustomerTrackingStatus,
  type DriverDraft,
  type OrderDraft,
  type RoutePlan,
  type OptimizationRun,
  type VehicleDraft,
} from "./api"
import { comparePlans } from "./reporting"
import { AiStepper, AttentionCard, DeliveryTimeline, KpiCards, RouteMap, placeName, routeColors } from "./planner-visuals"
import { BarList, Donut, Hero, ProgressTracker, Sparkline, StatCards } from "./page-visuals"
import {
  Driver,
  Order,
  Vehicle,
} from "./data"

type Page = "overview" | "planner" | "orders" | "fleet" | "tracking" | "driver" | "analytics" | "history" | "settings" | "customer"

type IconName = "analytics" | "bell" | "calendar" | "check" | "chevron" | "clock" | "close" | "download" | "edit" | "fleet" | "history" | "info" | "locate" | "map" | "menu" | "minus" | "orders" | "overview" | "plus" | "route" | "save" | "search" | "settings" | "spark" | "tracking" | "truck" | "user" | "warning"

const paths: Record<IconName, React.ReactNode> = {
  analytics: (
    <>
      <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 11h18" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  download: (
    <>
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 20h16" />
    </>
  ),
  edit: (
    <>
      <path d="m4 20 4.5-1 10-10-3.5-3.5-10 10L4 20Z" />
      <path d="m13.5 7 3.5 3.5" />
    </>
  ),
  fleet: (
    <>
      <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  locate: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle cx="12" cy="12" r="7" />
    </>
  ),
  map: (
    <>
      <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" />
      <path d="M9 3v15M15 6v15" />
    </>
  ),
  menu: <path d="M5 7h14M5 12h14M5 17h14" />,
  minus: <path d="M5 12h14" />,
  orders: (
    <>
      <path d="M6 4h12v17H6zM9 4V2h6v2M9 9h6M9 13h6M9 17h4" />
    </>
  ),
  overview: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  route: (
    <>
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="6" r="2" />
      <path d="M8 18h3a3 3 0 0 0 3-3v-1a3 3 0 0 0-3-3H9a3 3 0 0 1-3-3V6M16 6h-3" />
    </>
  ),
  save: (
    <>
      <path d="M4 4h14l2 2v14H4zM8 4v6h8V4M8 20v-6h8v6" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19 12a7 7 0 0 0-.1-1l2-1.6-2-3.4-2.5 1A7 7 0 0 0 15 6l-.4-2.7h-4L10 6a7 7 0 0 0-1.5.9l-2.5-1-2 3.5L6 11a7 7 0 0 0 0 2l-2 1.6L6 18l2.5-1A7 7 0 0 0 10 18l.5 2.7h4L15 18a7 7 0 0 0 1.5-.9l2.5 1 2-3.5-2-1.6a7 7 0 0 0 .1-1Z" />
    </>
  ),
  spark: (
    <>
      <path d="m12 3 1.2 3.8L17 8l-3.8 1.2L12 13l-1.2-3.8L7 8l3.8-1.2L12 3Z" />
      <path d="m5 13 .8 2.2L8 16l-2.2.8L5 19l-.8-2.2L2 16l2.2-.8L5 13Z" />
    </>
  ),
  tracking: (
    <>
      <circle cx="12" cy="10" r="3" />
      <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
    </>
  ),
  truck: (
    <>
      <path d="M3 5h11v11H3zM14 9h4l3 3v4h-7z" />
      <circle cx="7" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-5 3-8 8-8s8 3 8 8" />
    </>
  ),
  warning: (
    <>
      <path d="M10.3 3.7 2.6 18a2 2 0 0 0 1.8 3h15.2a2 2 0 0 0 1.8-3L13.7 3.7a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </>
  ),
}

function Icon({ name, size = 18 }: { name: IconName, size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="icon"
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
    >
      {paths[name]}
    </svg>
  )
}

function Button({
  ariaLabel,
  children,
  variant = "secondary",
  onClick,
  type = "button",
  disabled = false,
}: {
  ariaLabel?: string
  children: React.ReactNode
  variant?: "primary" | "secondary" | "quiet" | "danger"
  onClick?: () => void
  type?: "button" | "submit"
  disabled?: boolean
}) {
  return (
    <button
      aria-label={ariaLabel}
      className={`btn btn-${variant}`}
      disabled={disabled}
      onClick={onClick}
      type={type}
    >
      {children}
    </button>
  )
}

const pageTitles: Record<Page, string> = {
  overview: "Overview",
  planner: "Route Planner",
  orders: "Orders",
  fleet: "Drivers & Vehicles",
  tracking: "Live Tracking",
  driver: "Driver View",
  analytics: "Analytics",
  history: "Optimization History",
  settings: "Settings",
  customer: "Delivery status",
}

const navGroups: {
  label: string
  items: { page: Page, label: string, icon: IconName }[]
}[] = [
  {
    label: "Workspace",
    items: [
      { page: "overview", label: "Overview", icon: "overview" },
      { page: "planner", label: "Route Planner", icon: "route" },
      { page: "orders", label: "Orders", icon: "orders" },
      { page: "fleet", label: "Drivers & Vehicles", icon: "fleet" },
      { page: "tracking", label: "Live Tracking", icon: "tracking" },
      { page: "driver", label: "Driver View", icon: "truck" },
      { page: "analytics", label: "Analytics", icon: "analytics" },
    ],
  },
  {
    label: "Management",
    items: [
      { page: "history", label: "Optimization History", icon: "history" },
      { page: "settings", label: "Settings", icon: "settings" },
    ],
  },
]

function Brand() {
  return (
    <div className="brand">
      <svg fill="none" viewBox="0 0 38 38">
        <path d="M9 28c0-6 9-4 9-10 0-4-5-4-5-8" />
        <circle cx="9" cy="29" r="3" />
        <path d="M27 8c-4.4 0-8 3.4-8 7.7 0 5.7 8 13.3 8 13.3s8-7.6 8-13.3C35 11.4 31.4 8 27 8Z" />
        <circle cx="27" cy="15.5" r="2.5" />
      </svg>
      <span>RouteMind</span>
    </div>
  )
}

function Status({ value }: { value: string }) {
  return (
    <span
      className={`status status-${value.toLowerCase().replace(/ /g, "-")}`}
    >
      <i />
      {value}
    </span>
  )
}

function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle: string
  actions?: React.ReactNode
}) {
  return (
    <div className="page-header">
      <div>
        <div className="eyebrow">Operations workspace</div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

function Drawer({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div className="overlay" onMouseDown={onClose}>
      <aside className="drawer" onMouseDown={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            aria-label="Close details"
            className="icon-btn"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  )
}

function Modal({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle: string
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <div className="overlay modal-overlay" onMouseDown={onClose}>
      <section className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button
            aria-label="Close form"
            className="icon-btn"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}

function OverviewPage({ date, setDate, orders, ordersLoading, ordersError, goTo }: ReportDate & {
  orders: Order[]
  ordersLoading: boolean
  ordersError: string
  goTo: (page: Page) => void
}) {
  const { data: plan, loading, error, retry } = useDatedReport(date, getLatestPlan)
  const [business, setBusiness] = useState("")
  const [focus, setFocus] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getBusiness(controller.signal).then((result) => { if (!controller.signal.aborted) setBusiness(result.name) }).catch(() => {})
    return () => controller.abort()
  }, [])
  const datedOrders = orders.filter((order) => order.date === date && order.status !== "Cancelled")
  const delivered = datedOrders.filter((order) => order.status === "Delivered").length
  const activeRoutes = plan?.routes.filter((route) => route.stops.length) ?? []
  const hour = new Date().getHours()
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
  const upcoming = activeRoutes
    .flatMap((route, index) => route.stops.filter((stop) => !stop.completedAt).map((stop) => ({ stop, route, color: routeColors[index % routeColors.length] })))
    .sort((a, b) => a.stop.eta.localeCompare(b.stop.eta))
    .slice(0, 6)
  const customers = new Map(orders.map((order) => [order.id, order]))
  return (
    <div className="page">
      <PageHeader title="Overview" subtitle="Today's deliveries, routes and anything that needs your attention."
        actions={<ReportDatePicker date={date} setDate={setDate} />} />
      <Hero
        subtitle={plan
          ? `${datedOrders.length} orders · ${activeRoutes.length} van${activeRoutes.length === 1 ? "" : "s"} on the road · plan #${plan.id} by ${plan.method}`
          : datedOrders.length ? `${datedOrders.length} orders are waiting. Run the AI planner to build today's routes.` : "No orders for this date yet. Add orders to start planning."}
        title={`${greeting}${business ? `, ${business}` : ""} 👋`}
      >
        <Button onClick={() => goTo("planner")} variant="primary"><Icon name="spark" size={16} />{plan ? "Open Route Planner" : "Plan today's routes"}</Button>
        <Button onClick={() => goTo("tracking")}><Icon name="tracking" size={16} />Live Tracking</Button>
      </Hero>
      {(loading || ordersLoading) && <p role="status">Loading overview…</p>}
      {error && <div><p role="alert">{error}</p><Button onClick={retry}>Retry plan</Button></div>}
      {ordersError && <p role="alert">{ordersError}</p>}
      {!loading && !ordersLoading && !ordersError && (
        <StatCards stats={[
          { icon: "📦", label: "Orders today", value: datedOrders.length, note: `${datedOrders.filter((order) => order.priority === "High").length} high priority` },
          { icon: "✅", label: "Delivered", value: delivered, suffix: ` / ${datedOrders.length}`, tint: "#e3efdf",
            badge: datedOrders.length ? { text: `${Math.round(delivered / datedOrders.length * 100)}% complete`, tone: "good" } : undefined },
          { icon: "🚚", label: "Vans on the road", value: activeRoutes.length, suffix: plan ? ` / ${plan.routes.length}` : "", tint: "#eaf0f4" },
          { icon: "🛣️", label: "Planned distance", value: plan?.metrics?.distanceKm ?? 0, decimals: 1, suffix: " km", tint: "#f6efe0",
            note: plan?.metrics ? `≈ ${formatCost(plan.metrics)} estimated` : "No plan yet" },
        ]} />
      )}
      {plan && (
        <>
          <div className="rm-grid">
            <RouteMap focus={focus} hovered={hovered} plan={plan} setFocus={setFocus} setHovered={setHovered} title="Today's delivery network" />
            <AttentionCard plan={plan} setHovered={setHovered} />
          </div>
          <div className="rm-grid">
            <section className="panel">
              <div className="panel-head">
                <div><h2>Upcoming deliveries</h2><p>Next pending stops across all vans</p></div>
                <Button onClick={() => goTo("tracking")}>View tracking</Button>
              </div>
              <div className="rm-upcoming">
                {upcoming.length === 0 && <p className="rm-all-good">✓ Every planned stop has been delivered.</p>}
                {upcoming.map(({ stop, route, color }) => (
                  <div className={`rm-upcoming-row ${hovered === stop.orderId ? "hot" : ""}`} key={stop.orderId}
                    onMouseEnter={() => setHovered(stop.orderId)} onMouseLeave={() => setHovered(null)}>
                    <time>{stop.eta}</time>
                    <div>
                      <b>{customers.get(stop.orderId)?.customer ?? placeName(stop.address)}</b>
                      <small>{stop.address}</small>
                    </div>
                    <span className="rm-van-tag" style={{ color, borderColor: color }}>{route.driverName.split(" ")[0]}</span>
                    {customers.get(stop.orderId)?.priority === "High" && <span className="rm-pill high">High</span>}
                  </div>
                ))}
              </div>
            </section>
            <section className="panel">
              <div className="panel-head"><div><h2>Van progress</h2><p>Delivered stops out of planned stops</p></div></div>
              <BarList unit="" items={activeRoutes.map((route) => ({
                label: `${route.driverName} · ${route.vehicleId}`,
                value: route.stops.filter((stop) => stop.completedAt).length,
                detail: `of ${route.stops.length} stops · ${route.loadKg}/${route.capacityKg} kg`,
                color: routeColors[plan.routes.indexOf(route) % routeColors.length],
              }))} max={Math.max(1, ...activeRoutes.map((route) => route.stops.length))} />
            </section>
          </div>
        </>
      )}
    </div>
  )
}

function RoadAttribution() {
  return (
    <small className="road-attribution">
      © <a href="https://openrouteservice.org/">openrouteservice.org by HeiGIT</a>
      {" · "}Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
    </small>
  )
}

function StopMap({ stops }: { stops: RoutePlan["routes"][number]["stops"] }) {
  const points = stops.filter((stop) => stop.coordinates)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState("")
  const stop = points.find((item) => item.orderId === selected) ?? points[0]
  if (!stop?.coordinates) return null
  const [lon, lat] = stop.coordinates
  const bounds = [
    Math.max(-180, lon - .01), Math.max(-85, lat - .008),
    Math.min(180, lon + .01), Math.min(85, lat + .008),
  ]
  const map = new URL("https://www.openstreetmap.org/export/embed.html")
  map.search = new URLSearchParams({ bbox: bounds.join(","), layer: "mapnik", marker: `${lat},${lon}` }).toString()
  return (
    <div className="stop-map">
      <Button onClick={() => setOpen(!open)}>{open ? "Hide stop map" : "Show stop map"}</Button>
      {open && (
        <>
          <select className="select" aria-label="Stop on map" value={stop.orderId} onChange={(event) => setSelected(event.target.value)}>
            {points.map((item) => <option value={item.orderId} key={item.orderId}>{item.orderId} · {item.address}</option>)}
          </select>
          <iframe title={`Map for ${stop.orderId}`} src={map.href} loading="lazy" referrerPolicy="no-referrer" />
        </>
      )}
    </div>
  )
}

function PlannerPage({ date, setDate }: {
  date: string
  setDate: (date: string) => void
}) {
  const [plan, setPlan] = useState<RoutePlan | null>(null)
  const [selected, setSelected] = useState("")
  const [loading, setLoading] = useState(Boolean(date))
  const [optimizing, setOptimizing] = useState(false)
  const [error, setError] = useState("")
  const [check, setCheck] = useState<PlanningCheck | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const route = plan?.routes.find((item) => item.vehicleId === selected) ?? plan?.routes[0]
  const names = new Map([
    ...(plan?.routes.flatMap((item) => item.stops.map((stop) => [stop.orderId, placeName(stop.address)] as const)) ?? []),
    ...(plan?.unassigned.map((item) => [item.orderId, placeName(item.address)] as const) ?? []),
  ])
  const chooseVan = (vehicleId: string | null) => {
    setFocus(vehicleId)
    if (vehicleId) setSelected(vehicleId)
  }

  useEffect(() => {
    if (!date) return
    const controller = new AbortController()
    validatePlanning(date, controller.signal).then((result) => { if (!controller.signal.aborted) setCheck(result) }).catch(() => {})
    getLatestPlan(date, controller.signal)
      .then((saved) => {
        if (controller.signal.aborted) return
        setPlan(saved)
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not load the saved plan. Check that the RouteMind API is running.")
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [date, plan?.id])

  const changeDate = (nextDate: string) => {
    if (nextDate === date) return
    setPlan(null)
    setCheck(null)
    setSelected("")
    setError("")
    setLoading(Boolean(nextDate))
    setDate(nextDate)
  }

  const optimize = async () => {
    if (!date || optimizing || loading) return
    setOptimizing(true)
    setError("")
    try {
      setPlan(plan ? await replanRemaining(date, plan.id) : await generatePlan(date))
      setSelected("")
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not generate a route plan.")
    } finally {
      setOptimizing(false)
    }
  }

  return (
    <div className="page planner-page">
      <PageHeader
        title="Route Planner"
        subtitle="Build delivery routes from saved orders and available driver–vehicle pairs."
        actions={
          <>
            <label className="date-control">
              <Icon name="calendar" size={16} />
              <input
                aria-label="Planning date"
                disabled={optimizing}
                onChange={(event) => changeDate(event.target.value)}
                type="date"
                value={date}
              />
            </label>
            <Button disabled={!date || loading || optimizing} onClick={optimize} variant="primary">
              <Icon name="spark" size={16} />
              {optimizing ? "Optimizing…" : plan ? "Replan remaining stops" : "Optimize Routes"}
            </Button>
          </>
        }
      />
      <div className="planner-note">
        <span><Icon name="info" size={15} /> {plan && plan.travelMode !== "road"
          ? "Replan to use road distances and estimated driving times."
          : "Plans use estimated driving distances and times."}</span>
        {plan && <strong>Saved plan #{plan.id} · {plan.travelSource}</strong>}
      </div>
      {plan?.travelMode === "road" && <RoadAttribution />}
      {check && <ConstraintCheck check={check} />}
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading saved plan…</p>}
      {!plan && !loading && !optimizing && !error && (
        <p>{date ? "Select Optimize Routes to create the first plan for this date." : "Choose a planning date."}</p>
      )}
      {plan && <KpiCards key={plan.id} plan={plan} />}
      {(plan || optimizing) && (
        <div className="rm-grid">
          {plan ? (
            <RouteMap focus={focus} hovered={hovered} plan={plan} setFocus={chooseVan} setHovered={setHovered} title="Live route map" />
          ) : (
            <section className="panel rm-map-panel rm-map-loading"><p role="status">Building the delivery graph…</p></section>
          )}
          <AiStepper method={plan?.method} names={names} optimizing={optimizing} run={optimizing ? undefined : plan?.optimization} />
        </div>
      )}
      {plan && (
        <div className="rm-grid">
          <DeliveryTimeline focus={focus} hovered={hovered} plan={plan} setHovered={setHovered} />
          <AttentionCard plan={plan} setHovered={setHovered} />
        </div>
      )}
      {plan && (
        <>
          <div className="planner-results">
            <section className="panel route-inspector">
              <div className="panel-head">
                <div>
                  <h2>Route details</h2>
                  <p>{plan.orderCount - plan.unassigned.length} of {plan.orderCount} orders assigned{plan.metrics && ` · ${plan.metrics.distanceKm} km · ${formatCost(plan.metrics)}`}</p>
                </div>
              </div>
              <div className="route-card-list">
                {plan.routes.length === 0 && <p>No routes generated for this date.</p>}
                {plan.routes.map((item) => (
                  <button
                    aria-pressed={route?.vehicleId === item.vehicleId}
                    className={`route-row ${route?.vehicleId === item.vehicleId ? "selected" : ""}`}
                    key={item.vehicleId}
                    onClick={() => chooseVan(item.vehicleId)}
                  >
                    <div className="route-row-top">
                      <div>
                        <strong>{item.driverName}</strong>
                        <small>{item.vehicleId}</small>
                      </div>
                      <Icon name="chevron" size={16} />
                    </div>
                    <div className="route-row-stats">
                      <span>{item.stops.length} stops</span>
                      <span>{item.distanceKm} km</span>
                      <span>{item.loadKg} / {item.capacityKg} kg</span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
            {route && (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Stop sequence</h2>
                    <p>{route.driverName} · {route.returnAt ? `Estimated depot return ${route.returnAt}` : "Depot return falls outside the shift"}</p>
                  </div>
                </div>
                <DataTable
                  headers={["Stop", "Order", "Delivery address", "ETA", "Delivery window", "Delivered at", "Load"]}
                  rows={route.stops.map((stop, index) => [
                    index + 1, stop.orderId, stop.address, stop.eta, stop.window, stop.completedAt ?? "—", `${stop.loadKg} kg`,
                  ])}
                />
                <StopMap key={route.vehicleId} stops={route.stops} />
              </section>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function ConstraintCheck({ check }: { check: PlanningCheck }) {
  return (
    <section className="panel stop-panel">
      <div className="panel-head">
        <div>
          <h2>Constraint validation</h2>
          <p>{check.orders} pending orders · {check.vehicles} available vehicle(s) · load {check.totalLoadKg} / {check.totalCapacityKg} kg</p>
        </div>
        <Status value={check.valid ? (check.issues.length ? "Warnings" : "Ready") : "Issues found"} />
      </div>
      {check.issues.length > 0 && (
        <DataTable headers={["Level", "Issue"]} rows={check.issues.map((issue) => [issue.level === "error" ? "Error" : "Warning", issue.message])} />
      )}
    </section>
  )
}

function aiRows(run: OptimizationRun): [string, string][] {
  const rows: [string, string][] = [["Pipeline", run.pipeline]]
  if (run.note) rows.push(["Note", run.note])
  if (run.graph) rows.push(["Delivery graph (4.4)", `${run.graph.nodes} nodes · ${run.graph.edges} edges`])
  if (run.stats) {
    rows.push(["MIDEA search (4.5)", `${run.stats.generations} generations · ${run.stats.evaluations} candidate plans · population ${run.stats.populationSize}`])
    rows.push(["Mixture clusters", String(run.stats.clusters)])
    rows.push(["Runtime", `${run.stats.runtimeMs} ms`])
  }
  if (run.baseline && run.selected) {
    rows.push(["GNN-guided start", `${run.baseline.assigned} assigned · ${run.baseline.distanceKm} km`])
    rows.push(["Selected plan", `${run.selected.assigned} assigned · ${run.selected.distanceKm} km`])
  }
  if (run.candidatesChecked) {
    rows.push(["Constraint check (4.6)", `${run.candidatesChecked} candidate(s) checked · ${run.rejectedCandidates?.length ?? 0} rejected`])
  }
  return rows
}

function DataTable({
  headers,
  rows,
  onRow,
}: {
  headers: string[]
  rows: React.ReactNode[][]
  onRow?: (index: number) => void
}) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} onClick={() => onRow?.(ri)}>
              {row.map((cell, ci) => (
                <td key={ci}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function OrderDrawer({ order, onClose, onEdit, onCancel }: {
  order: Order, onClose: () => void, onEdit: () => void, onCancel: () => Promise<void>
}) {
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState("")
  const cancel = async () => {
    if (!window.confirm(`Cancel delivery ${order.id}?`)) return
    setCancelling(true)
    setCancelError("")
    try {
      await onCancel()
    } catch (failure) {
      setCancelError(failure instanceof Error ? failure.message : "Could not cancel the order.")
    } finally {
      setCancelling(false)
    }
  }
  const [link, setLink] = useState("")
  const [linkError, setLinkError] = useState("")
  const [creating, setCreating] = useState(false)
  const share = async () => {
    setCreating(true)
    setLinkError("")
    try {
      const { token } = await createTrackingLink(order.id)
      setLink(`${location.origin}${location.pathname}#/customer/${token}`)
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : "Could not create the tracking link.")
    } finally {
      setCreating(false)
    }
  }
  return (
    <Drawer onClose={onClose} subtitle={order.customer} title={order.id}>
      <div className="drawer-status">
        <Status value={order.status} />
        <span>Delivery on {order.date}</span>
      </div>
      <DetailSection title="Customer & delivery">
        <Detail label="Customer" value={order.customer} />
        <Detail label="Address" value={order.address} />
        {order.deliveryNote && <Detail label="Customer instructions" value={order.deliveryNote} />}
        <Detail label="Time window" value={order.window} />
        <Detail label="Service time" value={order.service} />
      </DetailSection>
      <DetailSection title="Order requirements">
        <Detail
          label="Parcel load"
          value={`${order.load} · ${order.loadValue} kg`}
        />
        <Detail label="Priority" value={order.priority} />
        <Detail label="Assigned driver" value={order.driver} />
        <Detail label="Delivery date" value={order.date} />
      </DetailSection>
      {["Scheduled", "Unassigned", "Exception"].includes(order.status) && (
        <DetailSection title="Manage order">
          <Button disabled={cancelling} onClick={onEdit}>Edit order</Button>
          <Button disabled={cancelling} onClick={cancel}>{cancelling ? "Cancelling…" : "Cancel delivery"}</Button>
          {cancelError && <p role="alert">{cancelError}</p>}
        </DetailSection>
      )}
      <DetailSection title="Customer tracking">
        <Button onClick={share} disabled={creating}>{creating ? "Creating…" : "Get tracking link"}</Button>
        {link && <a href={link} target="_blank" rel="noreferrer">Open or copy customer tracking link</a>}
        {linkError && <p role="alert">{linkError}</p>}
      </DetailSection>
    </Drawer>
  )
}

function Detail({ label, value }: { label: string, value: string }) {
  return (
    <div className="detail">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
function DetailSection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="detail-section">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function OrderModal({
  date,
  order,
  onClose,
  onSave,
}: {
  date: string
  order?: Order
  onClose: () => void
  onSave: (draft: OrderDraft) => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saving) return
    const fields = new FormData(e.currentTarget)
    setSaving(true)
    setError("")
    try {
      await onSave({
        customer: String(fields.get("customer")),
        address: String(fields.get("address")),
        date: String(fields.get("date")),
        priority: fields.get("priority") as OrderDraft["priority"],
        windowStart: String(fields.get("windowStart")),
        windowEnd: String(fields.get("windowEnd")),
        parcelCount: Number(fields.get("parcelCount")),
        loadValue: Number(fields.get("loadValue")),
        serviceMinutes: Number(fields.get("serviceMinutes")),
      })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the order.")
      setSaving(false)
    }
  }
  return (
    <Modal
      onClose={() => { if (!saving) onClose() }}
      subtitle={order ? "Update the delivery requirements." : "Add a delivery and its planning requirements."}
      title={order ? "Edit order" : "New order"}
    >
      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          <label>
            <span>Customer name *</span>
            <input
              defaultValue={order?.customer}
              maxLength={120}
              name="customer"
              placeholder="e.g. Northfield Cafe"
              required
            />
          </label>
          <label>
            <span>Order ID</span>
            <input disabled value={order?.id ?? "Generated on save"} />
          </label>
          <label className="span-2">
            <span>Delivery address *</span>
            <input
              defaultValue={order?.address}
              maxLength={300}
              name="address"
              placeholder="Street address, city, postal code"
              required
            />
          </label>
          <label>
            <span>Delivery date</span>
            <input defaultValue={order?.date ?? date} name="date" required type="date" />
          </label>
          <label>
            <span>Priority</span>
            <select defaultValue={order?.priority} name="priority">
              <option>Standard</option>
              <option>High</option>
              <option>Low</option>
            </select>
          </label>
          <label>
            <span>Window starts</span>
            <input defaultValue={order?.windowStart ?? "13:00"} name="windowStart" required type="time" />
          </label>
          <label>
            <span>Window ends</span>
            <input defaultValue={order?.windowEnd ?? "14:00"} name="windowEnd" required type="time" />
          </label>
          <label>
            <span>Parcel count</span>
            <input defaultValue={order?.parcelCount ?? 1} min="1" name="parcelCount" required type="number" />
          </label>
          <label>
            <span>Total weight (kg)</span>
            <input defaultValue={order?.loadValue} min="0.01" name="loadValue" required step="0.01" type="number" />
          </label>
          <label>
            <span>Service time</span>
            <input defaultValue={order?.serviceMinutes ?? 10} max="1440" min="1" name="serviceMinutes" required type="number" />
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="modal-actions">
          <Button disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={saving} type="submit" variant="primary">
            {saving ? "Saving…" : order ? "Save changes" : "Create order"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function OrdersPage({
  date,
  orders,
  setOrders,
  globalSearch,
  loading,
  loadError,
  onRetry,
}: {
  date: string
  orders: Order[]
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>
  globalSearch: string
  loading: boolean
  loadError: string
  onRetry: () => void
}) {
  const [search, setSearch] = useState(globalSearch)
  const [status, setStatus] = useState("All statuses")
  const [priority, setPriority] = useState("All priorities")
  const [filterDate, setFilterDate] = useState("")
  const [selected, setSelected] = useState<Order | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [editing, setEditing] = useState<Order | null>(null)
  const [saved, setSaved] = useState("")
  const filtered = orders.filter(
    (o) =>
      `${o.id} ${o.customer} ${o.address}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (status === "All statuses" || o.status === status) &&
      (priority === "All priorities" || o.priority === priority) &&
      (!filterDate || o.date === filterDate),
  )
  const save = async (draft: OrderDraft) => {
    const order = await createOrder(draft)
    setOrders((current) => [order, ...current])
    setSearch("")
    setStatus("All statuses")
    setPriority("All priorities")
    setFilterDate("")
    setNewOpen(false)
    setSaved("Order added. Replan any saved routes for this date to include it.")
  }
  const update = async (order: Order, changes: OrderDraft | { cancel: true }) => {
    const updated = await changeOrder(order.id, changes)
    setOrders((current) => current.map((item) => item.id === order.id ? updated : item))
    setSelected(null)
    setEditing(null)
    const dates = updated.date === order.date ? order.date : `${order.date} and ${updated.date}`
    setSaved(`Order ${updated.status === "Cancelled" ? "cancelled" : "updated"}. Replan any saved routes for ${dates}.`)
  }
  return (
    <div className="page">
      <PageHeader
        title="Orders"
        subtitle="Manage incoming deliveries and their requirements."
        actions={
          <Button disabled={loading || Boolean(loadError)} onClick={() => setNewOpen(true)} variant="primary">
            <Icon name="plus" size={16} />
            New Order
          </Button>
        }
      />
      {loading && <p role="status">Loading orders…</p>}
      {loadError && (
        <div>
          <p role="alert">{loadError}</p>
          <Button onClick={onRetry}>Retry</Button>
        </div>
      )}
      {saved && (
        <div className="success-banner">
          <Icon name="check" />
          {saved}
        </div>
      )}
      <StatCards stats={[
        { icon: "📋", label: "All orders", value: orders.length, active: status === "All statuses", onClick: () => setStatus("All statuses") },
        { icon: "🗓️", label: "Scheduled", value: orders.filter((o) => o.status === "Scheduled").length, tint: "#eaf0f4",
          active: status === "Scheduled", onClick: () => setStatus("Scheduled") },
        { icon: "✅", label: "Delivered", value: orders.filter((o) => o.status === "Delivered").length, tint: "#e3efdf",
          active: status === "Delivered", onClick: () => setStatus("Delivered") },
        { icon: "⚠️", label: "Needs attention", value: orders.filter((o) => ["Exception", "Unassigned"].includes(o.status)).length, tint: "#f8e7e3",
          note: "Unassigned or exceptions", active: status === "Unassigned", onClick: () => setStatus("Unassigned") },
      ]} />
      <section className="panel table-panel">
        <div className="filter-bar">
          <label className="search-input">
            <Icon name="search" size={17} />
            <input
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search orders, customers, or addresses…"
              value={search}
            />
          </label>
          <select onChange={(e) => setStatus(e.target.value)} value={status}>
            <option>All statuses</option>
            <option>Delivered</option>
            <option>In transit</option>
            <option>Cancelled</option>
            <option>Scheduled</option>
            <option>Unassigned</option>
            <option>Exception</option>
          </select>
          <select
            onChange={(e) => setPriority(e.target.value)}
            value={priority}
          >
            <option>All priorities</option>
            <option>High</option>
            <option>Standard</option>
            <option>Low</option>
          </select>
          <input
            aria-label="Delivery date"
            type="date"
            onChange={(event) => setFilterDate(event.target.value)}
            value={filterDate}
          />
          <span className="result-count">{filtered.length} orders</span>
        </div>
        <DataTable
          headers={[
            "Order ID",
            "Customer",
            "Delivery address",
            "Delivery window",
            "Priority",
            "Load",
            "Assigned driver",
            "Status",
            "",
          ]}
          onRow={(i) => setSelected(filtered[i])}
          rows={filtered.map((o) => [
            <strong>{o.id}</strong>,
            o.customer,
            o.address,
            o.window,
            <span className={`priority priority-${o.priority.toLowerCase()}`}>
              {o.priority}
            </span>,
            `${o.loadValue} kg`,
            o.driver,
            <Status value={o.status} />,
            <Icon name="chevron" size={15} />,
          ])}
        />
      </section>
      {selected && (
        <OrderDrawer onClose={() => setSelected(null)} order={selected}
          onEdit={() => { setEditing(selected); setSelected(null) }}
          onCancel={() => update(selected, { cancel: true })} />
      )}
      {editing && (
        <OrderModal date={date} order={editing} onClose={() => setEditing(null)} onSave={(draft) => update(editing, draft)} />
      )}
      {newOpen && (
        <OrderModal date={date} onClose={() => setNewOpen(false)} onSave={save} />
      )}
    </div>
  )
}

function AddFleetModal({
  type,
  availableDrivers,
  onClose,
  onDriver,
  onVehicle,
}: {
  type: "Drivers" | "Vehicles"
  availableDrivers: Driver[]
  onClose: () => void
  onDriver: (driver: DriverDraft) => Promise<void>
  onVehicle: (vehicle: VehicleDraft) => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const isDriver = type === "Drivers"
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    const fields = new FormData(event.currentTarget)
    setSaving(true)
    setError("")
    try {
      if (isDriver) {
        await onDriver({
          name: String(fields.get("name")),
          phone: String(fields.get("phone")),
          shiftStart: String(fields.get("shiftStart")),
          shiftEnd: String(fields.get("shiftEnd")),
        })
      } else {
        await onVehicle({
          registration: String(fields.get("registration")),
          type: String(fields.get("type")),
          capacity: Number(fields.get("capacity")),
          driverId: String(fields.get("driverId")) || null,
        })
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the fleet record.")
      setSaving(false)
    }
  }
  return (
    <Modal
      onClose={() => { if (!saving) onClose() }}
      subtitle={isDriver ? "Create an available driver profile." : "Add a vehicle to the operating fleet."}
      title={isDriver ? "Add driver" : "Add vehicle"}
    >
      <form className="form" onSubmit={submit}>
        <div className="form-grid">
          {isDriver ? (
            <>
              <label className="span-2">
                <span>Full name</span>
                <input maxLength={120} name="name" placeholder="Driver name" required />
              </label>
              <label className="span-2">
                <span>Phone</span>
                <input maxLength={40} name="phone" placeholder="+91 98765 00000" type="tel" />
              </label>
              <label>
                <span>Shift starts</span>
                <input defaultValue="09:00" name="shiftStart" required type="time" />
              </label>
              <label>
                <span>Shift ends</span>
                <input defaultValue="17:00" name="shiftEnd" required type="time" />
              </label>
            </>
          ) : (
            <>
              <label className="span-2">
                <span>Registration identifier</span>
                <input maxLength={24} name="registration" placeholder="e.g. HR-26-AB-1234" required />
              </label>
              <label>
                <span>Vehicle type</span>
                <select name="type">
                  <option>Delivery van</option>
                  <option>Mini truck</option>
                  <option>Mini van</option>
                </select>
              </label>
              <label>
                <span>Maximum capacity (kg)</span>
                <input defaultValue="180" min="0.01" name="capacity" required step="0.01" type="number" />
              </label>
              <label className="span-2">
                <span>Assigned driver</span>
                <select name="driverId">
                  <option value="">Unassigned</option>
                  {availableDrivers.map((driver) => (
                    <option key={driver.id} value={driver.id}>{driver.name} ({driver.id})</option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="modal-actions">
          <Button disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={saving} type="submit" variant="primary">
            {saving ? "Saving…" : isDriver ? "Save driver" : "Save vehicle"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function FleetPage({
  date,
  drivers,
  setDrivers,
  vehicles,
  setVehicles,
  loading,
  loadError,
  onRetry,
}: {
  date: string
  drivers: Driver[]
  setDrivers: React.Dispatch<React.SetStateAction<Driver[]>>
  vehicles: Vehicle[]
  setVehicles: React.Dispatch<React.SetStateAction<Vehicle[]>>
  loading: boolean
  loadError: string
  onRetry: () => void
}) {
  const [tab, setTab] = useState<"Drivers" | "Vehicles">("Drivers")
  const [selected, setSelected] = useState<Driver | Vehicle | null>(null)
  const [adding, setAdding] = useState(false)
  // Route, progress and on-route status come from today's latest plan.
  const { data: plan } = useDatedReport(date, getLatestPlan)
  const routeOf = new Map(plan?.routes.map((route) => [route.driverId, route]) ?? [])
  const progress = (id: string) => {
    const route = routeOf.get(id)
    const total = route?.stops.length ?? 0
    const done = route?.stops.filter((stop) => stop.completedAt).length ?? 0
    return { route, total, done, onRoute: total > done }
  }
  const driverStatus = (d: Driver) => progress(d.id).onRoute ? "On route" : d.status
  const loadOf = (v: Vehicle) => plan?.routes.find((route) => route.vehicleId === v.id)?.loadKg ?? v.load
  return (
    <div className="page">
      <PageHeader
        title="Drivers & Vehicles"
        subtitle="Manage fleet availability, capacity, and route assignments."
        actions={
          <Button disabled={loading || Boolean(loadError)} onClick={() => setAdding(true)} variant="primary">
            <Icon name="plus" size={16} />
            Add {tab === "Drivers" ? "Driver" : "Vehicle"}
          </Button>
        }
      />
      {loading && <p role="status">Loading fleet…</p>}
      {loadError && (
        <div>
          <p role="alert">{loadError}</p>
          <Button onClick={onRetry}>Retry</Button>
        </div>
      )}
      <div className="tabs">
        <button
          className={tab === "Drivers" ? "active" : ""}
          onClick={() => setTab("Drivers")}
        >
          Drivers <span>{drivers.length}</span>
        </button>
        <button
          className={tab === "Vehicles" ? "active" : ""}
          onClick={() => setTab("Vehicles")}
        >
          Vehicles <span>{vehicles.length}</span>
        </button>
      </div>
      {tab === "Drivers" ? (
        <StatCards stats={[
          { icon: "🧑‍✈️", label: "Drivers", value: drivers.length },
          { icon: "🟢", label: "Available", value: drivers.filter((d) => driverStatus(d) === "Available").length, tint: "#e3efdf" },
          { icon: "🚚", label: "On route", value: drivers.filter((d) => driverStatus(d) === "On route").length, tint: "#eaf0f4" },
          { icon: "✅", label: "Delivered today", value: drivers.reduce((total, d) => total + progress(d.id).done, 0),
            suffix: ` / ${drivers.reduce((total, d) => total + progress(d.id).total, 0)}`, tint: "#f6efe0" },
        ]} />
      ) : (
        <StatCards stats={[
          { icon: "🚐", label: "Vehicles", value: vehicles.length },
          { icon: "🟢", label: "Available", value: vehicles.filter((v) => v.status === "Available").length, tint: "#e3efdf" },
          { icon: "🔧", label: "Maintenance", value: vehicles.filter((v) => v.status === "Maintenance").length, tint: "#f8e7e3" },
          { icon: "⚖️", label: "Total capacity", value: vehicles.reduce((total, v) => total + v.capacity, 0), suffix: " kg", tint: "#f6efe0",
            note: `Largest van ${Math.max(0, ...vehicles.map((v) => v.capacity))} kg` },
        ]} />
      )}
      <section className="panel table-panel">
        {tab === "Drivers" ? (
          <DataTable
            headers={[
              "Driver",
              "Availability",
              "Assigned route",
              "Delivery progress",
              "Shift hours",
              "Contact",
              "",
            ]}
            onRow={(i) => setSelected(drivers[i])}
            rows={drivers.map((d) => [
              <div className="person-cell">
                <span className="avatar">{d.initials}</span>
                <strong>{d.name}</strong>
              </div>,
              <Status value={driverStatus(d)} />,
              progress(d.id).route ? `${progress(d.id).route!.vehicleId} · ${progress(d.id).total} stops` : "Not assigned",
              <div className="inline-progress">
                <span>
                  {progress(d.id).done}/{progress(d.id).total}
                </span>
                <div>
                  <i
                    style={{
                      width: `${
                        progress(d.id).total ? (progress(d.id).done / progress(d.id).total) * 100 : 0
                      }%`,
                    }}
                  />
                </div>
              </div>,
              d.shift,
              <div className="contact-cell">
                <span>{d.phone}</span>
                <small>{d.email}</small>
              </div>,
              <Icon name="chevron" size={15} />,
            ])}
          />
        ) : (
          <DataTable
            headers={[
              "Vehicle",
              "Type",
              "Maximum capacity",
              "Assigned load",
              "Availability",
              "Assigned driver",
              "Operational status",
              "",
            ]}
            onRow={(i) => setSelected(vehicles[i])}
            rows={vehicles.map((v) => [
              <strong>{v.id}</strong>,
              v.type,
              `${v.capacity} kg`,
              <div className="rm-capacity">
                <span>{loadOf(v)} / {v.capacity} kg</span>
                <div>
                  <i className={loadOf(v) / v.capacity > 0.9 ? "full" : loadOf(v) / v.capacity > 0.6 ? "busy" : ""}
                    style={{ width: `${Math.min(100, (loadOf(v) / v.capacity) * 100)}%` }} />
                </div>
              </div>,
              <Status value={v.status} />,
              v.driver,
              v.operational,
              <Icon name="chevron" size={15} />,
            ])}
          />
        )}
      </section>
      {selected && (
        <Drawer
          onClose={() => setSelected(null)}
          subtitle={"name" in selected ? selected.id : selected.type}
          title={"name" in selected ? selected.name : selected.id}
        >
          <div className="profile-hero">
            <div className="avatar large">
              {"name" in selected ? selected.initials : <Icon name="truck" />}
            </div>
            <div>
              <Status value={selected.status} />
              <p>
                {"name" in selected ? selected.route : selected.operational}
              </p>
            </div>
          </div>
          {"name" in selected ? (
            <>
              <DetailSection title="Driver assignment">
                <Detail label="Assigned route" value={selected.route} />
                <Detail
                  label="Delivery progress"
                  value={`${selected.completed} of ${selected.assigned} completed`}
                />
                <Detail label="Shift" value={selected.shift} />
              </DetailSection>
              <DetailSection title="Contact">
                <Detail label="Phone" value={selected.phone} />
                <Detail label="Email" value={selected.email} />
              </DetailSection>
            </>
          ) : (
            <>
              <DetailSection title="Vehicle capacity">
                <Detail label="Type" value={selected.type} />
                <Detail
                  label="Maximum load"
                  value={`${selected.capacity} kg`}
                />
                <Detail label="Assigned load" value={`${selected.load} kg`} />
              </DetailSection>
              <DetailSection title="Assignment">
                <Detail label="Driver" value={selected.driver} />
                <Detail
                  label="Operational status"
                  value={selected.operational}
                />
              </DetailSection>
            </>
          )}
        </Drawer>
      )}
      {adding && (
        <AddFleetModal
          availableDrivers={drivers.filter((driver) => !vehicles.some((vehicle) => vehicle.driverId === driver.id))}
          onClose={() => setAdding(false)}
          onDriver={async (draft) => {
            const driver = await createDriver(draft)
            setDrivers((current) => [...current, driver])
            setAdding(false)
          }}
          onVehicle={async (draft) => {
            const vehicle = await createVehicle(draft)
            setVehicles((current) => [...current, vehicle])
            setAdding(false)
          }}
          type={tab}
        />
      )}
    </div>
  )
}

function TrackingPage({ date, setDate, goToPlanner, onDelivered }: {
  date: string
  setDate: (date: string) => void
  goToPlanner: () => void
  onDelivered: (orderId: string, driver: string) => void
}) {
  const [plan, setPlan] = useState<RoutePlan | null>(null)
  const [vehicle, setVehicle] = useState("")
  const [loading, setLoading] = useState(Boolean(date))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [request, setRequest] = useState(0)
  const [locations, setLocations] = useState<DriverLocation[]>([])
  const route = plan?.routes.find((item) => item.vehicleId === vehicle) ?? plan?.routes[0]
  const next = route?.stops.find((stop) => !stop.completedAt)
  const driverLocation = locations.find((item) => item.driverId === route?.driverId)
  const [hovered, setHovered] = useState<string | null>(null)

  useEffect(() => {
    if (!date) return
    const controller = new AbortController()
    listDriverLocations(controller.signal).then((result) => { if (!controller.signal.aborted) setLocations(result) }).catch(() => {})
    getLatestPlan(date, controller.signal)
      .then((saved) => { if (!controller.signal.aborted) setPlan(saved) })
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not load the plan. Check that the RouteMind API is running.")
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [date, request])

  const changeDate = (nextDate: string) => {
    if (nextDate === date) return
    setPlan(null)
    setVehicle("")
    setError("")
    setLoading(Boolean(nextDate))
    setDate(nextDate)
  }

  const reload = () => {
    setLoading(true)
    setError("")
    setRequest((count) => count + 1)
  }

  const update = async (event: DeliveryUpdate) => {
    if (!plan || !route || saving || loading) return
    setSaving(true)
    setError("")
    try {
      const revised = await recordDeliveryEvent(date, plan.id, route.vehicleId, event)
      setPlan(revised)
      if (event.type === "delivered") onDelivered(event.orderId, route.driverName)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the delivery update.")
    } finally {
      setSaving(false)
    }
  }

  let suggestedCompletion = ""
  if (next) {
    const [hours, minutes] = next.eta.split(":").map(Number)
    const finish = Math.min(1439, hours * 60 + minutes + (next.serviceMinutes ?? 0))
    suggestedCompletion = `${String(Math.floor(finish / 60)).padStart(2, "0")}:${String(finish % 60).padStart(2, "0")}`
  }

  return (
    <div className="page tracking-page">
      <PageHeader
        title="Live Tracking"
        subtitle="Record delivery updates and recalculate pending stops with the travel estimates from the saved plan."
        actions={
          <label className="date-control">
            <Icon name="calendar" size={16} />
            <input aria-label="Tracking date" disabled={saving} onChange={(event) => changeDate(event.target.value)} type="date" value={date} />
          </label>
        }
      />
      {loading && <p role="status">Loading the latest plan…</p>}
      {saving && <p role="status">Saving the delivery update…</p>}
      {error && <div><p role="alert">{error}</p><Button disabled={loading || saving} onClick={reload}>Reload plan</Button></div>}
      {!loading && !error && !plan && (
        <div>
          <p>{date ? "Create a route plan for this date to start recording deliveries." : "Choose a tracking date."}</p>
          <Button onClick={goToPlanner}>Open Route Planner</Button>
        </div>
      )}
      {plan && (
        <>
          <div className="planner-note">
            <strong>Saved plan #{plan.id}{plan.previousPlanId ? ` · Revised from #${plan.previousPlanId}` : ""}</strong>
            {plan.event && (
              <span>{plan.event.type === "delay"
                ? `${plan.event.delayMinutes}-minute delay recorded for ${plan.event.vehicleId}`
                : `${plan.event.orderId} delivered at ${plan.event.at}`}</span>
            )}
          </div>
          {plan.travelMode === "road" && <RoadAttribution />}
          {route && (
            <div className="rm-grid rm-grid-even">
              <RouteMap focus={route.vehicleId} hovered={hovered} plan={plan} setFocus={(id) => id && setVehicle(id)} setHovered={setHovered} title="Where each van is going" />
              <DeliveryTimeline focus={route.vehicleId} hovered={hovered} plan={plan} setHovered={setHovered} />
            </div>
          )}
          {route ? (
            <section className="panel stop-panel">
              <div className="panel-head">
                <div>
                  <h2>Delivery stops</h2>
                  <p>{route.driverName} · {route.returnAt ? `Estimated depot return ${route.returnAt}` : "Depot return falls outside the shift"}
                    {" · "}{driverLocation ? `Driver location ${driverLocation.coordinates.join(", ")} at ${new Date(driverLocation.recordedAt).toLocaleTimeString()}` : "Driver location not shared"}</p>
                </div>
                <label>
                  Vehicle{" "}
                  <select className="select" disabled={saving || loading} value={route.vehicleId} onChange={(event) => setVehicle(event.target.value)}>
                    {plan.routes.map((item) => (
                      <option key={item.vehicleId} value={item.vehicleId}>{item.vehicleId} · {item.driverName}</option>
                    ))}
                  </select>
                </label>
              </div>
              <DataTable
                headers={["Stop", "Order", "Address", "ETA", "Delivery window", "Delivered at"]}
                rows={route.stops.map((stop, index) => [
                  index + 1, stop.orderId, stop.address, stop.eta, stop.window, stop.completedAt ?? "Pending",
                ])}
              />
              {next ? (
                <div className="tracking-actions" key={`${plan.id}-${route.vehicleId}`}>
                  <form className="form" onSubmit={(event) => {
                    event.preventDefault()
                    const fields = new FormData(event.currentTarget)
                    void update({ type: "delivered", orderId: next.orderId, at: String(fields.get("at")) })
                  }}>
                    <label>
                      <span>Completion time for {next.orderId}</span>
                      <input defaultValue={suggestedCompletion} name="at" required type="time" />
                    </label>
                    <Button disabled={saving || loading} type="submit" variant="primary">Mark next stop delivered</Button>
                  </form>
                  <form className="form" onSubmit={(event) => {
                    event.preventDefault()
                    const fields = new FormData(event.currentTarget)
                    void update({ type: "delay", minutes: Number(fields.get("minutes")) })
                  }}>
                    <label>
                      <span>Delay at the {route.stops.some((stop) => stop.completedAt) ? "last delivered stop" : "depot"} (minutes)</span>
                      <input defaultValue="15" max="720" min="1" name="minutes" required type="number" />
                    </label>
                    <Button disabled={saving || loading} type="submit">Report delay</Button>
                  </form>
                </div>
              ) : <p className="tracking-actions">No pending stops for this vehicle.</p>}
            </section>
          ) : <p>No vehicles have assigned stops on this plan.</p>}
          {plan.unassigned.length > 0 && (
            <section className="panel">
              <div className="panel-head"><div><h2>Unassigned orders ({plan.unassigned.length})</h2></div></div>
              <DataTable headers={["Order", "Address", "Reason"]} rows={plan.unassigned.map((order) => [order.orderId, order.address, order.reason])} />
            </section>
          )}
        </>
      )}
    </div>
  )
}

function suggestedFinish(stop: { eta: string, serviceMinutes?: number }) {
  const [hours, mins] = stop.eta.split(":").map(Number)
  const finish = Math.min(1439, hours * 60 + mins + (stop.serviceMinutes ?? 0))
  return `${String(Math.floor(finish / 60)).padStart(2, "0")}:${String(finish % 60).padStart(2, "0")}`
}

// The driver's own screen: assigned route, route updates, delivery status and current location (DFD Level 0 Driver).
function DriverView({ driver, date, setDate }: { driver: Driver, date: string, setDate: (date: string) => void }) {
  const [plan, setPlan] = useState<RoutePlan | null>(null)
  const [notices, setNotices] = useState<Notification[]>([])
  const [location, setLocation] = useState<DriverLocation | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [request, setRequest] = useState(0)
  const route = plan?.routes.find((item) => item.driverId === driver.id)
  const next = route?.stops.find((stop) => !stop.completedAt)
  const [hovered, setHovered] = useState<string | null>(null)
  const doneCount = route?.stops.filter((stop) => stop.completedAt).length ?? 0

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    Promise.all([
      date ? getLatestPlan(date, controller.signal) : Promise.resolve(null),
      listDriverNotifications(driver.id, controller.signal),
      listDriverLocations(controller.signal),
    ]).then(([saved, driverNotices, locations]) => {
      if (controller.signal.aborted) return
      setPlan(saved)
      setNotices(driverNotices)
      setLocation(locations.find((item) => item.driverId === driver.id) ?? null)
    }).catch(() => {
      if (!controller.signal.aborted) setError("Could not load your route. Check that the RouteMind API is running.")
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [driver.id, date, request])

  const run = async (action: () => Promise<unknown>, done: string) => {
    setSaving(true)
    setError("")
    setMessage("")
    try {
      await action()
      setMessage(done)
      setRequest((count) => count + 1)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the update.")
    } finally {
      setSaving(false)
    }
  }

  const useDeviceLocation = () => {
    if (!navigator.geolocation) return setError("This device cannot share its location. Enter it manually.")
    navigator.geolocation.getCurrentPosition(
      (position) => void run(() => shareDriverLocation(driver.id, `${position.coords.longitude},${position.coords.latitude}`), "Location shared."),
      () => setError("Location permission was not granted. Enter it manually."),
    )
  }

  return (
    <>
      <div className="planner-note">
        <span><Icon name="user" size={15} /> {driver.name} · shift {driver.shiftStart}–{driver.shiftEnd}</span>
        <label className="date-control">
          <Icon name="calendar" size={16} />
          <input aria-label="Route date" onChange={(event) => setDate(event.target.value)} type="date" value={date} />
        </label>
      </div>
      {loading && <p role="status">Loading your route…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {!loading && !route && <p>No route is assigned to you for {date || "this date"}.</p>}
      {route && plan && (
        <div className="rm-grid rm-grid-even">
          <section className="rm-next">
            <div className="rm-next-top">
              <span>{next ? "Next stop" : "Route complete"}</span>
              <b>{doneCount} / {route.stops.length} delivered</b>
            </div>
            <div className="rm-next-progress"><i style={{ width: `${route.stops.length ? doneCount / route.stops.length * 100 : 0}%` }} /></div>
            {next ? (
              <>
                <h2>{placeName(next.address)}</h2>
                <p>{next.address} · {next.orderId}</p>
                <div className="rm-next-facts">
                  <div><small>Arrive by</small><strong>{next.eta}</strong></div>
                  <div><small>Customer window</small><strong>{next.window}</strong></div>
                  <div><small>Load</small><strong>{next.loadKg} kg</strong></div>
                </div>
              </>
            ) : (
              <>
                <h2>All stops delivered 🎉</h2>
                <p>{route.returnAt ? `Head back to the depot by ${route.returnAt}.` : "Head back to the depot."}</p>
              </>
            )}
            <div className="rm-next-foot">{route.vehicleId} · {route.loadKg}/{route.capacityKg} kg · {route.distanceKm} km today</div>
          </section>
          <RouteMap focus={route.vehicleId} hovered={hovered} plan={plan} setFocus={() => {}} setHovered={setHovered} title="Your route" filter={false} />
        </div>
      )}
      {route && plan && (
        <section className="panel stop-panel">
          <div className="panel-head">
            <div>
              <h2>Assigned route · {route.vehicleId}</h2>
              <p>Plan #{plan.id} · {route.stops.length} stops · {route.distanceKm} km · {route.returnAt ? `back at depot ${route.returnAt}` : "depot return outside shift"}</p>
            </div>
          </div>
          <DataTable
            headers={["Stop", "Order", "Address", "ETA", "Window", "Status"]}
            rows={route.stops.map((stop, index) => [
              index + 1, stop.orderId, stop.address, stop.eta, stop.window, stop.completedAt ? `Delivered ${stop.completedAt}` : stop === next ? "Next" : "Pending",
            ])}
          />
          {next && (
            <div className="tracking-actions" key={`${plan.id}-${next.orderId}`}>
              <form className="form" onSubmit={(event) => {
                event.preventDefault()
                const at = String(new FormData(event.currentTarget).get("at"))
                void run(() => recordDeliveryEvent(date, plan.id, route.vehicleId, { type: "delivered", orderId: next.orderId, at }), `${next.orderId} marked delivered.`)
              }}>
                <label>
                  <span>Delivered {next.orderId} at</span>
                  <input defaultValue={suggestedFinish(next)} name="at" required type="time" />
                </label>
                <Button disabled={saving} type="submit" variant="primary">Mark delivered</Button>
              </form>
              <form className="form" onSubmit={(event) => {
                event.preventDefault()
                const minutes = Number(new FormData(event.currentTarget).get("minutes"))
                void run(() => recordDeliveryEvent(date, plan.id, route.vehicleId, { type: "delay", minutes }), "Delay reported. Your remaining stops were replanned.")
              }}>
                <label>
                  <span>Running late (minutes)</span>
                  <input defaultValue="15" max="720" min="1" name="minutes" required type="number" />
                </label>
                <Button disabled={saving} type="submit">Report delay</Button>
              </form>
            </div>
          )}
        </section>
      )}
      <section className="panel stop-panel">
        <div className="panel-head">
          <div>
            <h2>Current location</h2>
            <p>{location ? `Last shared ${new Date(location.recordedAt).toLocaleTimeString()} · ${location.coordinates.join(", ")}` : "Not shared yet"}</p>
          </div>
        </div>
        <div className="tracking-actions">
          <form className="form" onSubmit={(event) => {
            event.preventDefault()
            const coordinates = String(new FormData(event.currentTarget).get("coordinates"))
            void run(() => shareDriverLocation(driver.id, coordinates), "Location shared.")
          }}>
            <label>
              <span>Longitude, latitude</span>
              <input name="coordinates" placeholder="77.2090, 28.6139" required />
            </label>
            <Button disabled={saving} type="submit">Share location</Button>
          </form>
          <div className="form">
            <span className="settings-note">Or use this device's GPS.</span>
            <Button disabled={saving} onClick={useDeviceLocation}>Use my location</Button>
          </div>
        </div>
      </section>
      <section className="panel stop-panel">
        <div className="panel-head"><div><h2>Route updates</h2><p>Assigned routes and changes after replanning</p></div></div>
        {notices.length ? (
          <DataTable headers={["Time", "Update", "Details"]} rows={notices.map((notice) => [
            new Date(notice.createdAt).toLocaleString(), notice.title, notice.message,
          ])} />
        ) : <p className="report-empty">No updates yet.</p>}
      </section>
    </>
  )
}

function DriverPage({ drivers, date, setDate }: { drivers: Driver[], date: string, setDate: (date: string) => void }) {
  const [driverId, setDriverId] = useState("")
  const driver = drivers.find((item) => item.id === driverId) ?? drivers[0]
  return (
    <div className="page tracking-page">
      <PageHeader
        title="Driver View"
        subtitle="What a driver sees: the assigned route, route updates, delivery status and current location."
        actions={drivers.length > 0 && (
          <select aria-label="Driver" className="select" onChange={(event) => setDriverId(event.target.value)} value={driver?.id}>
            {drivers.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.id})</option>)}
          </select>
        )}
      />
      {driver ? <DriverView date={date} driver={driver} key={driver.id} setDate={setDate} /> : <p>Add a driver in Drivers & Vehicles first.</p>}
    </div>
  )
}

type ReportDate = { date: string, setDate: (date: string) => void }

function ReportDatePicker({ date, setDate }: ReportDate) {
  return (
    <label className="date-control">
      <Icon name="calendar" size={16} />
      <input aria-label="Planning date" onChange={(event) => setDate(event.target.value)} type="date" value={date} />
    </label>
  )
}

function useDatedReport<T>(date: string, load: (date: string, signal: AbortSignal) => Promise<T>) {
  const [request, setRequest] = useState(0)
  const [result, setResult] = useState<{ date: string, data?: T, error?: string } | null>(null)

  useEffect(() => {
    if (!date) return
    const controller = new AbortController()
    load(date, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setResult({ date, data }) })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ date, error: "Could not load the report. Check that the RouteMind API is running." })
      })
    return () => controller.abort()
  }, [date, load, request])

  const current = result?.date === date ? result : null
  return {
    data: current?.data,
    error: current?.error,
    loading: Boolean(date && !current),
    retry: () => {
      setResult(null)
      setRequest((count) => count + 1)
    },
  }
}

function AnalyticsPage({ date, setDate }: ReportDate) {
  const { data, loading, error, retry } = useDatedReport(date, getAnalytics)
  const { data: runs } = useDatedReport(date, listPlans)
  const latest = runs?.[0]
  const aiPlan = runs?.find((run) => run.optimization?.stats && run.optimization.baseline && run.optimization.selected)
  const aiRun = aiPlan?.optimization
  const aiPlanId = aiPlan?.id
  const saved = aiRun ? Number((aiRun.baseline!.distanceKm - aiRun.selected!.distanceKm).toFixed(2)) : 0
  return (
    <div className="page">
      <PageHeader
        title="Analytics"
        subtitle="Delivery outcomes, AI impact and van usage for the latest saved plan."
        actions={<ReportDatePicker date={date} setDate={setDate} />}
      />
      {loading && <p role="status">Loading analytics…</p>}
      {error && <div><p role="alert">{error}</p><Button onClick={retry}>Retry</Button></div>}
      {!date && <p>Choose a planning date.</p>}
      {data === null && <p>No saved plan for this date. Generate a plan to see its delivery outcomes.</p>}
      {data && (
        <>
          {data.travelMode === "road" && <RoadAttribution />}
          <StatCards stats={[
            { icon: "✅", label: "Delivered", value: data.completed, suffix: ` / ${data.orderCount}`, tint: "#e3efdf", note: `Plan #${data.planId}` },
            { icon: "🕒", label: "Pending", value: data.pending, tint: "#eaf0f4", note: "Still on a van" },
            { icon: "⚠️", label: "Not placed", value: data.unassigned, tint: "#f8e7e3", note: "Awaiting review" },
            { icon: "⏱️", label: "Reported delays", value: data.delayCount, tint: "#f6efe0", note: `${data.delayMinutes} minutes in total` },
            { icon: "₹", label: "Estimated cost", value: data.metrics ? Math.round(data.metrics.estimatedCost) : 0,
              prefix: data.metrics?.currency === "INR" ? "₹" : "", note: data.metrics ? `${data.metrics.durationMinutes} min planned` : "Set cost rules in Settings" },
          ]} />
          <div className="rm-grid rm-grid-even">
            <section className="panel">
              <div className="panel-head"><div><h2>Delivery outcomes</h2><p>Every order in the latest plan</p></div></div>
              <Donut caption="delivered" center={data.orderCount ? `${Math.round(data.completed / data.orderCount * 100)}%` : "—"} segments={[
                { label: "Delivered", value: data.completed, color: "#52674e" },
                { label: "Pending", value: data.pending, color: "#c8a96b" },
                { label: "Not placed", value: data.unassigned, color: "#b5483c" },
              ]} />
            </section>
            <section className="panel rm-impact">
              <div className="panel-head"><div><h2>AI impact</h2><p>GNN-guided starting plan vs the plan MIDEA selected{aiPlanId ? ` · plan #${aiPlanId}` : ""}</p></div></div>
              {aiRun ? (
                <div className="rm-impact-body">
                  <div className="rm-impact-big">
                    <strong>{saved > 0 ? `−${saved} km` : "Already optimal"}</strong>
                    <span>{saved > 0 ? `${Math.round(saved / aiRun.baseline!.distanceKm * 100)}% less driving with the same deliveries` : "The GNN's starting plan could not be improved"}</span>
                  </div>
                  <BarList unit=" km" items={[
                    { label: "GNN-guided start", value: aiRun.baseline!.distanceKm, color: "#c8a96b", detail: `${aiRun.baseline!.assigned} orders` },
                    { label: "After MIDEA", value: aiRun.selected!.distanceKm, color: "#52674e", detail: `${aiRun.selected!.assigned} orders` },
                  ]} />
                  <p className="rm-impact-meta">{aiRun.graph?.nodes} graph nodes · {aiRun.stats!.generations} generations · {aiRun.stats!.evaluations} candidate plans · {aiRun.stats!.runtimeMs} ms</p>
                </div>
              ) : <p className="report-empty">Run the AI planner to see its impact.</p>}
            </section>
          </div>
          {data.routes.length > 0 && (
            <div className="rm-grid rm-grid-even">
              <section className="panel">
                <div className="panel-head"><div><h2>Distance by van</h2><p>{data.distanceKm} km planned in total</p></div></div>
                <BarList unit=" km" items={data.routes.map((route, index) => ({
                  label: `${route.driverName} · ${route.vehicleId}`, value: route.distanceKm,
                  detail: `${route.durationMinutes} min`, color: routeColors[index % routeColors.length],
                }))} />
              </section>
              <section className="panel">
                <div className="panel-head"><div><h2>Van load</h2><p>How full each van is</p></div></div>
                <BarList unit="%" max={100} items={(latest?.routes ?? []).map((route, index) => ({
                  label: `${route.driverName} · ${route.vehicleId}`, value: Math.round(route.loadKg / route.capacityKg * 100),
                  detail: `${route.loadKg} / ${route.capacityKg} kg`, color: routeColors[index % routeColors.length],
                }))} />
              </section>
            </div>
          )}
          <section className="panel">
            <div className="panel-head"><div><h2>Vehicle breakdown</h2><p>Completed and pending stops per van</p></div></div>
            {data.routes.length ? (
              <DataTable
                headers={["Vehicle", "Driver", "Completed", "Pending", "Est. distance", "Est. duration"]}
                rows={data.routes.map((route) => [
                  route.vehicleId, route.driverName, route.completed, route.pending,
                  `${route.distanceKm} km`, `${route.durationMinutes} min`,
                ])}
              />
            ) : <p className="report-empty">No vehicles have assigned stops.</p>}
          </section>
        </>
      )}
    </div>
  )
}

const audienceLabel = { driver: "Driver", customer: "Customer", business: "Business" }

function NotificationBell() {
  const [data, setData] = useState<{ unread: number, items: Notification[] } | null>(null)
  const [open, setOpen] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    listNotifications(controller.signal).then((result) => { if (!controller.signal.aborted) setData(result) }).catch(() => {})
    const timer = window.setTimeout(() => setTick((value) => value + 1), 15000)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [tick])
  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | Event) => {
      if (event.type === "hashchange" || !(event.target as Element).closest?.(".notify")) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    window.addEventListener("hashchange", close)
    return () => {
      document.removeEventListener("mousedown", close)
      window.removeEventListener("hashchange", close)
    }
  }, [open])
  return (
    <div className="notify">
      <button aria-label={`Notifications${data?.unread ? `, ${data.unread} unread` : ""}`} className="notify-button" onClick={() => setOpen(!open)}>
        <Icon name="bell" size={18} />
        {Boolean(data?.unread) && <b>{data!.unread}</b>}
      </button>
      {open && (
        <div className="notify-panel" role="dialog" aria-label="Notifications">
          <div className="notify-head">
            <strong>Notifications</strong>
            <button disabled={!data?.unread} onClick={async () => {
              await markNotificationsRead().catch(() => {})
              setTick((value) => value + 1)
            }}>Mark all read</button>
          </div>
          {!data?.items.length && <p>No notifications yet. Drivers and customers are notified when routes are assigned or revised.</p>}
          <ul>
            {data?.items.map((item) => (
              <li className={item.readAt ? "" : "unread"} key={item.id}>
                <span>{audienceLabel[item.audience]}{item.driverId ? ` · ${item.driverId}` : ""}{item.orderId ? ` · ${item.orderId}` : ""}</span>
                <strong>{item.title}</strong>
                <p>{item.message}</p>
                <small>{new Date(item.createdAt).toLocaleString()} · plan #{item.planId}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function formatCost(metrics: { estimatedCost: number, currency: string }) {
  return `${metrics.currency} ${metrics.estimatedCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
}

function SettingsPage() {
  const [business, setBusiness] = useState<Business | null>(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [rates, setRates] = useState({ km: 0, hour: 0, currency: "INR" })
  useEffect(() => {
    const controller = new AbortController()
    getBusiness(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setBusiness(result)
        setRates({ km: result.costPerKm, hour: result.costPerHour, currency: result.currency })
      })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load business settings. Check that the RouteMind API is running.") })
    return () => controller.abort()
  }, [])
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setSaving(true)
    setSaved(false)
    setError("")
    try {
      setBusiness(await saveBusiness({
        name: String(fields.get("name")),
        contactName: String(fields.get("contactName")),
        phone: String(fields.get("phone")),
        email: String(fields.get("email")),
        depotAddress: String(fields.get("depotAddress")),
        currency: String(fields.get("currency")).trim().toUpperCase(),
        costPerKm: Number(fields.get("costPerKm")),
        costPerHour: Number(fields.get("costPerHour")),
      }))
      setSaved(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save business settings.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="page">
      <PageHeader title="Settings" subtitle="Business profile and the cost rules used to price route plans." />
      {!business && !error && <p role="status">Loading settings…</p>}
      {error && <p role="alert">{error}</p>}
      {business && (
        <div className="rm-settings">
        <section className="panel settings-panel">
          <form className="form" onChange={(event) => {
            const fields = new FormData(event.currentTarget)
            setRates({
              km: Number(fields.get("costPerKm")) || 0,
              hour: Number(fields.get("costPerHour")) || 0,
              currency: String(fields.get("currency") || "INR").toUpperCase(),
            })
          }} onSubmit={submit}>
            <div className="form-grid">
              <label className="span-2">
                <span>Business name *</span>
                <input defaultValue={business.name} maxLength={120} name="name" placeholder="e.g. Khurana Foods" required />
              </label>
              <label>
                <span>Contact name</span>
                <input defaultValue={business.contactName} maxLength={120} name="contactName" />
              </label>
              <label>
                <span>Phone</span>
                <input defaultValue={business.phone} maxLength={40} name="phone" />
              </label>
              <label className="span-2">
                <span>Email</span>
                <input defaultValue={business.email} maxLength={160} name="email" type="email" />
              </label>
              <label className="span-2">
                <span>Depot address</span>
                <input defaultValue={business.depotAddress} maxLength={300} name="depotAddress" placeholder="Street address, city, postal code" />
              </label>
              <label>
                <span>Currency</span>
                <input defaultValue={business.currency} maxLength={3} name="currency" pattern="[A-Za-z]{3}" required />
              </label>
              <span />
              <label>
                <span>Cost per km</span>
                <input defaultValue={business.costPerKm} min="0" name="costPerKm" required step="0.01" type="number" />
              </label>
              <label>
                <span>Cost per driver hour</span>
                <input defaultValue={business.costPerHour} min="0" name="costPerHour" required step="0.01" type="number" />
              </label>
            </div>
            <p className="settings-note">New plans use these rates to estimate cost: distance × cost per km + planned driving and service time × cost per hour.</p>
            {saved && <p role="status">Settings saved.</p>}
            <div className="modal-actions">
              <Button disabled={saving} type="submit" variant="primary">{saving ? "Saving…" : "Save settings"}</Button>
            </div>
          </form>
        </section>
        <section className="panel rm-cost-preview">
          <div className="panel-head"><div><h2>Cost preview</h2><p>Updates as you type</p></div></div>
          {[["Short route", 20, 120], ["Typical day", 50, 240], ["Long day", 90, 420]].map(([label, km, minutes]) => {
            const cost = Number(km) * rates.km + Number(minutes) / 60 * rates.hour
            return (
              <div className="rm-cost-row" key={String(label)}>
                <div><b>{label}</b><small>{km} km · {Number(minutes) / 60} h driving and stops</small></div>
                <strong>{rates.currency === "INR" ? "₹" : `${rates.currency} `}{Math.round(cost).toLocaleString("en-IN")}</strong>
              </div>
            )
          })}
          <p className="settings-note">Formula: distance × cost per km + planned hours × cost per driver hour. Used for every new plan's estimated cost.</p>
        </section>
        </div>
      )}
    </div>
  )
}

function describeRun(run: RoutePlan) {
  if (run.event?.type === "delay") return `${run.event.delayMinutes}-minute delay · ${run.event.vehicleId}`
  if (run.event?.type === "delivered") return `${run.event.orderId} delivered at ${run.event.at}`
  return run.replanned ? "Remaining stops replanned" : "Optimization run"
}

function HistoryPage({ date, setDate }: ReportDate) {
  const { data: runs, loading, error, retry } = useDatedReport(date, listPlans)
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("all")
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const selected = runs?.find((run) => run.id === selectedId)
  const previous = runs?.find((run) => run.id === selected?.previousPlanId)
  const changes = selected && previous ? comparePlans(previous, selected) : []
  const visible = runs?.filter((run) =>
    String(run.id).includes(search.trim().replace(/^#/, "")) &&
    (filter === "all" || (run.event?.type ?? (run.replanned ? "replan" : "optimization")) === filter),
  ) ?? []

  return (
    <div className="page">
      <PageHeader
        title="Optimization History"
        subtitle="Review saved route plans and see what changed after a delivery update."
        actions={
          <ReportDatePicker date={date} setDate={(next) => {
            setSelectedId(null)
            setDate(next)
          }} />
        }
      />
      {loading && <p role="status">Loading plan history…</p>}
      {error && <div><p role="alert">{error}</p><Button onClick={retry}>Retry</Button></div>}
      {!date && <p>Choose a planning date.</p>}
      {runs && (
        <section className="panel table-panel">
          <div className="panel-head">
            <div><h2>Saved plans</h2><p>{runs.length} saved for {date}</p></div>
            <div className="report-filters">
              <label className="search-input compact">
                <Icon name="search" size={16} />
                <input aria-label="Run ID" onChange={(event) => setSearch(event.target.value)} placeholder="Run ID" value={search} />
              </label>
              <select aria-label="Run type" className="select" onChange={(event) => setFilter(event.target.value)} value={filter}>
                <option value="all">All run types</option>
                <option value="optimization">Optimization</option>
                <option value="replan">Remaining stops replanned</option>
                <option value="delivered">Delivery completed</option>
                <option value="delay">Delay reported</option>
              </select>
            </div>
          </div>
          {runs.length > 1 && (
            <div className="rm-trend">
              <div><b>Distance across runs</b><small>Oldest → newest · {runs.length} saved plans</small></div>
              <Sparkline values={[...runs].reverse().map((run) => Number(run.routes.reduce((sum, route) => sum + route.distanceKm, 0).toFixed(2)))} />
            </div>
          )}
          {visible.length ? (
            <ol className="rm-runs">
              {visible.map((run) => {
                const kind = run.event?.type ?? (run.replanned ? "replan" : "optimization")
                const icon = { optimization: "✨", replan: "↻", delivered: "✓", delay: "⏱" }[kind]
                const km = Number(run.routes.reduce((sum, route) => sum + route.distanceKm, 0).toFixed(2))
                return (
                  <li className={`rm-run ${kind}`} key={run.id}>
                    <span className="rm-run-icon">{icon}</span>
                    <button className="rm-run-card" onClick={() => setSelectedId(run.id)}>
                      <div className="rm-run-top">
                        <b>Plan #{run.id} · {describeRun(run)}</b>
                        <time>{new Date(run.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                      </div>
                      <div className="rm-run-stats">
                        <span className={`rm-pill ${run.method.startsWith("GNN + MIDEA") ? "ai" : ""}`}>{run.method}</span>
                        <span>{run.orderCount - run.unassigned.length}/{run.orderCount} placed</span>
                        <span>{km} km</span>
                        <span>{run.routes.length} van{run.routes.length === 1 ? "" : "s"}</span>
                        {run.metrics && <span>{formatCost(run.metrics)}</span>}
                        {run.optimization?.baseline && run.optimization.selected && run.optimization.baseline.distanceKm > run.optimization.selected.distanceKm && (
                          <span className="rm-pill good">MIDEA −{Number((run.optimization.baseline.distanceKm - run.optimization.selected.distanceKm).toFixed(1))} km</span>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ol>
          ) : <p className="report-empty">{runs.length ? "No runs match these filters." : "No plans saved for this date."}</p>}
        </section>
      )}
      {selected && (
        <Drawer onClose={() => setSelectedId(null)} subtitle={selected.date} title={`Plan #${selected.id}`}>
          <DetailSection title="Run summary">
            <Detail label="Trigger" value={describeRun(selected)} />
            <Detail label="Method" value={selected.method} />
            <Detail label="Travel data" value={selected.travelSource} />
            <Detail label="Assigned / total" value={`${selected.orderCount - selected.unassigned.length} / ${selected.orderCount}`} />
            <Detail label="Estimated distance" value={`${selected.routes.reduce((sum, route) => sum + route.distanceKm, 0)} km`} />
            {selected.metrics && <Detail label="Estimated cost" value={formatCost(selected.metrics)} />}
          </DetailSection>
          {selected.optimization && (
            <section className="report-details">
              <h3>AI pipeline run</h3>
              <DataTable headers={["Stage", "Result"]} rows={aiRows(selected.optimization)} />
            </section>
          )}
          {selected.travelMode === "road" && <RoadAttribution />}
          {selected.previousPlanId && (
            <section className="report-details">
              <h3>Changes from plan #{selected.previousPlanId}</h3>
              {changes.length ? (
                <DataTable headers={["Order", "Before", "After"]} rows={changes} />
              ) : <p>{previous ? "No changes to stop ETAs or delivery outcomes." : "The previous plan is unavailable."}</p>}
            </section>
          )}
          <section className="report-details">
            <h3>Stops in this plan</h3>
            {selected.routes.length ? (
              <DataTable
                headers={["Vehicle", "Stop", "Order", "ETA", "Delivered at"]}
                rows={selected.routes.flatMap((route) => route.stops.map((stop, index) => [
                  route.vehicleId, index + 1, stop.orderId, stop.eta, stop.completedAt ?? "—",
                ]))}
              />
            ) : <p>No assigned stops.</p>}
          </section>
          {selected.unassigned.length > 0 && (
            <section className="report-details">
              <h3>Unassigned orders</h3>
              <DataTable headers={["Order", "Reason"]} rows={selected.unassigned.map((order) => [order.orderId, order.reason])} />
            </section>
          )}
        </Drawer>
      )}
    </div>
  )
}

function pageFromHash(): Page {
  const hash = window.location.hash.replace("#/", "") as Page
  return pageTitles[hash] ? hash : "overview"
}

function CustomerTrackingPage({ token }: { token: string }) {
  const [status, setStatus] = useState<CustomerTrackingStatus | null>(null)
  const [error, setError] = useState("")
  const [request, setRequest] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    getCustomerTracking(token, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setStatus(result) })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Could not load delivery status.")
      })
    return () => controller.abort()
  }, [token, request])

  return (
    <main className="panel customer-status">
      <div className="rm-cust-brand"><Brand /><span>Delivery tracking</span></div>
      {!status && !error && <p role="status">Loading delivery status…</p>}
      {error && <p role="alert">{error}</p>}
      {status && (
        <section className={`rm-cust-hero ${status.status === "Delivered" ? "done" : status.status === "Cancelled" ? "cancelled" : ""}`}>
          <small>Order {status.orderId} · {status.date}</small>
          <h1>
            {status.status === "Delivered" ? `Delivered at ${status.completedAt ?? "—"}`
              : status.status === "Cancelled" ? "Order cancelled"
              : status.eta ? <>Arriving around <b>{status.eta}</b></> : "Waiting to be scheduled"}
          </h1>
          <p>Your delivery window is {status.window}</p>
        </section>
      )}
      {status && status.status !== "Cancelled" && (
        <ProgressTracker current={status.status === "Delivered" ? 3 : status.status === "Scheduled" ? 1 : 0} steps={[
          { label: "Order received", detail: "The business has your order" },
          { label: "Scheduled", detail: status.eta ? `On a route · ETA ${status.eta}` : "Waiting for route planning" },
          { label: "Out for delivery", detail: "The driver is on the way" },
          { label: "Delivered", detail: status.completedAt ? `At ${status.completedAt}` : "We'll update you here" },
        ]} />
      )}
      {status?.deliveryNote && (
        <DetailSection title="Your delivery instructions">
          <p>{status.deliveryNote}</p>
        </DetailSection>
      )}
      {status?.canUpdate && <CustomerPreferencesForm token={token} onSaved={setStatus} />}
      {status && status.updates.length > 0 && (
        <DetailSection title="Updates">
          <ol className="rm-updates">
            {status.updates.map((update) => (
              <li key={update.createdAt + update.message}>
                <time>{new Date(update.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
                <div><b>{update.title}</b><p>{update.message}</p></div>
              </li>
            ))}
          </ol>
        </DetailSection>
      )}
      <Button onClick={() => {
        setError("")
        setRequest((count) => count + 1)
      }}>Refresh status</Button>
    </main>
  )
}

function CustomerPreferencesForm({ token, onSaved }: { token: string, onSaved: (status: CustomerTrackingStatus) => void }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const value = (name: string) => String(fields.get(name) ?? "").trim()
    const update: CustomerUpdate = {}
    if (value("address")) update.address = value("address")
    if (value("windowStart") || value("windowEnd")) {
      update.windowStart = value("windowStart")
      update.windowEnd = value("windowEnd")
    }
    if (value("note")) update.note = value("note")
    setSaving(true)
    setError("")
    setDone(false)
    try {
      onSaved(await updateCustomerTracking(token, update))
      form.reset()
      setDone(true)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not send your changes.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <DetailSection title="Change delivery details">
      <form className="form" onSubmit={submit}>
        <label>
          <span>Address correction</span>
          <input maxLength={300} name="address" placeholder="Full street address, city, postal code" />
        </label>
        <div className="form-grid">
          <label>
            <span>Available from</span>
            <input name="windowStart" type="time" />
          </label>
          <label>
            <span>Available until</span>
            <input name="windowEnd" type="time" />
          </label>
        </div>
        <label>
          <span>Delivery instructions</span>
          <textarea maxLength={500} name="note" placeholder="e.g. Leave with reception" rows={3} />
        </label>
        {error && <p role="alert">{error}</p>}
        {done && <p role="status">Thanks. The business will replan your delivery.</p>}
        <Button disabled={saving} type="submit" variant="primary">{saving ? "Sending…" : "Send changes"}</Button>
      </form>
    </DetailSection>
  )
}

export default function App() {
  const [hash, setHash] = useState(() => location.hash)
  useEffect(() => {
    const update = () => setHash(location.hash)
    window.addEventListener("hashchange", update)
    return () => window.removeEventListener("hashchange", update)
  }, [])
  if (hash.startsWith("#/customer/")) {
    const token = hash.slice("#/customer/".length)
    return <CustomerTrackingPage key={token} token={token} />
  }
  return <DispatcherApp />
}

function DispatcherApp() {
  const [page, setPage] = useState<Page>(pageFromHash)
  const [date, setDate] = useState(() => new Date().toLocaleDateString("sv-SE"))
  const [globalSearch, setGlobalSearch] = useState("")
  const [orders, setOrders] = useState<Order[]>([])
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState("")
  const [ordersRequest, setOrdersRequest] = useState(0)
  const [drivers, setDrivers] = useState<Driver[]>([])
  const [vehicles, setVehicles] = useState<Vehicle[]>([])
  const [fleetLoading, setFleetLoading] = useState(true)
  const [fleetError, setFleetError] = useState("")
  const [fleetRequest, setFleetRequest] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    listOrders(controller.signal)
      .then((records) => { if (!controller.signal.aborted) setOrders(records) })
      .catch(() => {
        if (!controller.signal.aborted) setOrdersError("Could not load orders. Check that the RouteMind API is running.")
      })
      .finally(() => { if (!controller.signal.aborted) setOrdersLoading(false) })
    return () => controller.abort()
  }, [ordersRequest])
  useEffect(() => {
    const controller = new AbortController()
    listFleet(controller.signal)
      .then((fleet) => {
        if (controller.signal.aborted) return
        setDrivers(fleet.drivers)
        setVehicles(fleet.vehicles)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFleetError("Could not load the fleet. Check that the RouteMind API is running.")
      })
      .finally(() => { if (!controller.signal.aborted) setFleetLoading(false) })
    return () => controller.abort()
  }, [fleetRequest])
  useEffect(() => {
    const handler = () => setPage(pageFromHash())
    window.addEventListener("hashchange", handler)
    return () => window.removeEventListener("hashchange", handler)
  }, [])
  const goTo = (next: Page) => {
    // Plans change order statuses, so refresh orders whenever a page that shows them opens.
    if (["overview", "orders", "planner"].includes(next)) setOrdersRequest((request) => request + 1)
    window.location.hash = `/${next}`
    setPage(next)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const searchSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (globalSearch.trim()) goTo("orders")
  }
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        {navGroups.map((group) => (
          <div className="nav-group" key={group.label}>
            <span className="nav-label">{group.label}</span>
            {group.items.map((item) => (
              <button
                className={`nav-item ${page === item.page ? "active" : ""}`}
                key={item.page}
                onClick={() => goTo(item.page)}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
                {item.page === "orders" && <b>{orders.length}</b>}
              </button>
            ))}
          </div>
        ))}
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="crumb">
            <span>RouteMind</span>
            <Icon name="chevron" size={13} />
            <strong>{pageTitles[page]}</strong>
          </div>
          <div className="top-actions">
            <form className="global-search" onSubmit={searchSubmit}>
              <Icon name="search" size={17} />
              <input
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search orders…"
                value={globalSearch}
              />
            </form>
            <NotificationBell />
          </div>
        </header>
        <div className="main-content">
          {page === "overview" && (
            <OverviewPage date={date} goTo={goTo} orders={orders} ordersLoading={ordersLoading} ordersError={ordersError} setDate={setDate} />
          )}
          {page === "planner" && <PlannerPage date={date} setDate={setDate} />}
          {page === "orders" && (
            <OrdersPage
              date={date}
              globalSearch={globalSearch}
              loadError={ordersError}
              loading={ordersLoading}
              onRetry={() => {
                setOrdersError("")
                setOrdersLoading(true)
                setOrdersRequest((request) => request + 1)
              }}
              orders={orders}
              setOrders={setOrders}
            />
          )}
          {page === "fleet" && (
            <FleetPage
              date={date}
              drivers={drivers}
              loadError={fleetError}
              loading={fleetLoading}
              onRetry={() => {
                setFleetError("")
                setFleetLoading(true)
                setFleetRequest((request) => request + 1)
              }}
              setDrivers={setDrivers}
              setVehicles={setVehicles}
              vehicles={vehicles}
            />
          )}
          {page === "tracking" && <TrackingPage
              date={date}
              setDate={setDate}
              goToPlanner={() => goTo("planner")}
              onDelivered={(orderId, driver) => {
                setOrders((records) => records.map((order) =>
                  order.id === orderId ? { ...order, status: "Delivered", driver } : order,
                ))
              }}
            />}
          {page === "driver" && <DriverPage date={date} drivers={drivers} setDate={setDate} />}
          {page === "analytics" && <AnalyticsPage date={date} setDate={setDate} />}
          {page === "history" && <HistoryPage date={date} setDate={setDate} />}
          {page === "settings" && <SettingsPage />}
        </div>
      </main>
    </div>
  )
}
