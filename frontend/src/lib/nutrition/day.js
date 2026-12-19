// Everything the Nutrition screen derives for one day: that day's entries and totals, the targets in force
// (meet-week plan or usual goals), training context and coaching tips. One interface, so the shell holds only UI state.
import { useMemo } from 'react'
import { useStore } from '../../store/useStore.js'
import { effectiveRoutines } from '../history.js'
import { todayISO } from '../format.js'
import { useNutrition, targetForDay } from './store.js'
import { dayKey, dayTotals, coachTips } from './engine.js'
import { daysUntil, meetPlan } from './meet.js'

export const bodyKgOf = S => {
  const bw = S.bodyweight?.length ? Number(S.bodyweight[S.bodyweight.length - 1].w) : 0
  return bw > 0 ? (S.unit === 'lb' ? bw * 0.4536 : bw) : 75
}

export function useDay(day) {
  const S = useStore(s => s.S)
  const entries = useNutrition(s => s.entries)
  const water = useNutrition(s => s.water)
  const goals = useNutrition(s => s.goals)
  const goalHistory = useNutrition(s => s.goalHistory)
  const meet = useNutrition(s => s.meet)
  const isToday = day === todayISO()
  const dayGoals = useMemo(() => (isToday ? goals : targetForDay(goalHistory, day, goals)), [isToday, goalHistory, day, goals])
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const bodyKg = bodyKgOf(S)

  const dayEntries = useMemo(() => entries.filter(e => dayKey(e.at) === day).sort((a, b) => a.at - b.at), [entries, day])
  const dayWater = useMemo(() => water.filter(w => dayKey(w.at) === day).reduce((a, w) => a + w.ml, 0), [water, day])
  const tot = useMemo(() => dayTotals(dayEntries), [dayEntries])
  const hasPlan = useMemo(() => effectiveRoutines(S, day).some(r => r.ex.length), [S, day])
  const trained = useMemo(() => S.workouts.some(w => w.d === day), [S.workouts, day])
  const plannedToday = isToday && !trained && hasPlan
  const trainingDay = trained || hasPlan

  const daysTo = meet ? daysUntil(meet.date, day) : null
  const plan = useMemo(() => (meet && daysTo >= -1 && daysTo <= 14 ? meetPlan({ days: daysTo, bodyKg, goals: dayGoals, level: meet.level, firstLift: meet.first }) : null), [meet, daysTo, bodyKg, dayGoals])
  const using = !!(plan && meet.use && plan.days >= 0 && plan.targets.changed)
  const eg = useMemo(() => (using ? { ...dayGoals, kcal: plan.targets.kcal, p: plan.targets.p, c: plan.targets.c, f: plan.targets.f } : dayGoals), [using, plan, dayGoals])
  const tips = useMemo(() => (isToday ? coachTips({ entries: dayEntries, waterMl: dayWater, goals: eg, workouts: S.workouts, unit, bodyKg, plannedToday }) : []),
    [isToday, dayEntries, dayWater, eg, S.workouts, unit, bodyKg, plannedToday])

  return { S, isToday, dayEntries, dayWater, tot, bodyKg, plannedToday, trainingDay, plan, using, eg, tips }
}
