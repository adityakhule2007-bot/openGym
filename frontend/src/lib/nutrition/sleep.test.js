import { describe, it, expect } from 'vitest'
import { sleepDurationMinutes, fmtSleepDuration, buildSleepDayRecord, sleepForDay } from './sleep.js'

describe('sleep tracking', () => {
  it('computes durations including midnight crossover', () => {
    expect(sleepDurationMinutes('23:30', '07:00')).toBe(450)
    expect(sleepDurationMinutes('14:00', '14:45')).toBe(45)
    expect(sleepDurationMinutes('00:00', '00:00')).toBe(0)
    expect(sleepDurationMinutes('01:15', '08:00')).toBe(405)
  })
  it('formats durations cleanly', () => {
    expect(fmtSleepDuration(450)).toBe('7h 30m')
    expect(fmtSleepDuration(480)).toBe('8h')
    expect(fmtSleepDuration(45)).toBe('45m')
  })
  it('supports multiple sleep entries per day and sums totals', () => {
    const rec = buildSleepDayRecord('2026-12-19', [
      { start: '23:00', end: '06:30' },
      { start: '14:00', end: '14:45' },
    ], 'good')
    expect(rec.entries).toHaveLength(2)
    expect(rec.hours).toBeCloseTo(8.25, 2)
    expect(sleepForDay([rec], '2026-12-19').totalMinutes).toBe(495)
  })
  it('remains backward-compatible with legacy single-number records', () => {
    const summary = sleepForDay([{ day: '2026-12-18', hours: 7.5, quality: 'average' }], '2026-12-18')
    expect(summary.totalMinutes).toBe(450)
    expect(summary.entries).toHaveLength(0)
    expect(summary.quality).toBe('average')
  })
})
