// Daily Brief: plan-driven daily checklist + powerlifting goals importer (P1.6).
// Completely separate from AI Coach (CoachChat) and NeuroFuel.
// Completion state resets daily (`opengym:daily-brief:v1`); imported plans & history persist (`opengym:daily-brief-plans:v1`).
import { effectiveRoutines } from './history.js'
import { dayKey, dayTotals, IDX } from './nutrition/engine.js'
import { sleepForDay, fmtSleepDuration } from './nutrition/sleep.js'

const CHECKS_KEY = 'opengym:daily-brief:v1'
const PLANS_KEY = 'opengym:daily-brief-plans:v1'

export const POWERLIFTING_TEMPLATE = JSON.stringify([
  {
    date: '2026-12-27',
    lift: 'Competition Squat',
    sets: 4,
    reps: 3,
    weight: '140 kg',
    rpe: 8,
    notes: 'Pause bottom rep, brace hard',
  },
  {
    date: '2026-12-27',
    lift: 'Competition Bench Press',
    sets: 5,
    reps: 5,
    weight: '95 kg',
    rpe: 7.5,
    notes: 'Long pause on chest',
  },
  {
    date: '2026-12-28',
    lift: 'Deadlift',
    sets: 3,
    reps: 2,
    weight: '180 kg',
    rpe: 8.5,
    notes: 'Hook grip top set',
  },
], null, 2)

export function loadBriefChecks(today) {
  try {
    const raw = localStorage.getItem(CHECKS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (parsed && parsed.day === today && parsed.checked && typeof parsed.checked === 'object') {
      return parsed.checked
    }
  } catch { /* ignore */ }
  return {}
}

export function saveBriefChecks(today, checked) {
  try {
    localStorage.setItem(CHECKS_KEY, JSON.stringify({ day: today, checked }))
  } catch { /* ignore */ }
}

export function loadImportedPlans() {
  try {
    const raw = localStorage.getItem(PLANS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch { return {} }
}

export function saveImportedPlans(plans) {
  try {
    localStorage.setItem(PLANS_KEY, JSON.stringify(plans || {}))
  } catch { /* ignore */ }
}

/**
 * Parse and validate imported powerlifting goals from pasted JSON text or uploaded JSON file.
 * Supports `{ goals: [...] }`, `[ ... ]`, or a single object `{ date, lift, ... }`.
 * Returns `{ ok: true, byDate: { [YYYY-MM-DD]: Goal[] }, count }` or `{ ok: false, error }`.
 */
export function parseGoalsImport(text) {
  let raw
  try {
    raw = JSON.parse(String(text || '').trim())
  } catch {
    return { ok: false, error: 'Could not parse JSON. Check quotes, commas, and brackets against the template.' }
  }
  const arr = Array.isArray(raw) ? raw : (Array.isArray(raw?.goals) ? raw.goals : (raw && typeof raw === 'object' ? [raw] : null))
  if (!arr || !arr.length) {
    return { ok: false, error: 'No goals found. Provide an array of objects with date and lift/task fields.' }
  }
  const byDate = {}
  let count = 0
  for (let i = 0; i < arr.length; i++) {
    const g = arr[i]
    if (!g || typeof g !== 'object') return { ok: false, error: `Item #${i + 1} is not an object.` }
    const date = String(g.date || '').trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, error: `Item #${i + 1}: "date" must be YYYY-MM-DD (got "${date || 'empty'}").` }
    }
    const lift = String(g.lift || g.task || g.name || '').trim()
    if (!lift) {
      return { ok: false, error: `Item #${i + 1} (${date}): missing "lift" or "task" name.` }
    }
    const sets = g.sets !== undefined && g.sets !== '' ? Number(g.sets) : null
    const reps = g.reps !== undefined && g.reps !== '' ? String(g.reps).trim() : null
    const weight = g.weight !== undefined && g.weight !== '' ? String(g.weight).trim() : null
    const rpe = g.rpe !== undefined && g.rpe !== '' ? Number(g.rpe) : null
    const notes = g.notes ? String(g.notes).trim().slice(0, 200) : ''
    if (sets !== null && (!Number.isFinite(sets) || sets <= 0)) {
      return { ok: false, error: `Item #${i + 1} (${lift}): "sets" must be a positive number.` }
    }
    if (rpe !== null && (!Number.isFinite(rpe) || rpe < 1 || rpe > 10)) {
      return { ok: false, error: `Item #${i + 1} (${lift}): "rpe" must be between 1 and 10.` }
    }
    const entry = {
      id: `imp-${date}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      date, lift, sets, reps, weight, rpe, notes,
    }
    if (!byDate[date]) byDate[date] = []
    byDate[date].push(entry)
    count++
  }
  return { ok: true, byDate, count, dates: Object.keys(byDate).sort() }
}

export function mergeImportedPlans(existing, incomingByDate, mode = 'replace') {
  const next = { ...(existing || {}) }
  for (const [date, items] of Object.entries(incomingByDate)) {
    next[date] = mode === 'add' ? [...(next[date] || []), ...items] : [...items]
  }
  return next
}

export function formatGoalDetail(g) {
  const parts = []
  if (g.sets && g.reps) parts.push(`${g.sets}×${g.reps}`)
  else if (g.sets) parts.push(`${g.sets} sets`)
  else if (g.reps) parts.push(`${g.reps} reps`)
  if (g.weight) parts.push(`@ ${g.weight}`)
  if (g.rpe) parts.push(`RPE ${g.rpe}`)
  if (g.notes) parts.push(g.notes)
  return parts.join(' · ') || 'Daily goal'
}

export function buildDailyBrief({ S, today, entries = [], water = [], goals = {}, sleepLog = [], checked = {}, importedPlans = {} }) {
  const tasks = []

  // Imported powerlifting / custom goals for `today`
  const dayGoals = Array.isArray(importedPlans?.[today]) ? importedPlans[today] : []
  for (const g of dayGoals) {
    tasks.push({
      id: `goal:${g.id}`,
      category: 'Goal',
      title: g.lift,
      detail: formatGoalDetail(g),
      done: Boolean(checked[`goal:${g.id}`]),
      autoDone: false,
      route: '/workout',
    })
  }

  // Planned workout / Recovery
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
  } else if (!dayGoals.length) {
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

  // Nutrition & macro targets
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
    title: `Protein target (${Math.round(tot[IDX.p])} / ${pGoal} g)`,
    detail: proteinHit ? 'Target met' : `${Math.max(0, Math.round(pGoal - tot[IDX.p]))} g remaining`,
    done: Boolean(checked.protein ?? proteinHit),
    autoDone: proteinHit,
    route: '/nutrition',
  })

  const kcalHit = tot[IDX.k] >= kcalGoal * 0.9 && tot[IDX.k] <= kcalGoal * 1.1
  tasks.push({
    id: 'meals',
    category: 'Nutrition',
    title: `Calories (${Math.round(tot[IDX.k])} / ${kcalGoal} kcal)`,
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
    title: `Hydration (${(wGoal / 1000).toFixed(1)} L goal)`,
    detail: `${(dayWater / 1000).toFixed(2)} L logged today`,
    done: Boolean(checked.water ?? waterHit),
    autoDone: waterHit,
    route: '/nutrition',
  })

  const sleep = sleepForDay(sleepLog, today)
  const sleepLogged = sleep.totalMinutes > 0
  tasks.push({
    id: 'sleep',
    category: 'Sleep',
    title: sleepLogged ? `Sleep logged (${fmtSleepDuration(sleep.totalMinutes)})` : 'Log sleep (start & end)',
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
