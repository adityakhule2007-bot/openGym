'use client'

import React, { useMemo, useState } from 'react'
import { Dumbbell, Flame, Plus, Trash2 } from 'lucide-react'
import {
  IDX,
  dayKey,
  dayTotals,
  postWorkoutFuel,
  safePct,
  sessionLoad,
  todayISO,
} from '@/lib/nutrition/engine'
import { useNutrition } from '@/lib/nutrition/store'
import type { FoodSheetMode } from './DiaryTab'

const WORKOUT_PRESETS = [
  { name: 'Upper Push (Hypertrophy)', sets: 18, min: 60, vol: 11200, muscles: ['Chest', 'Shoulders', 'Triceps'] },
  { name: 'Upper Pull (Back & Biceps)', sets: 18, min: 55, vol: 12400, muscles: ['Lats', 'Upper Back', 'Biceps'] },
  { name: 'Lower Body Strength', sets: 20, min: 70, vol: 16500, muscles: ['Quads', 'Glutes', 'Hamstrings'] },
  { name: 'Full Body / Conditioning', sets: 16, min: 50, vol: 9800, muscles: ['Full Body', 'Core'] },
]

export function FuelTab({ onOpenSheet }: { onOpenSheet: (m?: FoodSheetMode) => void }) {
  const { state, goals, bodyKg, addWorkout, removeWorkout } = useNutrition()
  const today = todayISO()
  const [customName, setCustomName] = useState('')
  const [sets, setSets] = useState('16')
  const [mins, setMins] = useState('60')

  const todayEntries = useMemo(
    () => state.entries.filter((e) => dayKey(e.at) === today),
    [state.entries, today]
  )
  const tot = useMemo(() => dayTotals(todayEntries), [todayEntries])
  const todayWorkouts = state.workouts.filter((w) => w.d === today)
  const latestToday = todayWorkouts[todayWorkouts.length - 1]
  const load = latestToday ? sessionLoad(latestToday) : { sets: 16, min: 55, vol: 10000, end: null }
  const refeed = postWorkoutFuel(load, bodyKg)

  const logPreset = (p: (typeof WORKOUT_PRESETS)[number]) => {
    const now = Date.now()
    addWorkout({
      d: today,
      name: p.name,
      sets: p.sets,
      vol: p.vol,
      start: now - p.min * 60000,
      end: now,
      muscles: p.muscles,
    })
  }

  const logCustom = () => {
    const now = Date.now()
    const m = Math.max(10, Math.min(240, Number(mins) || 50))
    const s = Math.max(1, Math.min(60, Number(sets) || 14))
    addWorkout({
      d: today,
      name: customName.trim() || 'Gym Session',
      sets: s,
      vol: s * 580,
      start: now - m * 60000,
      end: now,
      muscles: ['Strength'],
    })
    setCustomName('')
  }

  return (
    <div className="space-y-3 pb-24">
      {/* Glycogen & Refeed Card */}
      <section
        className="og-card p-5 space-y-3"
        style={
          latestToday
            ? { borderColor: 'var(--og-acc-line)', boxShadow: '0 0 28px var(--og-acc-soft)' }
            : undefined
        }
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4" style={{ color: 'var(--og-orange)' }} />
            <h2 className="text-base font-bold">Glycogen &amp; Recovery Fuel</h2>
          </div>
          <span className="text-xs font-semibold" style={{ color: 'var(--og-label-2)' }}>
            {Math.round(bodyKg)} kg BW
          </span>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
          {latestToday
            ? `Based on today's ${latestToday.name} (${load.sets} work sets, ${Math.round(load.min)} min), aim for this post-workout refeed window:`
            : 'Log a workout below to trigger live post-workout carb, protein & sodium targets (estimated preview shown):'}
        </p>

        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
            <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
              Post-WO Carbs
            </div>
            <div className="text-2xl font-bold tabular-nums" style={{ color: '#ff9f0a' }}>
              {refeed.carbs}g
            </div>
          </div>
          <div className="p-3 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
            <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
              Post-WO Protein
            </div>
            <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--og-p1)' }}>
              {refeed.protein}g
            </div>
          </div>
          <div className="p-3 rounded-xl" style={{ background: 'var(--og-surface-2)' }}>
            <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
              Electrolytes Na+
            </div>
            <div className="text-2xl font-bold tabular-nums" style={{ color: 'var(--og-acc-2)' }}>
              {refeed.sodiumMg}mg
            </div>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex justify-between text-xs">
            <span style={{ color: 'var(--og-label-2)' }}>Today&apos;s carb progress</span>
            <b className="tabular-nums">
              {Math.round(tot[IDX.c])} / {goals.c} g
            </b>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--og-track)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, safePct(tot[IDX.c], goals.c))}%`,
                background: 'linear-gradient(90deg, #ff9f0a, #ffd479)',
              }}
            />
          </div>
        </div>

        <button
          onClick={() => onOpenSheet('smart')}
          className="w-full py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5"
          style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
        >
          <Plus className="w-4 h-4" /> Log post-workout meal
        </button>
      </section>

      {/* Quick Workout Logger */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Dumbbell className="w-4 h-4" style={{ color: 'var(--og-acc)' }} />
          <div>
            <h3 className="text-sm font-bold">Log a gym session</h3>
            <p className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
              Updates Coach Tips, NeuroFuel &amp; Refeed targets automatically
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {WORKOUT_PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => logPreset(p)}
              className="p-3 rounded-xl text-left transition active:scale-[0.98]"
              style={{ background: 'var(--og-surface-3)' }}
            >
              <div className="text-xs font-bold">{p.name}</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--og-label-2)' }}>
                {p.sets} sets · {p.min} min · {p.muscles.join(', ')}
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[1fr_64px_64px_auto] gap-2 pt-1">
          <input
            className="px-3 py-2 rounded-xl text-xs border bg-transparent"
            placeholder="Custom session name"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
          />
          <input
            className="px-2 py-2 rounded-xl text-xs border bg-transparent text-center tabular-nums"
            inputMode="numeric"
            value={sets}
            onChange={(e) => setSets(e.target.value)}
            aria-label="Work sets"
            placeholder="Sets"
          />
          <input
            className="px-2 py-2 rounded-xl text-xs border bg-transparent text-center tabular-nums"
            inputMode="numeric"
            value={mins}
            onChange={(e) => setMins(e.target.value)}
            aria-label="Minutes"
            placeholder="Min"
          />
          <button
            onClick={logCustom}
            className="px-3 py-2 rounded-xl text-xs font-bold"
            style={{ background: 'var(--og-acc-soft)' }}
          >
            Add
          </button>
        </div>

        {state.workouts.length > 0 && (
          <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--og-sep)' }}>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
              Recent sessions
            </div>
            {[...state.workouts].reverse().slice(0, 5).map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-2 text-xs py-1">
                <div>
                  <div className="font-semibold">{w.name}</div>
                  <div style={{ color: 'var(--og-label-2)' }}>
                    {w.d} · {w.sets} sets · {Math.round(w.vol)} kg vol
                  </div>
                </div>
                <button
                  onClick={() => removeWorkout(w.id)}
                  aria-label="Delete workout"
                  className="p-1.5 opacity-60 hover:opacity-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
