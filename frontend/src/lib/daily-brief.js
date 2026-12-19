// Daily Brief: plan-driven daily checklist on the Home screen.
// Intentionally independent of AI Coach (CoachChat) and NeuroFuel — its own logic, storage key,
// and daily-reset completion state (`opengym:daily-brief:v1`).
import { effectiveRoutines } from './history.js'
import { dayKey, dayTotals, IDX } from './nutrition/engine.js'
import { sleepForDay, fmtSleepDuration } from './nutrition/sleep.js'

const STORAGE_KEY = 'opengym:daily-brief:v1'

export function loadBriefChecks(today) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    // Auto-reset completion state each new day.
    if (parsed && parsed.day === today && parsed.checked && typeof parsed.checked === 'object') {
      return parsed.checked
    }
  } catch { /* ignore */ }
  return {}
}

export function saveBriefChecks(today, checked) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ day: today, checked }))
  } catch { /* ignore */ }
}

/**
 * Build today's actionable checklist from the user's current plan:
 * workouts, meals/macros, hydration, sleep, and daily targets.
 */
export function buildDailyBrief({ S, today, entries = [], water = [], goals = {}, sleepLog = [], checked = {} }) {
  const tasks = []

  // 1. Workout / Recovery
  const planned = S ? effectiveRoutines(S, today) : []
  const workoutDone = S ? (S.workouts || []).some(w => w.d === today) : false
  if (planned.length > 0) {
    const name = planned.map(r => r.name).join(' + ')
    tasks.push({
      id: 'workout',
      category: 'Training',
      title: `Train: ${name}`,
      detail: workoutDone ? 'Logged today' : 'Scheduled in your plan',
      done: Boolean(checked.workout ?? workoutDone),
      autoDone: workoutDone,
      route: '/workout',
    })
  } else {
    tasks.push({
      id: 'recovery',
      category: 'Training',
      title: 'Rest & light recovery',
      detail: 'Walk, stretch or mobility work',
      done: Boolean(checked.recovery ?? false),
      autoDone: false,
      route: '/muscles',
    })
  }

  // 2. Nutrition & macro targets
  const dayEntries = entries.filter(e => dayKey(e.at) === today)
  const tot = dayTotals(dayEntries)
  const kcalGoal = Math.round(goals.kcal || 2400)
  const pGoal = Math.round(goals.p || 150)
  const cGoal = Math.round(goals.c || 280)
  const fGoal = Math.round(goals.f || 70)
  const wGoal = Math.round(goals.water || 3000)

  const proteinHit = tot[IDX.p] >= pGoal
  tasks.push({
    id: 'protein',
    category: 'Nutrition',
    title: `Hit protein target (${Math.round(tot[IDX.p])} / ${pGoal} g)`,
    detail: proteinHit ? 'Target met' : `${Math.max(0, Math.round(pGoal - tot[IDX.p]))} g remaining`,
    done: Boolean(checked.protein ?? proteinHit),
    autoDone: proteinHit,
    route: '/nutrition',
  })

  const kcalHit = tot[IDX.k] >= kcalGoal * 0.9 && tot[IDX.k] <= kcalGoal * 1.1
  tasks.push({
    id: 'meals',
    category: 'Nutrition',
    title: `Log meals (${Math.round(tot[IDX.k])} / ${kcalGoal} kcal)`,
    detail: `C ${Math.round(tot[IDX.c])}/${cGoal} g · F ${Math.round(tot[IDX.f])}/${fGoal} g`,
    done: Boolean(checked.meals ?? kcalHit),
    autoDone: kcalHit,
    route: '/nutrition',
  })

  const dayWater = water.filter(w => dayKey(w.at) === today).reduce((sum, w) => sum + (w.ml || 0), 0)
  const waterHit = dayWater >= wGoal
  tasks.push({
    id: 'water',
    category: 'Hydration',
    title: `Drink ${(wGoal / 1000).toFixed(1)} L water`,
    detail: `${(dayWater / 1000).toFixed(2)} L logged today`,
    done: Boolean(checked.water ?? waterHit),
    autoDone: waterHit,
    route: '/nutrition',
  })

  // 3. Sleep
  const sleep = sleepForDay(sleepLog, today)
  const sleepLogged = sleep.totalMinutes > 0
  tasks.push({
    id: 'sleep',
    category: 'Sleep',
    title: sleepLogged ? `Sleep logged (${fmtSleepDuration(sleep.totalMinutes)})` : 'Log sleep (start & end time)',
    detail: sleepLogged ? `${sleep.entries.length || 1} session${sleep.entries.length === 1 ? '' : 's'} recorded` : 'Aim for 7–9 hours',
    done: Boolean(checked.sleep ?? sleepLogged),
    autoDone: sleepLogged,
    route: '/nutrition',
  })

  const completedCount = tasks.filter(t => t.done).length
  return {
    day: today,
    tasks,
    completedCount,
    totalCount: tasks.length,
    progress: tasks.length ? completedCount / tasks.length : 0,
  }
}
