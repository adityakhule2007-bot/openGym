'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronUp, Coffee, Moon, Sparkles, X } from 'lucide-react'
import {
  analyseNeuroFuel,
  caffeineRemainingMg,
  dayKey,
  hhmm,
} from '@/lib/nutrition/engine'
import { useNutrition } from '@/lib/nutrition/store'

const num = (n: number | null | undefined) => Math.round(Number(n) || 0)

export function NeuroFuelTab() {
  const { state, goals, bodyKg, addCaffeine, removeCaffeine, setNeuroFuel } = useNutrition()
  const config = state.neuroFuel

  const [dose, setDose] = useState('95')
  const [source, setSource] = useState('Coffee')
  const [sleep, setSleep] = useState(config.sleepHours || '')
  const [quality, setQuality] = useState(config.sleepQuality || 'unknown')
  const [showSettings, setShowSettings] = useState(false)
  const [sleepSaved, setSleepSaved] = useState(false)

  // Bug-fixed sync: keeps local inputs synced if config changes (e.g. backup import or reset)
  useEffect(() => {
    setSleep(config.sleepHours || '')
    setQuality(config.sleepQuality || 'unknown')
  }, [config.sleepHours, config.sleepQuality])

  const today = dayKey(Date.now())
  const plannedToday = state.dayType === 'training' && !state.workouts.some((w) => w.d === today)

  const analysis = useMemo(
    () =>
      analyseNeuroFuel({
        entries: state.entries,
        caffeine: state.caffeine,
        workouts: state.workouts,
        bodyKg,
        goals,
        config,
        plannedToday,
      }),
    [state.entries, state.caffeine, state.workouts, bodyKg, goals, config, plannedToday]
  )

  const todaysCaffeine = useMemo(
    () => state.caffeine.filter((x) => dayKey(x.at) === today).sort((a, b) => b.at - a.at),
    [state.caffeine, today]
  )

  // Build 12-hour caffeine clearance curve from now until bedtime + 2h
  const decayPoints = useMemo(() => {
    const now = Date.now()
    const spanHrs = Math.max(6, Math.min(16, (analysis.bedMs - now) / 3600000 + 2))
    const steps = 16
    const pts: Array<{ h: number; mg: number; label: string }> = []
    for (let i = 0; i <= steps; i++) {
      const t = now + (spanHrs * 3600000 * i) / steps
      pts.push({
        h: i,
        mg: caffeineRemainingMg(state.caffeine, t, config.caffeineHalfLife),
        label: hhmm(t),
      })
    }
    return pts
  }, [state.caffeine, analysis.bedMs, config.caffeineHalfLife])

  const maxMg = Math.max(100, ...decayPoints.map((p) => p.mg))

  const handleAddDose = () => {
    const mg = Number(dose)
    if (mg > 0 && mg <= 1000) {
      addCaffeine(mg, source)
      setDose('95')
    }
  }

  const handleSaveSleep = () => {
    setNeuroFuel({
      sleepHours: sleep === '' ? '' : String(Math.max(0, Math.min(24, Number(sleep)))),
      sleepQuality: quality,
      sleepLoggedAt: Date.now(),
    })
    setSleepSaved(true)
    setTimeout(() => setSleepSaved(false), 1800)
  }

  return (
    <div className="space-y-3 pb-24">
      {/* Hero */}
      <section
        className="og-card p-4"
        style={{
          background: 'linear-gradient(135deg, var(--og-acc-soft), var(--og-surface))',
          borderColor: 'var(--og-acc-line)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-extrabold"
              style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
            >
              NF
            </span>
            <div>
              <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--og-label-2)' }}>
                Offline Training Copilot
              </div>
              <h2 className="text-lg font-bold leading-tight">NeuroFuel</h2>
            </div>
          </div>
          <span className="text-[11px] font-semibold" style={{ color: 'var(--og-teal)' }}>
            ● On device
          </span>
        </div>

        <p className="text-xs mt-2 leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
          Food, training load, sleep &amp; caffeine clearance — computed locally from your own logs.
        </p>

        <div className="grid grid-cols-3 gap-2 mt-3">
          {[
            ['Data coverage', analysis.dataQuality],
            ['Training days', `${analysis.trainingDays} / 7d`],
            ['Food log days', `${analysis.loggedDays} / 7`],
          ].map(([k, v]) => (
            <div key={k} className="p-2.5 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
              <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
                {k}
              </div>
              <div className="text-sm font-bold mt-0.5 tabular-nums">{v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Session Planner */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--og-label-2)' }}>
              Training Context
            </div>
            <h3 className="text-base font-bold">Session planner</h3>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold" style={{ background: 'var(--og-surface-3)', color: 'var(--og-label-2)' }}>
            {analysis.todayLoads ? 'Session logged' : 'Local schedule'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <label className="space-y-1 flex-1">
            <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
              Planned start
            </span>
            <input
              type="time"
              value={config.sessionTime || '17:00'}
              onChange={(e) => setNeuroFuel({ sessionTime: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            />
          </label>
          <div className="text-right">
            <div className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
              Today&apos;s anchor
            </div>
            <div className="text-lg font-bold tabular-nums">{config.sessionTime || '17:00'}</div>
          </div>
        </div>

        {analysis.todayLoads && (
          <p className="text-xs" style={{ color: 'var(--og-teal)' }}>
            Logged workout: {analysis.todayLoads.sets} sets · {num(analysis.todayLoads.min)} min · {num(analysis.todayLoads.vol)} kg volume
          </p>
        )}

        <div className="grid grid-cols-3 gap-2">
          {[
            ['Calories left', `${num(analysis.kcalLeft)} kcal`],
            ['Protein left', `${num(analysis.pLeft)} g`],
            ['Carbs left', `${num(analysis.cLeft)} g`],
          ].map(([k, v]) => (
            <div key={k} className="p-2.5 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
              <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
                {k}
              </div>
              <div className="text-sm font-bold tabular-nums mt-0.5">{v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Training vs Rest Comparison */}
      <section className="og-card p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--og-label-2)' }}>
              Food + Training Patterns
            </div>
            <h3 className="text-base font-bold">Training vs rest intake</h3>
          </div>
          <span className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
            Last 7 days
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-xl space-y-1" style={{ background: 'var(--og-surface-2)' }}>
            <div className="text-[11px] font-semibold">Training days</div>
            <div className="text-lg font-bold tabular-nums">
              {analysis.trainingDayAvg.kcal === null ? '—' : `${num(analysis.trainingDayAvg.kcal)} kcal`}
            </div>
            <div className="text-[11px] tabular-nums" style={{ color: 'var(--og-label-2)' }}>
              {analysis.trainingDayAvg.protein === null
                ? 'Log a workout + meals'
                : `${num(analysis.trainingDayAvg.protein)}g P · ${num(analysis.trainingDayAvg.carbs)}g C`}
            </div>
          </div>
          <div className="p-3 rounded-xl space-y-1" style={{ background: 'var(--og-surface-2)' }}>
            <div className="text-[11px] font-semibold">Rest days</div>
            <div className="text-lg font-bold tabular-nums">
              {analysis.restDayAvg.kcal === null ? '—' : `${num(analysis.restDayAvg.kcal)} kcal`}
            </div>
            <div className="text-[11px] tabular-nums" style={{ color: 'var(--og-label-2)' }}>
              {analysis.restDayAvg.protein === null
                ? 'No rest-day logs yet'
                : `${num(analysis.restDayAvg.protein)}g P · ${num(analysis.restDayAvg.carbs)}g C`}
            </div>
          </div>
        </div>
      </section>

      {/* Copilot Recommendations */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--og-acc)' }} />
            <h3 className="text-sm font-bold">Copilot recommendations</h3>
          </div>
          <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
            {analysis.recs.length} {analysis.recs.length === 1 ? 'insight' : 'insights'}
          </span>
        </div>
        {analysis.recs.map((r) => (
          <article key={r.id} className="og-card p-3.5 space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full"
                style={{ background: r.level === 'now' ? 'var(--og-orange)' : 'var(--og-teal)' }}
              />
              <b className="text-sm">{r.title}</b>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
              {r.text}
            </p>
            <div className="text-[10px]" style={{ color: 'var(--og-label-3)' }}>
              {r.reason}
            </div>
          </article>
        ))}
      </section>

      {/* Caffeine Planner + Decay Curve */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Coffee className="w-4 h-4" style={{ color: '#ff9f0a' }} />
            <div>
              <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--og-label-2)' }}>
                Stimulant Tracker
              </div>
              <h3 className="text-base font-bold">Caffeine planner</h3>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums" style={{ background: 'var(--og-surface-3)' }}>
            {num(analysis.caffeineTotal)} mg today
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="p-3 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
            <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
              Estimated active now
            </div>
            <div className="text-xl font-bold tabular-nums mt-0.5">{num(analysis.caffeineEstimate)} mg</div>
          </div>
          <div className="p-3 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
            <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
              At bedtime ({config.bedtime})
            </div>
            <div
              className="text-xl font-bold tabular-nums mt-0.5"
              style={{ color: analysis.caffeineAtBed > 60 ? 'var(--og-orange)' : 'var(--og-teal)' }}
            >
              {num(analysis.caffeineAtBed)} mg
            </div>
          </div>
        </div>

        {/* SVG Caffeine Clearance Curve */}
        <div className="p-3 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
          <div className="text-[10px] mb-1.5 flex justify-between" style={{ color: 'var(--og-label-2)' }}>
            <span>Clearance curve ({config.caffeineHalfLife}h half-life)</span>
            <span>60 mg sleep threshold</span>
          </div>
          <svg viewBox="0 0 300 72" className="w-full h-16 overflow-visible">
            <line
              x1="0"
              y1={64 - Math.min(60, (60 / maxMg) * 56)}
              x2="300"
              y2={64 - Math.min(60, (60 / maxMg) * 56)}
              stroke="var(--og-label-3)"
              strokeDasharray="3 4"
              strokeWidth="1"
            />
            <polyline
              fill="none"
              stroke="var(--og-acc)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={decayPoints
                .map((p, i) => {
                  const x = (i / (decayPoints.length - 1)) * 300
                  const y = 64 - (p.mg / maxMg) * 56
                  return `${x.toFixed(1)},${y.toFixed(1)}`
                })
                .join(' ')}
            />
          </svg>
          <div className="flex justify-between text-[10px] tabular-nums" style={{ color: 'var(--og-label-3)' }}>
            <span>Now</span>
            <span>{decayPoints[Math.floor(decayPoints.length / 2)]?.label}</span>
            <span>Bed ({config.bedtime})</span>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_92px_auto] gap-2 items-end">
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
              Source
            </span>
            <select
              value={source}
              onChange={(e) => {
                const s = e.target.value
                setSource(s)
                const presets: Record<string, string> = {
                  Coffee: '95',
                  Espresso: '65',
                  Tea: '45',
                  'Pre-workout': '200',
                  'Energy drink': '150',
                  Cola: '35',
                  'Caffeine tablet': '200',
                }
                if (presets[s]) setDose(presets[s])
              }}
              className="w-full px-2.5 py-2 rounded-xl text-xs border bg-transparent"
            >
              {['Coffee', 'Espresso', 'Tea', 'Pre-workout', 'Energy drink', 'Cola', 'Caffeine tablet', 'Other'].map((x) => (
                <option key={x} value={x} className="text-black">
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
              Dose (mg)
            </span>
            <input
              type="number"
              min="1"
              max="1000"
              value={dose}
              onChange={(e) => setDose(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl text-xs border bg-transparent tabular-nums"
            />
          </label>
          <button
            onClick={handleAddDose}
            className="px-3.5 py-2 rounded-xl text-xs font-bold"
            style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
          >
            Log
          </button>
        </div>

        <div className="p-2.5 rounded-xl text-xs" style={{ background: 'var(--og-acc-soft)' }}>
          {analysis.nextCaffeine.text}
        </div>

        {todaysCaffeine.length > 0 && (
          <div className="divide-y pt-1" style={{ borderColor: 'var(--og-sep)' }}>
            {todaysCaffeine.map((x) => (
              <div key={x.id} className="py-2 flex items-center justify-between text-xs">
                <span>
                  {x.source} · <span className="tabular-nums opacity-70">{hhmm(x.at)}</span>
                </span>
                <div className="flex items-center gap-2">
                  <b className="tabular-nums">{num(x.mg)} mg</b>
                  <button
                    onClick={() => removeCaffeine(x.id)}
                    aria-label="Remove caffeine entry"
                    className="p-1 opacity-60 hover:opacity-100"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sleep Check-in */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Moon className="w-4 h-4" style={{ color: '#bf5af2' }} />
          <div>
            <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--og-label-2)' }}>
              Recovery Feedback
            </div>
            <h3 className="text-base font-bold">Sleep check-in</h3>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
              Last night (hours)
            </span>
            <input
              type="number"
              min="0"
              max="24"
              step="0.5"
              value={sleep}
              onChange={(e) => setSleep(e.target.value)}
              placeholder="e.g. 7.5"
              className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
              Sleep quality
            </span>
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value as typeof quality)}
              className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            >
              <option value="unknown" className="text-black">Not rated</option>
              <option value="poor" className="text-black">Poor</option>
              <option value="average" className="text-black">Average</option>
              <option value="good" className="text-black">Good</option>
            </select>
          </label>
        </div>

        <button
          onClick={handleSaveSleep}
          className="w-full py-2.5 rounded-xl text-xs font-bold transition"
          style={{ background: 'var(--og-surface-3)' }}
        >
          {sleepSaved ? 'Saved sleep check-in ✓' : 'Save sleep check-in'}
        </button>
      </section>

      {/* Personal Controls */}
      <section className="og-card p-4 space-y-3">
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <div className="text-[10px] font-bold tracking-widest uppercase" style={{ color: 'var(--og-label-2)' }}>
              Personal Controls
            </div>
            <div className="text-sm font-bold">Copilot settings</div>
          </div>
          {showSettings ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showSettings && (
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <label className="space-y-1">
              <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
                Usual bedtime
              </span>
              <input
                type="time"
                value={config.bedtime || '23:00'}
                onChange={(e) => setNeuroFuel({ bedtime: e.target.value })}
                className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
                Cutoff before bed (h)
              </span>
              <input
                type="number"
                min="4"
                max="12"
                value={config.caffeineCutoffHours}
                onChange={(e) => setNeuroFuel({ caffeineCutoffHours: Math.max(4, Math.min(12, Number(e.target.value) || 8)) })}
                className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
                Half-life (h)
              </span>
              <input
                type="number"
                min="3"
                max="10"
                step="0.5"
                value={config.caffeineHalfLife}
                onChange={(e) => setNeuroFuel({ caffeineHalfLife: Math.max(3, Math.min(10, Number(e.target.value) || 5)) })}
                className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
                Daily caffeine cap (mg)
              </span>
              <input
                type="number"
                min="0"
                max="1000"
                value={config.caffeineLimit}
                onChange={(e) => setNeuroFuel({ caffeineLimit: Math.max(0, Math.min(1000, Number(e.target.value) || 0)) })}
                className="w-full px-3 py-2 rounded-xl text-xs border bg-transparent tabular-nums"
              />
            </label>
          </div>
        )}
      </section>
    </div>
  )
}
