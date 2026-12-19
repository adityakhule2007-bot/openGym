import { describe, it, expect } from 'vitest'
import { buildDailyBrief } from './daily-brief.js'
import { atOf, entryFromMacros } from './nutrition/engine.js'

describe('Daily Brief', () => {
  it('builds plan-aware checklist items for workout, macros, water, and sleep', () => {
    const today = '2026-12-19'
    const S = {
      routines: [{ id: 'r1', name: 'Push Day', ex: [{ id: '1' }] }],
      week: { 6: ['r1'] }, // Saturday
      dayPlan: {},
      workouts: [],
    }
    const entries = [entryFromMacros('Chicken', 600, 80, 20, 15, atOf(today, '13:00'), 'e1')]
    const water = [{ id: 'w1', at: atOf(today, '10:00'), ml: 1500 }]
    const sleepLog = [{ day: today, hours: 7.5, quality: 'good' }]
    const brief = buildDailyBrief({ S, today, entries, water, goals: { kcal: 2400, p: 150, c: 250, f: 70, water: 3000 }, sleepLog, checked: {} })
    expect(brief.tasks.some(t => t.id === 'workout' || t.id === 'recovery')).toBe(true)
    expect(brief.tasks.find(t => t.id === 'protein').done).toBe(false)
    expect(brief.tasks.find(t => t.id === 'sleep').done).toBe(true)
    expect(brief.totalCount).toBe(5)
  })
  it('respects manual tick overrides', () => {
    const today = '2026-12-19'
    const brief = buildDailyBrief({ S: { routines: [], week: {}, dayPlan: {}, workouts: [] }, today, checked: { recovery: true, water: true } })
    expect(brief.tasks.find(t => t.id === 'recovery').done).toBe(true)
    expect(brief.tasks.find(t => t.id === 'water').done).toBe(true)
  })
})
