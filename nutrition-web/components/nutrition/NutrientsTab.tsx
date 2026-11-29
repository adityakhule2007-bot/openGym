'use client'

import React, { useMemo, useState } from 'react'
import { GNAME, IDX, META, ORDER, dayKey, dayTotals, fmtNum, safePct } from '@/lib/nutrition/engine'
import { useNutrition } from '@/lib/nutrition/store'

export function NutrientsTab({ day }: { day: string }) {
  const { state } = useNutrition()
  const [filter, setFilter] = useState<'all' | 'low' | 'limits'>('all')

  const tot = useMemo(() => {
    const de = state.entries.filter((e) => dayKey(e.at) === day)
    return dayTotals(de)
  }, [state.entries, day])

  return (
    <div className="space-y-3 pb-24">
      <div className="flex justify-center">
        <div className="flex p-1 rounded-full text-xs font-semibold" style={{ background: 'var(--og-surface-3)' }}>
          {(
            [
              ['all', 'All 29'],
              ['low', 'Low (<50%)'],
              ['limits', 'Upper limits'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className="px-3.5 py-1.5 rounded-full transition"
              style={filter === k ? { background: 'var(--og-surface-2)', color: 'var(--og-label)' } : { color: 'var(--og-label-2)' }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {(['vit', 'min', 'oth'] as const).map((g) => {
        const items = ORDER[g].filter((k) => {
          const m = META[k]
          const v = tot[IDX[k]] || 0
          if (filter === 'limits') return !!m.lim
          if (filter === 'low') return !m.lim && safePct(v, m.t) < 50
          return true
        })
        if (!items.length) return null
        return (
          <section key={g} className="og-card p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
              {GNAME[g]}
            </h3>
            <div className="space-y-3">
              {items.map((k) => {
                const m = META[k]
                const v = tot[IDX[k]] || 0
                const pct = safePct(v, m.t)
                const isOver = !!m.lim && v > m.t
                return (
                  <div key={k} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        {m.l}
                        {m.lim ? (
                          <span className="ml-1 text-[10px] opacity-65">(limit)</span>
                        ) : null}
                      </span>
                      <span className="tabular-nums font-semibold">
                        {fmtNum(v)}{' '}
                        <span className="font-normal" style={{ color: 'var(--og-label-2)' }}>
                          / {m.t} {m.u}
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--og-track)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, pct)}%`,
                          background: isOver ? 'var(--og-red)' : 'var(--og-acc)',
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}

      <p className="text-xs px-1 leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
        Targets are general adult reference values. Packaged-food labels often list only a subset of micronutrients, and
        sodium reflects logged food content (excluding added table salt).
      </p>
    </div>
  )
}
