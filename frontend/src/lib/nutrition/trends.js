// Per-day series for the charts: calories, macros, water and applicable daily targets for the last n days ending at endDay (YYYY-MM-DD).
import { dayKey, IDX } from './engine.js'
import { targetForDay } from './store.js'
import { sleepForDay } from './sleep.js'

export function dailySeries(entries, water, endDay, n = 7, goalHistory = [], fallbackGoals = null) {
  const [y, m, d] = endDay.split('-').map(Number)
  const days = []
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(y, m - 1, d - i)
    const key = dayKey(dt.getTime())
    const target = fallbackGoals ? targetForDay(goalHistory, key, fallbackGoals) : null
    days.push({
      day: key,
      wd: dt.toLocaleDateString(undefined, n <= 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' }),
      k: 0, p: 0, c: 0, f: 0, water: 0, logged: false,
      target,
    })
  }
  const at = Object.fromEntries(days.map(x => [x.day, x]))
  for (const e of entries) {
    const x = at[dayKey(e.at)]
    if (!x) continue
    x.k += e.v[IDX.k] || 0
    x.p += e.v[IDX.p] || 0
    x.c += e.v[IDX.c] || 0
    x.f += e.v[IDX.f] || 0
    x.logged = true
  }
  for (const w of water) {
    const x = at[dayKey(w.at)]
    if (x) x.water += w.ml
  }
  return days
}

export const averageOf = (days, key) => {
  const l = days.filter(x => x.logged)
  return l.length ? l.reduce((a, x) => a + x[key], 0) / l.length : 0
}

// Average hours slept over the nights that fall inside `days` (a dailySeries result); null when none were logged.
export function sleepAverage(sleep, days) {
  const inRange = new Set(days.map(x => x.day))
  const hoursList = []
  for (const d of inRange) {
    const summary = sleepForDay(sleep, d)
    if (summary.totalMinutes > 0) hoursList.push(summary.hours)
  }
  return hoursList.length ? hoursList.reduce((a, x) => a + x, 0) / hoursList.length : null
}
