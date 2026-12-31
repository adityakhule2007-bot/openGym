import { useMemo, useState } from 'react'
import { dailySeries, averageOf, sleepAverage } from '../lib/nutrition/trends.js'

const W = 340, H = 156, PX = 28, PT = 14, PB = 24
const r0 = n => Math.round(n)

// Smooth line through points (Catmull-Rom to cubic bezier).
function smooth(pts) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`
  }
  return d
}

const xAt = (i, n) => PX + (n <= 1 ? 0 : i * (W - 2 * PX) / (n - 1))

// Axis ticks: show ~5–7 evenly spaced labels for 30/90 day views, every label for 7 day views. First/last anchored inward.
function AxisLabels({ days }) {
  const n = days.length
  const step = n <= 7 ? 1 : n <= 30 ? 6 : 18
  return days.map((d, i) => {
    const show = i === 0 || i === n - 1 || (i % step === 0 && n - 1 - i >= step / 2)
    if (!show) return null
    const anchor = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'
    return <text key={d.day} x={xAt(i, n)} y={H - 6} className="ng-ax" textAnchor={anchor}>{d.wd}</text>
  })
}

function MetricTrendChart({ days, metricKey, targetKey, fallbackGoal, color, colorEnd, unit, label }) {
  const goalSeries = days.map(d => (d.target ? d.target[targetKey] : fallbackGoal) || fallbackGoal || 0)
  const maxGoal = Math.max(...goalSeries, 0)
  const maxVal = Math.max(...days.map(d => d[metricKey] || 0), 0)
  const max = Math.max(maxGoal * 1.18, maxVal * 1.12, 1)
  const y = v => PT + (H - PT - PB) * (1 - v / max)

  const pts = days.map((d, i) => [xAt(i, days.length), y(d[metricKey] || 0)])
  const line = smooth(pts)

  // Target line overlay (step-wise path so historical target changes render accurately!)
  const goalPts = goalSeries.map((g, i) => `${i === 0 ? 'M' : 'L'}${xAt(i, days.length)},${y(g)}`).join(' ')
  const lastGoal = goalSeries[goalSeries.length - 1] || 0
  const gid = `ngm-${metricKey}`

  return <svg viewBox={`0 0 ${W} ${H}`} className="ng-chart" role="img" aria-label={`${label} trend with target overlay`}>
    <defs>
      <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity=".42" />
        <stop offset="1" stopColor={colorEnd || color} stopOpacity="0" />
      </linearGradient>
    </defs>
    {maxGoal > 0 && <>
      <path d={goalPts} fill="none" stroke="var(--label-2)" strokeWidth="1.25" strokeDasharray="4 4" opacity="0.85" />
      <text x={W - PX} y={Math.max(10, y(lastGoal) - 4)} className="ng-ax" textAnchor="end">target {r0(lastGoal)}{unit}</text>
    </>}
    {line && <path d={`${line} L${pts[pts.length - 1][0]},${H - PB} L${pts[0][0]},${H - PB} Z`} fill={`url(#${gid})`} />}
    {line && <path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />}
    {days.length <= 30 && pts.map((p, i) => days[i].logged && <circle key={i} cx={p[0]} cy={p[1]} r={days.length <= 7 ? 3.2 : 2.1} fill="var(--label)" stroke={color} strokeWidth="1.8" />)}
    <AxisLabels days={days} />
  </svg>
}

function Bars({ days, series, goalLine, unit }) {
  const n = days.length, k = series.length
  const max = Math.max(goalLine || 0, ...days.flatMap(d => series.map(s => d[s.key] || 0)), 1) * 1.12
  const y = v => PT + (H - PT - PB) * (1 - v / max)
  const slot = (W - 2 * PX) / n, bw = Math.min(14, (slot * 0.78) / k)
  const labelStep = n <= 7 ? 1 : n <= 30 ? 6 : 18
  return <svg viewBox={`0 0 ${W} ${H}`} className="ng-chart" role="img" aria-label={unit}>
    <defs>{series.map(s => <linearGradient key={s.key} id={'ngb-' + s.key} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.a} /><stop offset="1" stopColor={s.b} /></linearGradient>)}</defs>
    {goalLine > 0 && <><line x1={PX} x2={W - PX} y1={y(goalLine)} y2={y(goalLine)} className="ng-goal" /><text x={W - PX} y={Math.max(10, y(goalLine) - 4)} className="ng-ax" textAnchor="end">target {goalLine}{unit}</text></>}
    {days.map((d, i) => series.map((s, j) => {
      const h = Math.max(0, (H - PB) - y(d[s.key] || 0)), x = PX + slot * i + (slot - bw * k) / 2 + bw * j
      return h > 0.5 ? <rect key={d.day + s.key} x={x} y={H - PB - h} width={Math.max(1, bw - 1)} height={h} rx={Math.min(4, Math.max(1, (bw - 1) / 2))} fill={`url(#ngb-${s.key})`} /> : null
    }))}
    {days.map((d, i) => {
      const show = i === 0 || i === n - 1 || (i % labelStep === 0 && n - 1 - i >= labelStep / 2)
      if (!show) return null
      return <text key={d.day} x={PX + slot * i + slot / 2} y={H - 6} className="ng-ax" textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{d.wd}</text>
    })}
  </svg>
}

const MACRO = [
  { key: 'p', a: 'var(--macro-p)', b: 'var(--macro-p)', label: 'P · Protein' },
  { key: 'c', a: 'var(--macro-c)', b: 'var(--macro-c)', label: 'C · Carbs' },
  { key: 'f', a: 'var(--macro-f)', b: 'var(--macro-f)', label: 'F · Fats' },
]
const TREND_METRICS = [
  { key: 'k', targetKey: 'kcal', label: 'Calories', unit: ' kcal', color: 'var(--label)', colorEnd: 'var(--label-2)' },
  { key: 'p', targetKey: 'p', label: 'P · Protein', unit: ' g', color: 'var(--macro-p)', colorEnd: 'var(--macro-p)' },
  { key: 'c', targetKey: 'c', label: 'C · Carbs', unit: ' g', color: 'var(--macro-c)', colorEnd: 'var(--macro-c)' },
  { key: 'f', targetKey: 'f', label: 'F · Fats', unit: ' g', color: 'var(--macro-f)', colorEnd: 'var(--macro-f)' },
]
const WATER = [{ key: 'w', a: '#8be9ff', b: '#30b0ff' }]
const RANGES = [7, 30, 90]

export default function NutritionCharts({ entries, water, sleep = [], endDay, goals, goalHistory = [] }) {
  const [n, setN] = useState(7)
  const [metric, setMetric] = useState('k')
  const days = useMemo(() => dailySeries(entries, water, endDay, n, goalHistory, goals), [entries, water, endDay, n, goalHistory, goals])
  const wd = useMemo(() => days.map(d => ({ ...d, w: d.water / 1000 })), [days])
  const sleepAvg = useMemo(() => sleepAverage(sleep, days), [sleep, days])
  const logged = days.filter(d => d.logged).length
  const activeMetric = TREND_METRICS.find(m => m.key === metric) || TREND_METRICS[0]
  const avgVal = averageOf(days, activeMetric.key)
  const targetVal = goals[activeMetric.targetKey] || 0

  return <>
    <div className="ng-seg ng-range" role="radiogroup" aria-label="Trend range">
      {RANGES.map(v => <button key={v} role="radio" aria-checked={n === v} className={n === v ? 'on' : ''} onClick={() => setN(v)}>{v} days</button>)}
    </div>

    <div className="ng-stats">
      <div className="card"><small>Avg calories</small><b>{r0(averageOf(days, 'k')).toLocaleString()}</b></div>
      <div className="card"><small>Avg protein</small><b>{r0(averageOf(days, 'p'))} g</b></div>
      <div className="card"><small>Days logged</small><b>{logged}/{n}</b></div>
      <div className="card"><small>Avg sleep</small><b>{sleepAvg === null ? '–' : sleepAvg.toFixed(1) + ' h'}</b></div>
    </div>

    <div className="card">
      <div className="ng-cardhd">
        <b>{activeMetric.label} trend</b>
        <small>avg {r0(avgVal)}{activeMetric.unit} · target {r0(targetVal)}{activeMetric.unit}</small>
      </div>
      <div className="ng-seg" style={{ marginTop: 4, marginBottom: 10 }} role="tablist" aria-label="Nutrient trend metric">
        {TREND_METRICS.map(m => <button key={m.key} role="tab" aria-selected={metric === m.key} className={metric === m.key ? 'on' : ''} onClick={() => setMetric(m.key)}>{m.label}</button>)}
      </div>
      <MetricTrendChart
        days={days}
        metricKey={activeMetric.key}
        targetKey={activeMetric.targetKey}
        fallbackGoal={targetVal}
        color={activeMetric.color}
        colorEnd={activeMetric.colorEnd}
        unit={activeMetric.unit}
        label={activeMetric.label}
      />
      <p className="ng-muted" style={{ marginBottom: 0 }}>Dashed line shows the target that applied on each day.</p>
    </div>

    <div className="card">
      <div className="ng-cardhd"><b>Macro intake</b><small>grams per day</small></div>
      <Bars days={days} series={MACRO} unit="g" />
      <div className="ng-legend2">{MACRO.map(m => <span key={m.key}><i style={{ background: `linear-gradient(135deg, ${m.a}, ${m.b})` }} />{m.label}</span>)}</div>
    </div>

    <div className="card">
      <div className="ng-cardhd"><b>Hydration</b><small>litres per day</small></div>
      <Bars days={wd} series={WATER} goalLine={Math.round(goals.water / 100) / 10} unit="L" />
    </div>
  </>
}
