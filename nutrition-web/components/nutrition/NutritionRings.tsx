'use client'

import React from 'react'
import { safePct } from '@/lib/nutrition/engine'

interface MacroRing {
  key: 'p' | 'c' | 'f'
  label: string
  value: number
  goal: number
  color1: string
  color2: string
}

interface NutritionRingsProps {
  kcal: number
  kcalGoal: number
  protein: number
  proteinGoal: number
  carbs: number
  carbsGoal: number
  fat: number
  fatGoal: number
}

export function NutritionRings({
  kcal,
  kcalGoal,
  protein,
  proteinGoal,
  carbs,
  carbsGoal,
  fat,
  fatGoal,
}: NutritionRingsProps) {
  const remaining = Math.round(kcalGoal - kcal)
  const isOver = remaining < 0
  const kcalFrac = Math.min(1, safePct(kcal, kcalGoal) / 100)

  const macros: MacroRing[] = [
    { key: 'p', label: 'Protein', value: protein, goal: proteinGoal, color1: 'var(--og-p1)', color2: 'var(--og-p2)' },
    { key: 'c', label: 'Carbs', value: carbs, goal: carbsGoal, color1: 'var(--og-c1)', color2: 'var(--og-c2)' },
    { key: 'f', label: 'Fat', value: fat, goal: fatGoal, color1: 'var(--og-f1)', color2: 'var(--og-f2)' },
  ]

  const radii = [108, 92, 76]
  const strokeW = 10
  const cx = 130
  const cy = 130

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-full max-w-[248px] aspect-square isolate">
        <div
          className="absolute inset-[14%] -z-10 rounded-full blur-2xl opacity-75 pointer-events-none"
          style={{ background: 'radial-gradient(circle, var(--og-acc-soft), transparent 72%)' }}
        />
        <svg viewBox="0 0 260 260" className="w-full h-full overflow-visible" role="img" aria-label={`Calories ${Math.round(kcal)} of ${kcalGoal}`}>
          <defs>
            <linearGradient id="og-grad-p" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--og-p1)" />
              <stop offset="100%" stopColor="var(--og-p2)" />
            </linearGradient>
            <linearGradient id="og-grad-c" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--og-c1)" />
              <stop offset="100%" stopColor="var(--og-c2)" />
            </linearGradient>
            <linearGradient id="og-grad-f" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--og-f1)" />
              <stop offset="100%" stopColor="var(--og-f2)" />
            </linearGradient>
          </defs>

          {/* Outer calorie progress thin halo */}
          {(() => {
            const r = 121
            const circ = 2 * Math.PI * r
            return (
              <g transform={`rotate(-90 ${cx} ${cy})`}>
                <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--og-track)" strokeWidth="4" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={isOver ? 'var(--og-red)' : 'var(--og-acc)'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={`${circ * kcalFrac} ${circ}`}
                  className="transition-all duration-700 ease-out"
                  style={{ filter: 'drop-shadow(0 0 6px var(--og-acc-soft))' }}
                />
              </g>
            )
          })()}

          {/* Concentric macro rings */}
          {macros.map((m, i) => {
            const r = radii[i]
            const circ = 2 * Math.PI * r
            const pct = safePct(m.value, m.goal) / 100
            const frac = Math.min(1, pct)
            const overLap = pct > 1 ? Math.min(0.95, pct - 1) : 0
            return (
              <g key={m.key} transform={`rotate(-90 ${cx} ${cy})`}>
                <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--og-track)" strokeWidth={strokeW} />
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={`url(#og-grad-${m.key})`}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                  strokeDasharray={`${circ * frac} ${circ}`}
                  className="transition-all duration-700 ease-out"
                  style={{ filter: `drop-shadow(0 0 6px ${m.color1}55)` }}
                />
                {overLap > 0.02 && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill="none"
                    stroke={m.color2}
                    strokeWidth={strokeW - 3}
                    strokeLinecap="round"
                    strokeDasharray={`${circ * overLap} ${circ}`}
                    className="transition-all duration-700 ease-out"
                  />
                )}
              </g>
            )
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
          <span
            className="text-4xl font-bold tracking-tight tabular-nums leading-none"
            style={{ color: isOver ? 'var(--og-red)' : 'var(--og-label)' }}
          >
            {Math.abs(remaining)}
          </span>
          <span className="text-xs mt-1.5 font-medium" style={{ color: 'var(--og-label-2)' }}>
            {isOver ? 'kcal over' : 'kcal left'}
          </span>
        </div>
      </div>

      {/* Macro legend */}
      <div className="grid grid-cols-3 gap-2 w-full">
        {macros.map((m) => {
          const pct = Math.round(safePct(m.value, m.goal))
          return (
            <div key={m.key} className="flex items-start justify-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0"
                style={{ background: `linear-gradient(135deg, ${m.color1}, ${m.color2})` }}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-medium" style={{ color: 'var(--og-label-2)' }}>
                  {m.label}
                </div>
                <div className="text-base font-bold tabular-nums leading-tight">
                  {Math.round(m.value)}
                  <span className="text-[11px] font-normal ml-0.5" style={{ color: 'var(--og-label-2)' }}>
                    /{m.goal}g
                  </span>
                </div>
                <div className="text-[11px] tabular-nums" style={{ color: 'var(--og-label-3)' }}>
                  {pct}%
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
