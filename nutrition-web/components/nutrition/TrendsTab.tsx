'use client'

import React, { useMemo, useState } from 'react'
import { Scale, TrendingUp } from 'lucide-react'
import { addDaysISO, dayKey, dayTotals, todayISO } from '@/lib/nutrition/engine'
import { useNutrition } from '@/lib/nutrition/store'

export function TrendsTab() {
  const { state, goals, addWeighIn } = useNutrition()
  const [range, setRange] = useState<7 | 14 | 30>(7)
  const [bwInput, setBwInput] = useState('')
  const today = todayISO()

  const series = useMemo(() => {
    const days: Array<{ d: string; label: string; kcal: number; p: number; c: number; f: number; water: number }> = []
    for (let i = range - 1; i >= 0; i--) {
      const d = addDaysISO(today, -i)
      const de = state.entries.filter((e) => dayKey(e.at) === d)
      const t = dayTotals(de)
      const w = state.water.filter((x) => dayKey(x.at) === d).reduce((a, b) => a + b.ml, 0)
      days.push({
        d,
        label: d.slice(5),
        kcal: Math.round(t[0]),
        p: Math.round(t[1]),
        c: Math.round(t[2]),
        f: Math.round(t[3]),
        water: w,
      })
    }
    return days
  }, [state.entries, state.water, range, today])

  const logged = series.filter((s) => s.kcal > 0)
  const avgKcal = logged.length ? Math.round(logged.reduce((a, b) => a + b.kcal, 0) / logged.length) : 0
  const avgProtein = logged.length ? Math.round(logged.reduce((a, b) => a + b.p, 0) / logged.length) : 0
  const avgWater = series.length ? series.reduce((a, b) => a + b.water, 0) / series.length / 1000 : 0

  const maxKcal = Math.max(goals.kcal * 1.15, ...series.map((s) => s.kcal), 1000)

  const recentBw = state.bodyweight.slice(-7)
  const avgBw = recentBw.length ? recentBw.reduce((a, b) => a + b.w, 0) / recentBw.length : null

  return (
    <div className="space-y-3 pb-24">
      {/* Range Selector */}
      <div className="flex justify-center">
        <div className="flex p-1 rounded-full text-xs font-semibold" style={{ background: 'var(--og-surface-3)' }}>
          {([7, 14, 30] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className="px-4 py-1.5 rounded-full transition"
              style={range === r ? { background: 'var(--og-surface-2)', color: 'var(--og-label)' } : { color: 'var(--og-label-2)' }}
            >
              {r}d
            </button>
          ))}
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="og-card p-3">
          <div className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
            Avg Calories
          </div>
          <div className="text-lg font-bold tabular-nums mt-0.5">{avgKcal}</div>
        </div>
        <div className="og-card p-3">
          <div className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
            Avg Protein
          </div>
          <div className="text-lg font-bold tabular-nums mt-0.5">{avgProtein}g</div>
        </div>
        <div className="og-card p-3">
          <div className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
            Avg Water
          </div>
          <div className="text-lg font-bold tabular-nums mt-0.5">{avgWater.toFixed(1)}L</div>
        </div>
      </div>

      {/* Calorie Trend SVG Chart */}
      <section className="og-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" style={{ color: 'var(--og-acc)' }} />
            <h3 className="text-sm font-bold">Calorie intake vs goal</h3>
          </div>
          <span className="text-xs tabular-nums" style={{ color: 'var(--og-label-2)' }}>
            Goal {goals.kcal} kcal
          </span>
        </div>

        <svg viewBox="0 0 320 130" className="w-full h-36 overflow-visible">
          {/* Goal dashed line */}
          {(() => {
            const gy = 112 - (goals.kcal / maxKcal) * 96
            return (
              <g>
                <line x1="0" y1={gy} x2="320" y2={gy} stroke="var(--og-label-3)" strokeDasharray="3 4" strokeWidth="1" />
                <text x="318" y={gy - 4} textAnchor="end" fill="var(--og-label-2)" fontSize="9">
                  {goals.kcal}
                </text>
              </g>
            )
          })()}

          {/* Bars */}
          {series.map((pt, i) => {
            const slotW = 320 / series.length
            const barW = Math.max(4, Math.min(22, slotW * 0.58))
            const x = i * slotW + (slotW - barW) / 2
            const h = (pt.kcal / maxKcal) * 96
            const y = 112 - h
            const isOver = pt.kcal > goals.kcal * 1.08
            return (
              <g key={pt.d}>
                <rect
                  x={x}
                  y={Math.max(12, y)}
                  width={barW}
                  height={Math.max(2, h)}
                  rx={4}
                  fill={pt.kcal === 0 ? 'var(--og-track)' : isOver ? 'var(--og-orange)' : 'var(--og-acc)'}
                  opacity={pt.kcal === 0 ? 0.5 : 0.9}
                />
                {(range === 7 || i % Math.ceil(range / 6) === 0 || i === series.length - 1) && (
                  <text x={x + barW / 2} y="126" textAnchor="middle" fill="var(--og-label-2)" fontSize="9">
                    {pt.label}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </section>

      {/* Bodyweight Tracker */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4" style={{ color: 'var(--og-acc-2)' }} />
            <h3 className="text-sm font-bold">Bodyweight trend</h3>
          </div>
          <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--og-label-2)' }}>
            7d avg: {avgBw === null ? '—' : `${avgBw.toFixed(1)} ${state.unit}`}
          </span>
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const v = parseFloat(bwInput)
            if (v > 0) {
              addWeighIn(v)
              setBwInput('')
            }
          }}
        >
          <input
            className="flex-1 px-3 py-2 rounded-xl text-sm border bg-transparent tabular-nums"
            inputMode="decimal"
            placeholder={`Log today's weight (${state.unit})`}
            value={bwInput}
            onChange={(e) => setBwInput(e.target.value)}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-bold"
            style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
          >
            Log
          </button>
        </form>

        <div className="divide-y" style={{ borderColor: 'var(--og-sep)' }}>
          {[...state.bodyweight].reverse().slice(0, 6).map((b) => (
            <div key={b.id} className="py-2 flex items-center justify-between text-xs tabular-nums">
              <span style={{ color: 'var(--og-label-2)' }}>{b.d}</span>
              <b>
                {b.w.toFixed(1)} {state.unit}
              </b>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
