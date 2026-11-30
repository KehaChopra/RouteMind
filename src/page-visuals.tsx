import type { ReactNode } from "react"
import { CountUp } from "./planner-visuals"

export type Stat = {
  icon: string
  label: string
  value: number | string
  decimals?: number
  prefix?: string
  suffix?: string
  note?: string
  badge?: { text: string, tone: "good" | "bad" | "info" }
  tint?: string
  active?: boolean
  onClick?: () => void
}

// Animated summary cards shared by every page.
export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <div className="rm-kpis" style={{ gridTemplateColumns: `repeat(${Math.min(stats.length, 5)}, minmax(0, 1fr))` }}>
      {stats.map((stat) => {
        const body = (
          <>
            <span className="rm-kpi-icon" style={{ background: stat.tint ?? "var(--sage-soft)" }}>{stat.icon}</span>
            <div>
              <small>{stat.label}</small>
              <strong>
                {typeof stat.value === "number"
                  ? <CountUp decimals={stat.decimals} prefix={stat.prefix} value={stat.value} />
                  : stat.value}
                {stat.suffix && <span className="rm-kpi-suffix">{stat.suffix}</span>}
              </strong>
              {stat.note && <span className="rm-kpi-note">{stat.note}</span>}
              {stat.badge && <em className={`rm-badge ${stat.badge.tone}`}>{stat.badge.text}</em>}
            </div>
          </>
        )
        return stat.onClick ? (
          <button className={`rm-kpi rm-kpi-button ${stat.active ? "on" : ""}`} key={stat.label} onClick={stat.onClick}>{body}</button>
        ) : (
          <div className="rm-kpi" key={stat.label}>{body}</div>
        )
      })}
    </div>
  )
}

export function Donut({ segments, center, caption }: {
  segments: { label: string, value: number, color: string }[]
  center: string
  caption: string
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius
  let offset = 0
  return (
    <div className="rm-donut">
      <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={caption}>
        <circle cx="70" cy="70" fill="none" r={radius} stroke="#eef0ea" strokeWidth="16" />
        {total > 0 && segments.map((segment) => {
          const length = segment.value / total * circumference
          const arc = (
            <circle className="rm-donut-arc" cx="70" cy="70" fill="none" key={segment.label} r={radius}
              stroke={segment.color} strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset} strokeWidth="16" transform="rotate(-90 70 70)" />
          )
          offset += length
          return arc
        })}
        <text fill="#30372f" fontSize="24" fontWeight="800" textAnchor="middle" x="70" y="74">{center}</text>
        <text fill="#747b70" fontSize="10" textAnchor="middle" x="70" y="91">{caption}</text>
      </svg>
      <ul>
        {segments.map((segment) => (
          <li key={segment.label}>
            <i style={{ background: segment.color }} />
            <span>{segment.label}</span>
            <b>{segment.value}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BarList({ items, unit, max }: {
  items: { label: string, value: number, color?: string, detail?: string }[]
  unit: string
  max?: number
}) {
  const top = max ?? Math.max(1e-6, ...items.map((item) => item.value))
  return (
    <div className="rm-barlist">
      {items.map((item) => (
        <div className="rm-barlist-row" key={item.label}>
          <div className="rm-barlist-head"><span>{item.label}</span><b>{item.value}{unit}{item.detail ? ` · ${item.detail}` : ""}</b></div>
          <div className="rm-barlist-track"><i style={{ width: `${Math.min(100, item.value / top * 100)}%`, background: item.color }} /></div>
        </div>
      ))}
    </div>
  )
}

export function Sparkline({ values, width = 220, height = 46, color = "#52674e" }: {
  values: number[]
  width?: number
  height?: number
  color?: string
}) {
  if (values.length < 2) return null
  const [low, high] = [Math.min(...values), Math.max(...values)]
  const points = values.map((value, index) =>
    `${4 + index / (values.length - 1) * (width - 8)},${high === low ? height / 2 : 4 + (high - value) / (high - low) * (height - 8)}`)
  return (
    <svg className="rm-sparkline" height={height} viewBox={`0 0 ${width} ${height}`} width={width}>
      <polyline fill="none" points={points.join(" ")} stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
      {points.map((point, index) => {
        const [cx, cy] = point.split(",").map(Number)
        return <circle cx={cx} cy={cy} fill="#fff" key={index} r="3.2" stroke={color} strokeWidth="2" />
      })}
    </svg>
  )
}

export function ProgressTracker({ steps, current }: { steps: { label: string, detail?: string }[], current: number }) {
  return (
    <ol className="rm-tracker">
      {steps.map((step, index) => (
        <li className={index < current ? "done" : index === current ? "now" : ""} key={step.label}>
          <span>{index < current ? "✓" : index + 1}</span>
          <div><b>{step.label}</b>{step.detail && <small>{step.detail}</small>}</div>
        </li>
      ))}
    </ol>
  )
}

export function Hero({ title, subtitle, children }: { title: string, subtitle: string, children?: ReactNode }) {
  return (
    <section className="rm-hero">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {children && <div className="rm-hero-actions">{children}</div>}
    </section>
  )
}
