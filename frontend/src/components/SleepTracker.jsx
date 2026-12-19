import { useState } from 'react'
import Icon from './Icon.jsx'
import { useNutrition } from '../lib/nutrition/store.js'
import { todayISO } from '../lib/format.js'
import {
  fmtSleepDuration,
  isValidHHMM,
  sleepDurationMinutes,
  sleepForDay,
} from '../lib/nutrition/sleep.js'
import { ok, tap, warn } from '../lib/nutrition/haptics.js'

const QUALITIES = [
  ['unknown', 'Not rated'],
  ['poor', 'Poor'],
  ['average', 'Average'],
  ['good', 'Good'],
]

// Multi-entry sleep tracker: 00:00–23:59 start/end times, crosses midnight seamlessly,
// multiple entries per day (night sleep + nap + "Add more sleep"), daily total readout.
export default function SleepTracker({ day = todayISO() }) {
  const sleepLog = useNutrition(s => s.sleep)
  const addSleepEntry = useNutrition(s => s.addSleepEntry)
  const removeSleepEntry = useNutrition(s => s.removeSleepEntry)

  const summary = sleepForDay(sleepLog, day)
  const [start, setStart] = useState(summary.entries.length ? '14:00' : '23:00')
  const [end, setEnd] = useState(summary.entries.length ? '14:30' : '07:00')
  const [quality, setQuality] = useState(summary.quality || 'good')
  const [adding, setAdding] = useState(summary.entries.length === 0)
  const [err, setErr] = useState('')

  const previewMins = isValidHHMM(start) && isValidHHMM(end) ? sleepDurationMinutes(start, end) : 0
  const crossesMidnight = isValidHHMM(start) && isValidHHMM(end) && end < start

  const submit = () => {
    setErr('')
    if (!isValidHHMM(start) || !isValidHHMM(end)) {
      setErr('Enter valid times in HH:MM (00:00–23:59) format.')
      warn(); return
    }
    if (previewMins <= 0) {
      setErr('Start and end times must differ.')
      warn(); return
    }
    addSleepEntry(day, { start, end, quality })
    ok()
    setAdding(false)
    setStart('14:00')
    setEnd('14:30')
  }

  return <div className="og-sleep">
    <div className="nf-heading">
      <div><small>SLEEP TRACKING</small><h3>Sleep log</h3></div>
      <span className="nf-pill">{summary.totalMinutes > 0 ? `Total ${fmtSleepDuration(summary.totalMinutes)}` : 'Not logged'}</span>
    </div>

    {summary.entries.length > 0 && <div className="og-sleep-list">
      {summary.entries.map((e, i) => (
        <div className="og-sleep-row" key={e.id}>
          <div>
            <b>{i === 0 ? 'Sleep' : `Nap / Sleep ${i + 1}`}</b>
            <small>{e.start} → {e.end}{e.end < e.start ? ' (+1d)' : ''}</small>
          </div>
          <div className="ng-row">
            <span className="tag">{fmtSleepDuration(e.minutes)}</span>
            <button className="iconbtn" onClick={() => { tap(); removeSleepEntry(day, e.id) }} aria-label="Remove sleep entry"><Icon name="xmark" /></button>
          </div>
        </div>
      ))}
    </div>}

    {summary.entries.length === 0 && summary.totalMinutes > 0 && (
      <p className="nf-note">Logged legacy sleep total: {fmtSleepDuration(summary.totalMinutes)} ({summary.hours.toFixed(1)} h). Add start/end times below to track detailed sessions.</p>
    )}

    {adding ? <div className="ng-form" style={{ marginTop: 10 }}>
      <div className="ng-grid2">
        <label className="ng-f">
          <span>Start (24h)</span>
          <input className="ng-in" type="time" value={start} onChange={e => setStart(e.target.value)} aria-label="Sleep start time" />
        </label>
        <label className="ng-f">
          <span>End (24h)</span>
          <input className="ng-in" type="time" value={end} onChange={e => setEnd(e.target.value)} aria-label="Sleep end time" />
        </label>
      </div>
      <div className="row between small muted">
        <span>Duration: <b>{previewMins > 0 ? fmtSleepDuration(previewMins) : '—'}</b>{crossesMidnight && previewMins > 0 ? ' (crosses midnight)' : ''}</span>
      </div>
      <label className="ng-f">
        <span>Quality</span>
        <select className="ng-in" value={quality} onChange={e => setQuality(e.target.value)}>
          {QUALITIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      {err && <p className="ng-err" style={{ margin: 0 }}>{err}</p>}
      <div className="ng-row">
        {summary.entries.length > 0 && <button className="ng-btn ghost" onClick={() => { tap(); setAdding(false); setErr('') }}>Cancel</button>}
        <button className="ng-btn" onClick={submit}>Save sleep</button>
      </div>
    </div> : (
      <button className="ng-btn ghost" style={{ marginTop: 10 }} onClick={() => { tap(); setAdding(true) }}>+ Add more sleep</button>
    )}
  </div>
}
