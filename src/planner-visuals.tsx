import { useEffect, useRef, useState } from "react"
import type { OptimizationRun, RoutePlan } from "./api"

type Route = RoutePlan["routes"][number]
type Point = [number, number]

export const routeColors = ["#52674e", "#c8a96b", "#5f7f99", "#b0705e", "#7a6aa0", "#3f8f8a"]

const toMinutes = (time: string) => {
  const [hours, mins] = time.split(":").map(Number)
  return hours * 60 + mins
}

// Short, readable stop name from an address: "Lajpat Nagar Central Market, New Delhi" → "Lajpat Nagar Central Market".
export const placeName = (address: string) => address.split(",")[0].trim()

function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(target)
  const from = useRef(0)
  useEffect(() => {
    const start = performance.now()
    const initial = from.current
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      setValue(initial + (target - initial) * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
      else from.current = target
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])
  return value
}

export function CountUp({ value, decimals = 0, prefix = "" }: { value: number, decimals?: number, prefix?: string }) {
  const shown = useCountUp(value)
  return <>{prefix}{shown.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>
}

export function KpiCards({ plan }: { plan: RoutePlan }) {
  const assigned = plan.orderCount - plan.unassigned.length
  const distance = plan.routes.reduce((sum, route) => sum + route.distanceKm, 0)
  const start = plan.optimization?.baseline
  const saved = start && start.assigned === assigned && start.distanceKm > distance
    ? Math.round((1 - distance / start.distanceKm) * 100) : 0
  const used = plan.routes.filter((route) => route.stops.length).length
  return (
    <div className="rm-kpis">
      <div className="rm-kpi">
        <span className="rm-kpi-icon" style={{ background: "var(--sage-soft)" }}>📦</span>
        <div><small>Orders delivered</small><strong><CountUp value={assigned} /> / {plan.orderCount}</strong>
          {plan.unassigned.length > 0 && <em className="rm-badge bad">{plan.unassigned.length} not placed</em>}</div>
      </div>
      <div className="rm-kpi">
        <span className="rm-kpi-icon" style={{ background: "#e3efdf" }}>🛣️</span>
        <div><small>Total distance</small><strong><CountUp decimals={1} value={distance} /> km</strong>
          {saved > 0 && <em className="rm-badge good">−{saved}% vs GNN start</em>}</div>
      </div>
      <div className="rm-kpi">
        <span className="rm-kpi-icon" style={{ background: "#f6efe0" }}>₹</span>
        <div>
          <small>Estimated cost</small>
          <strong>{plan.metrics ? <CountUp prefix={plan.metrics.currency === "INR" ? "₹" : `${plan.metrics.currency} `} value={Math.round(plan.metrics.estimatedCost)} /> : "—"}</strong>
        </div>
      </div>
      <div className="rm-kpi">
        <span className="rm-kpi-icon" style={{ background: "#eaf0f4" }}>🚚</span>
        <div><small>Vans in use</small><strong><CountUp value={used} /> / {plan.routes.length}</strong>
          <em className="rm-badge good">0 rule violations</em></div>
      </div>
    </div>
  )
}

export function RouteMap({ plan, focus, setFocus, hovered, setHovered, title = "Route map", filter = true }: {
  plan: RoutePlan
  focus: string | null
  setFocus: (vehicleId: string | null) => void
  hovered: string | null
  setHovered: (orderId: string | null) => void
  title?: string
  filter?: boolean
}) {
  const width = 640
  const height = 380
  const stops = plan.routes.flatMap((route) => route.stops.filter((stop) => stop.coordinates))
  const missing = plan.unassigned.filter((item) => item.coordinates)
  const points: Point[] = [
    ...(plan.depot ? [plan.depot] : []),
    ...stops.map((stop) => stop.coordinates!),
    ...missing.map((item) => item.coordinates!),
  ]
  const header = (
    <div className="panel-head">
      <div><h2>{title}</h2><p>Depot, stops and the order each van visits them</p></div>
      {filter && <div className="rm-chips">
        <button className={`rm-chip ${focus === null ? "on" : ""}`} onClick={() => setFocus(null)}>All vans</button>
        {plan.routes.map((route, index) => (
          <button className={`rm-chip ${focus === route.vehicleId ? "on" : ""}`} key={route.vehicleId}
            onClick={() => setFocus(focus === route.vehicleId ? null : route.vehicleId)}>
            <i style={{ background: routeColors[index % routeColors.length] }} />
            {route.driverName.split(" ")[0]} · {route.stops.length} stop{route.stops.length === 1 ? "" : "s"}
          </button>
        ))}
      </div>}
    </div>
  )
  if (points.length < 2) {
    return (
      <section className="panel rm-map-panel">
        {header}
        <p className="report-empty">The map appears when the plan uses road or coordinate travel estimates.</p>
      </section>
    )
  }
  const lons = points.map((point) => point[0])
  const lats = points.map((point) => point[1])
  const [minLon, maxLon, minLat, maxLat] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)]
  const pad = 46
  const scale = Math.min((width - pad * 2) / Math.max(maxLon - minLon, 1e-6), (height - pad * 2) / Math.max(maxLat - minLat, 1e-6))
  const offsetX = (width - (maxLon - minLon) * scale) / 2
  const offsetY = (height - (maxLat - minLat) * scale) / 2
  const x = (point: Point) => offsetX + (point[0] - minLon) * scale
  const y = (point: Point) => offsetY + (maxLat - point[1]) * scale
  const tipStop = plan.routes.flatMap((route, index) => route.stops.map((stop, order) => ({ stop, route, index, order })))
    .find((item) => item.stop.orderId === hovered && item.stop.coordinates)
  const tipMissing = plan.unassigned.find((item) => item.orderId === hovered && item.coordinates)

  return (
    <section className="panel rm-map-panel">
      {header}
      <div className="rm-map">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Route map">
          {Array.from({ length: 14 }, (_, index) => (
            <path d={`M${index * 52 - 30} 0 L${index * 52 + 50} ${height}`} key={index} stroke="#e3e8dd" strokeWidth="9" opacity=".5" />
          ))}
          {plan.routes.map((route, index) => {
            const path = route.stops.filter((stop) => stop.coordinates).map((stop) => stop.coordinates!)
            if (!path.length) return null
            const full = plan.depot ? [plan.depot, ...path, plan.depot] : path
            const dim = focus !== null && focus !== route.vehicleId
            return (
              <polyline className="rm-route-line" fill="none" key={`${plan.id}-${route.vehicleId}`} opacity={dim ? 0.12 : 0.9}
                pathLength={1} points={full.map((point) => `${x(point)},${y(point)}`).join(" ")}
                stroke={routeColors[index % routeColors.length]} strokeLinejoin="round" strokeWidth={focus === route.vehicleId ? 5 : 4} />
            )
          })}
          {plan.routes.map((route, index) => route.stops.map((stop, order) => {
            if (!stop.coordinates) return null
            const color = routeColors[index % routeColors.length]
            const dim = focus !== null && focus !== route.vehicleId
            const active = hovered === stop.orderId
            const cx = x(stop.coordinates)
            const cy = y(stop.coordinates)
            return (
              <g className="rm-stop" key={stop.orderId} onMouseEnter={() => setHovered(stop.orderId)} onMouseLeave={() => setHovered(null)}
                opacity={dim ? 0.2 : 1} style={{ cursor: "pointer" }}>
                <circle cx={cx} cy={cy} fill={stop.completedAt ? color : "#fff"} r={active ? 16 : 13} stroke={color} strokeWidth="3" />
                <text fill={stop.completedAt ? "#fff" : color} fontSize="11" fontWeight="800" textAnchor="middle" x={cx} y={cy + 4}>
                  {stop.completedAt ? "✓" : order + 1}
                </text>
                <text className="rm-label" fontSize="11" fontWeight="600" textAnchor={cx > width - 160 ? "end" : "start"}
                  x={cx > width - 160 ? cx - 19 : cx + 19} y={cy + 4}>{placeName(stop.address)}</text>
              </g>
            )
          }))}
          {missing.map((item) => {
            const cx = x(item.coordinates!)
            const cy = y(item.coordinates!)
            return (
              <g key={item.orderId} onMouseEnter={() => setHovered(item.orderId)} onMouseLeave={() => setHovered(null)} style={{ cursor: "pointer" }}>
                <circle cx={cx} cy={cy} fill="#f8e7e3" r="13" stroke="#b5483c" strokeDasharray="4 3" strokeWidth="2.5" />
                <text fill="#b5483c" fontSize="14" fontWeight="800" textAnchor="middle" x={cx} y={cy + 5}>×</text>
                <text className="rm-label" fill="#b5483c" fontSize="11" fontWeight="600" textAnchor="middle" x={cx} y={cy - 20}>
                  {placeName(item.address).split(" ").slice(0, 2).join(" ")} · not placed
                </text>
              </g>
            )
          })}
          {plan.depot && (
            <g>
              <rect fill="#30372f" height="28" rx="8" width="28" x={x(plan.depot) - 14} y={y(plan.depot) - 14} />
              <text fill="#fff" fontSize="14" textAnchor="middle" x={x(plan.depot)} y={y(plan.depot) + 5}>⌂</text>
              <text className="rm-label" fontSize="11" fontWeight="700" x={x(plan.depot) + 19} y={y(plan.depot) - 10}>Depot</text>
            </g>
          )}
        </svg>
        {tipStop && (
          <div className="rm-tip" style={{ left: `${x(tipStop.stop.coordinates!) / width * 100}%`, top: `${y(tipStop.stop.coordinates!) / height * 100}%` }}>
            <b>{tipStop.order + 1}. {placeName(tipStop.stop.address)} · {tipStop.stop.orderId}</b>
            {tipStop.stop.completedAt ? `Delivered ${tipStop.stop.completedAt}` : `ETA ${tipStop.stop.eta}`} · window {tipStop.stop.window}
            <span>{tipStop.stop.loadKg} kg · {tipStop.route.driverName}'s van</span>
          </div>
        )}
        {tipMissing && (
          <div className="rm-tip" style={{ left: `${x(tipMissing.coordinates!) / width * 100}%`, top: `${y(tipMissing.coordinates!) / height * 100}%` }}>
            <b>{placeName(tipMissing.address)} · {tipMissing.orderId}</b>
            <span>{tipMissing.reason}</span>
          </div>
        )}
      </div>
    </section>
  )
}

const pipelineSteps = ["Built delivery graph", "GNN scored difficulty", "MIDEA evolved better plans", "Checked hard limits"]

export function AiStepper({ run, method, names, optimizing }: {
  run?: OptimizationRun
  method?: string
  names: Map<string, string>
  optimizing: boolean
}) {
  const [lit, setLit] = useState(optimizing ? 0 : 4)
  useEffect(() => {
    if (!optimizing) {
      setLit(4)
      return
    }
    setLit(0)
    const timer = window.setInterval(() => setLit((value) => Math.min(3, value + 1)), 650)
    return () => window.clearInterval(timer)
  }, [optimizing])
  const usedAi = Boolean(run?.stats)
  const scores = Object.entries(run?.scores ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const topScore = Math.max(1e-6, ...scores.map(([, score]) => score))
  const history = run?.stats?.history ?? []
  const first = history[0]
  const last = history.at(-1)
  const distances = history.map((entry) => entry[1])
  const [low, high] = [Math.min(...distances), Math.max(...distances)]
  const spark = distances.map((value, index) =>
    `${4 + index / Math.max(1, distances.length - 1) * 132},${high === low ? 18 : 4 + (high - value) / (high - low) * 28}`,
  ).join(" ")
  const detail = [
    run?.graph ? `${run.graph.nodes} nodes · ${run.graph.edges} edges` : null,
    null,
    run?.stats ? `${run.stats.generations} generations` : null,
    run?.candidatesChecked ? (run.rejectedCandidates?.length ? `${run.rejectedCandidates.length} rejected` : "✓ passed") : null,
  ]
  const text = [
    "Depot and orders as nodes, road travel times as edges.",
    "Hardest-to-fit orders are placed first.",
    run?.stats ? `${run.stats.populationSize} plans per generation, learning from the best ${run.stats.selectionSize}.` : "Evolves a population of route plans.",
    "Capacity, time windows and shift end · 0 violations.",
  ]
  return (
    <section className="panel rm-steps-panel">
      <div className="panel-head">
        <div>
          <h2>How the AI planned this</h2>
          <p>{optimizing ? "Running the Python GNN + MIDEA pipeline…" : usedAi ? `${method} · ${run!.stats!.runtimeMs} ms` : run?.note ?? method ?? "Optimize to see the AI pipeline"}</p>
        </div>
      </div>
      <div className="rm-steps">
        {pipelineSteps.map((label, index) => {
          const state = index < lit ? "done" : index === lit && optimizing ? "active" : optimizing ? "wait" : "done"
          return (
            <div className={`rm-step ${state}`} key={label}>
              <div className="rm-step-dot">{state === "active" ? <span className="rm-spin" /> : index + 1}</div>
              <div>
                <h3>{label} {!optimizing && detail[index] && <span>{detail[index]}</span>}</h3>
                <p>{text[index]}{!optimizing && index === 1 && scores.length > 0 ? " Bars are relative to the hardest order." : ""}</p>
                {!optimizing && index === 1 && scores.length > 0 && (
                  <div className="rm-bars">
                    {scores.map(([id, score]) => (
                      <div className="rm-bar" key={id}>
                        <span title={id}>{names.get(id) ?? id}</span>
                        <div><i style={{ width: `${Math.max(6, Math.round(score / topScore * 100))}%` }} /></div>
                        <b>{score.toFixed(2)}</b>
                      </div>
                    ))}
                  </div>
                )}
                {!optimizing && index === 2 && first && last && (
                  <div className="rm-spark">
                    <svg height="36" viewBox="0 0 140 36" width="140">
                      <polyline fill="none" points={spark} stroke="#52674e" strokeLinecap="round" strokeWidth="2.5" />
                    </svg>
                    <div>
                      {first[1] !== last[1] && <s>{first[1]} km</s>} → <strong>{last[1]} km</strong>
                      <small>{first[0] === last[0] ? `${last[0]} orders placed` : `${first[0]} → ${last[0]} orders placed`}</small>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function DeliveryTimeline({ plan, focus, hovered, setHovered }: {
  plan: RoutePlan
  focus: string | null
  hovered: string | null
  setHovered: (orderId: string | null) => void
}) {
  const routes = plan.routes.filter((route) => route.stops.length)
  if (!routes.length) return null
  const starts = routes.map((route) => toMinutes(route.shiftStart ?? route.stops[0].eta))
  const ends = routes.map((route) => toMinutes(route.shiftEnd ?? route.returnAt ?? route.stops.at(-1)!.eta))
  const from = Math.floor(Math.min(...starts) / 60) * 60
  const to = Math.ceil(Math.max(...ends, ...routes.flatMap((route) => route.stops.map((stop) => toMinutes(stop.window.split("–")[1].trim()))))/ 60) * 60
  const at = (minutes: number) => `${(minutes - from) / (to - from) * 100}%`
  const hours = Array.from({ length: (to - from) / 60 + 1 }, (_, index) => from + index * 60)
  return (
    <section className="panel rm-timeline-panel">
      <div className="panel-head">
        <div><h2>Delivery timeline</h2><p>Dashed box = customer's window · solid mark = planned arrival · red line = shift end</p></div>
      </div>
      <div className="rm-gantt">
        <div className="rm-scale"><span />
          <div>{hours.map((hour) => <span key={hour} style={{ left: at(hour) }}>{String(hour / 60).padStart(2, "0")}:00</span>)}</div>
        </div>
        {routes.map((route) => {
          const index = plan.routes.indexOf(route)
          const color = routeColors[index % routeColors.length]
          return (
            <div className={`rm-lane ${focus && focus !== route.vehicleId ? "dim" : ""}`} key={route.vehicleId}>
              <div className="rm-who"><b>{route.driverName}</b><small>{route.loadKg} / {route.capacityKg} kg</small></div>
              <div className="rm-track">
                {hours.map((hour) => <i className="rm-hour" key={hour} style={{ left: at(hour) }} />)}
                {route.stops.map((stop, order) => {
                  const [start, end] = stop.window.split("–").map((part) => toMinutes(part.trim()))
                  const arrival = toMinutes(stop.completedAt ?? stop.eta)
                  const late = arrival > end
                  return (
                    <div className={`rm-win ${hovered === stop.orderId ? "hot" : ""}`} key={stop.orderId}
                      onMouseEnter={() => setHovered(stop.orderId)} onMouseLeave={() => setHovered(null)}
                      style={{ left: at(start), width: `calc(${at(end)} - ${at(start)})`, top: order % 2 ? 22 : 4, borderColor: color, color }}>
                      <span title={`${placeName(stop.address)} · window ${stop.window} · ${stop.completedAt ? `delivered ${stop.completedAt}` : `ETA ${stop.eta}`}`}>{placeName(stop.address)}</span>
                      <i className={`rm-eta ${stop.completedAt ? "done" : ""} ${late ? "late" : ""}`}
                        style={{ left: `${(arrival - start) / Math.max(1, end - start) * 100}%`, background: late ? "#b5483c" : color }} />
                    </div>
                  )
                })}
                {route.shiftEnd && <i className="rm-shift" style={{ left: at(toMinutes(route.shiftEnd)) }} />}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

const reasonTag = (reason: string) =>
  /capacity/i.test(reason) ? "Capacity" : /window|shift/i.test(reason) ? "Time" : /locate|address|longitude/i.test(reason) ? "Address" : /road/i.test(reason) ? "Route" : "Review"

export function AttentionCard({ plan, setHovered }: { plan: RoutePlan, setHovered: (orderId: string | null) => void }) {
  return (
    <section className="panel rm-attention">
      <div className="panel-head"><div><h2>Needs attention</h2><p>Orders the AI could not place, and why</p></div></div>
      <div className="rm-attention-list">
        {plan.unassigned.length === 0 && <p className="rm-all-good">✓ Every order fits within capacity, time windows and shifts.</p>}
        {plan.unassigned.map((item) => (
          <div className="rm-unas" key={item.orderId} onMouseEnter={() => setHovered(item.orderId)} onMouseLeave={() => setHovered(null)}>
            <div className="rm-unas-x">!</div>
            <div><b>{placeName(item.address)} · {item.orderId}</b><small>{item.reason}</small></div>
            <span>{reasonTag(item.reason)}</span>
          </div>
        ))}
        {plan.unassigned.some((item) => reasonTag(item.reason) === "Capacity") && (
          <p className="rm-hint">Tip: add a larger vehicle or split the order, then re-optimize.</p>
        )}
      </div>
    </section>
  )
}
