// Multi-entry sleep tracking helpers (pure functions).
// Handles 24-hour HH:MM start & end times including sleep that crosses midnight (e.g. 23:30 -> 07:00 = 450 min).
// Backward-compatible with legacy records `{ day, hours, quality }` (no `entries` array).

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

export function isValidHHMM(s) {
  return HHMM_RE.test(String(s || '').trim())
}

export function hhmmToMinutes(s) {
  if (!isValidHHMM(s)) return null
  const [h, m] = String(s).trim().split(':').map(Number)
  return h * 60 + m
}

/**
 * Duration in minutes from `start` to `end` in 00:00–23:59 format.
 * Handles crossing midnight automatically (e.g. 23:00 -> 07:00 = 480 min).
 * Equal start and end (e.g. 00:00 -> 00:00) yields 0 min.
 */
export function sleepDurationMinutes(start, end) {
  const s = hhmmToMinutes(start)
  const e = hhmmToMinutes(end)
  if (s === null || e === null) return 0
  if (e === s) return 0
  return e > s ? e - s : (24 * 60 - s) + e
}

export function fmtSleepDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function entriesTotalMinutes(entries) {
  return (Array.isArray(entries) ? entries : []).reduce((sum, e) => {
    const mins = typeof e.minutes === 'number' && Number.isFinite(e.minutes)
      ? e.minutes
      : sleepDurationMinutes(e.start, e.end)
    return sum + Math.max(0, mins)
  }, 0)
}

/**
 * Returns the normalized sleep day summary for `day`:
 * `{ day, entries, totalMinutes, hours, quality }`.
 */
export function sleepForDay(sleepLog, day) {
  const rec = (Array.isArray(sleepLog) ? sleepLog : []).find(x => x.day === day)
  if (!rec) return { day, entries: [], totalMinutes: 0, hours: 0, quality: 'unknown' }
  const entries = Array.isArray(rec.entries) ? rec.entries : []
  const totalMinutes = entries.length > 0
    ? entriesTotalMinutes(entries)
    : Math.max(0, Math.round((Number(rec.hours) || 0) * 60))
  return {
    day,
    entries,
    totalMinutes,
    hours: Math.round((totalMinutes / 60) * 100) / 100,
    quality: rec.quality || 'unknown',
  }
}

export function buildSleepDayRecord(day, entries, quality = 'unknown') {
  const clean = (Array.isArray(entries) ? entries : [])
    .filter(e => e && isValidHHMM(e.start) && isValidHHMM(e.end))
    .map(e => ({
      id: e.id || Math.random().toString(36).slice(2, 10),
      start: String(e.start).trim(),
      end: String(e.end).trim(),
      minutes: sleepDurationMinutes(e.start, e.end),
      quality: e.quality || quality || 'unknown',
    }))
    .filter(e => e.minutes > 0)
  const totalMinutes = entriesTotalMinutes(clean)
  const hours = Math.round((totalMinutes / 60) * 100) / 100
  return { day, hours, quality: quality || 'unknown', entries: clean }
}
