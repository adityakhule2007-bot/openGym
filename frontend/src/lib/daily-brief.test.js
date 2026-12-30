import { describe, it, expect } from 'vitest'
import { buildDailyBrief, parseGoalsImport, mergeImportedPlans, POWERLIFTING_TEMPLATE } from './daily-brief.js'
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
  it('parses valid powerlifting JSON template and rejects invalid items clearly', () => {
    const parsed = parseGoalsImport(POWERLIFTING_TEMPLATE)
    expect(parsed.ok).toBe(true)
    expect(parsed.count).toBe(3)
    expect(parsed.dates).toEqual(['2026-12-27', '2026-12-28'])
    const bad = parseGoalsImport('[{"date":"bad","lift":"Squat"}]')
    expect(bad.ok).toBe(false)
    expect(bad.error).toMatch(/YYYY-MM-DD/)
    const mergedAdd = mergeImportedPlans({ '2026-12-27': [{ id: 'old', lift: 'Old' }] }, parsed.byDate, 'add')
    expect(mergedAdd['2026-12-27']).toHaveLength(3)
    const mergedReplace = mergeImportedPlans({ '2026-12-27': [{ id: 'old', lift: 'Old' }] }, parsed.byDate, 'replace')
    expect(mergedReplace['2026-12-27']).toHaveLength(2)
  })
})
