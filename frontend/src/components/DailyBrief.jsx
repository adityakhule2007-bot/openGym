import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useNutrition } from '../lib/nutrition/store.js'
import { todayISO } from '../lib/format.js'
import { addDaysIso } from '../lib/nutrition/meet.js'
import {
  POWERLIFTING_TEMPLATE,
  buildDailyBrief,
  formatGoalDetail,
  loadBriefChecks,
  loadImportedPlans,
  mergeImportedPlans,
  parseGoalsImport,
  saveBriefChecks,
  saveImportedPlans,
} from '../lib/daily-brief.js'
import { hapticGoalTick, hapticTap, hapticSave, hapticError } from '../lib/haptics-v2.js'
import Icon from './Icon.jsx'

function ImportGoalsModal({ existingPlans, onSave, onClose }) {
  const fileRef = useRef(null)
  const [raw, setRaw] = useState('')
  const [preview, setPreview] = useState(null) // { ok: true, byDate, count, dates }
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [conflictMode, setConflictMode] = useState('replace')

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  const conflicts = preview ? preview.dates.filter(d => (existingPlans[d] || []).length > 0) : []

  const runValidate = text => {
    const res = parseGoalsImport(text)
    if (!res.ok) {
      setPreview(null)
      setError(res.error)
      hapticError()
      return
    }
    setError('')
    setPreview(res)
    hapticTap()
  }

  const onFile = async ev => {
    const f = ev.target.files?.[0]
    ev.target.value = ''
    if (!f) return
    try {
      const txt = await f.text()
      setRaw(txt)
      runValidate(txt)
    } catch {
      setError('Could not read that file.')
      hapticError()
    }
  }

  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(POWERLIFTING_TEMPLATE)
      setCopied(true)
      hapticTap()
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setRaw(POWERLIFTING_TEMPLATE)
      hapticTap()
    }
  }

  return createPortal(
    <div className="og-msheet-scrim" onClick={onClose}>
      <div className="og-msheet og-import-sheet" role="dialog" aria-modal="true" aria-label="Import daily powerlifting goals" onClick={e => e.stopPropagation()}>
        <div className="og-msheet-grab" aria-hidden="true" />
        <div className="og-msheet-hd">
          <div>
            <small className="muted">Daily Brief (separate from AI Coach)</small>
            <h3>Import goals</h3>
          </div>
          <button className="iconbtn" onClick={onClose} aria-label="Close"><Icon name="xmark" /></button>
        </div>

        <div className="og-tpl-box">
          <div className="row between" style={{ marginBottom: 6 }}>
            <small className="muted"><b>JSON template</b></small>
            <button className="ng-chip ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={copyTemplate}>
              {copied ? 'Copied!' : 'Copy template'}
            </button>
          </div>
          <pre className="og-tpl-code">{POWERLIFTING_TEMPLATE}</pre>
        </div>

        <div className="ng-row" style={{ margin: '10px 0 8px' }}>
          <button className="ng-btn ghost" onClick={() => fileRef.current?.click()}>Upload JSON file</button>
          <input ref={fileRef} type="file" accept=".json,application/json,text/plain" hidden onChange={onFile} />
        </div>

        <textarea
          className="ng-in og-import-ta"
          rows={5}
          placeholder="Paste JSON array of daily goals here…"
          value={raw}
          onChange={e => { setRaw(e.target.value); setPreview(null); setError('') }}
        />

        {error && <p className="ng-err" style={{ margin: '8px 0 0' }}>{error}</p>}

        {!preview && (
          <button className="ng-btn" style={{ marginTop: 10 }} disabled={!raw.trim()} onClick={() => runValidate(raw)}>
            Preview import
          </button>
        )}

        {preview && (
          <div className="og-import-preview">
            <div className="ng-sec first">Preview · {preview.count} goal{preview.count === 1 ? '' : 's'} across {preview.dates.length} day{preview.dates.length === 1 ? '' : 's'}</div>
            {preview.dates.map(date => (
              <div key={date} className="og-imp-day">
                <b>{date}{conflicts.includes(date) ? ' (already has goals)' : ''}</b>
                {preview.byDate[date].map(g => (
                  <div key={g.id} className="small muted">{g.lift} — {formatGoalDetail(g)}</div>
                ))}
              </div>
            ))}

            {conflicts.length > 0 && (
              <div style={{ marginTop: 10 }}>
                <small className="muted">Some dates already have goals. How should we save them?</small>
                <div className="ng-seg" style={{ marginTop: 6 }}>
                  <button className={conflictMode === 'replace' ? 'on' : ''} onClick={() => setConflictMode('replace')}>Replace existing</button>
                  <button className={conflictMode === 'add' ? 'on' : ''} onClick={() => setConflictMode('add')}>Add to existing</button>
                </div>
              </div>
            )}

            <div className="ng-row" style={{ marginTop: 10 }}>
              <button className="ng-btn ghost" onClick={() => setPreview(null)}>Back</button>
              <button className="ng-btn" onClick={() => { hapticSave(); onSave(preview.byDate, conflictMode) }}>Save goals</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}

// Daily Brief: plan-driven checklist + imported powerlifting goals with date browser.
export default function DailyBrief() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const entries = useNutrition(s => s.entries)
  const water = useNutrition(s => s.water)
  const goals = useNutrition(s => s.goals)
  const sleepLog = useNutrition(s => s.sleep)

  const today = todayISO()
  const [viewDay, setViewDay] = useState(today)
  const [checked, setChecked] = useState(() => loadBriefChecks(today))
  const [importedPlans, setImportedPlans] = useState(loadImportedPlans)
  const [importOpen, setImportOpen] = useState(false)

  useEffect(() => {
    setChecked(loadBriefChecks(today))
  }, [today])

  const brief = useMemo(
    () => buildDailyBrief({ S, today: viewDay, entries, water, goals, sleepLog, checked: viewDay === today ? checked : {}, importedPlans }),
    [S, viewDay, today, entries, water, goals, sleepLog, checked, importedPlans]
  )

  const toggleTask = task => {
    if (viewDay !== today) return
    const next = { ...checked, [task.id]: !task.done }
    setChecked(next)
    saveBriefChecks(today, next)
    if (!task.done) hapticGoalTick(); else hapticTap()
  }

  const handleSaveImport = (byDate, mode) => {
    const merged = mergeImportedPlans(importedPlans, byDate, mode)
    setImportedPlans(merged)
    saveImportedPlans(merged)
    setImportOpen(false)
  }

  const dayLabel = viewDay === today ? 'Today' : viewDay

  return <section className="card og-brief" aria-label="Daily Brief">
    <div className="og-brief-hd">
      <div>
        <div className="og-brief-kicker">Daily Brief</div>
        <h2>{dayLabel === 'Today' ? 'Today’s goals' : dayLabel}</h2>
      </div>
      <div className="ng-row" style={{ gap: 6 }}>
        <button className="ng-chip ghost" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => { hapticTap(); setImportOpen(true) }}>
          Import goals
        </button>
        <span className="og-brief-count">{brief.completedCount}/{brief.totalCount}</span>
      </div>
    </div>

    <div className="og-brief-datenav">
      <button className="iconbtn" style={{ width: 28, height: 28 }} onClick={() => { hapticTap(); setViewDay(addDaysIso(viewDay, -1)) }} aria-label="Previous date">
        <Icon name="chevronLeft" style={{ fontSize: 14 }} />
      </button>
      <span className="small muted">{dayLabel}</span>
      <button className="iconbtn" style={{ width: 28, height: 28 }} onClick={() => { hapticTap(); setViewDay(addDaysIso(viewDay, 1)) }} aria-label="Next date">
        <Icon name="chevronRight" style={{ fontSize: 14 }} />
      </button>
      {viewDay !== today && (
        <button className="ng-chip ghost" style={{ padding: '2px 8px', fontSize: 11, marginInlineStart: 'auto' }} onClick={() => setViewDay(today)}>
          Today
        </button>
      )}
    </div>

    <div className="og-brief-bar" role="progressbar" aria-valuenow={Math.round(brief.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: Math.round(brief.progress * 100) + '%' }} />
    </div>

    <div className="og-brief-list">
      {brief.tasks.map(task => (
        <div className={'og-brief-item' + (task.done ? ' done' : '')} key={task.id}>
          <button
            className={'og-brief-check' + (task.done ? ' on' : '')}
            disabled={viewDay !== today}
            onClick={() => toggleTask(task)}
            aria-pressed={task.done}
            aria-label={task.done ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`}
          >
            {task.done && <Icon name="check" style={{ fontSize: 13 }} />}
          </button>
          <button className="og-brief-body" onClick={() => { hapticTap(); nav(task.route) }}>
            <span className="og-brief-ttl">{task.title}</span>
            <small>{task.category} · {task.detail}</small>
          </button>
          <Icon name="chevronRight" className="chev" style={{ fontSize: 14 }} />
        </div>
      ))}
    </div>

    {importOpen && <ImportGoalsModal existingPlans={importedPlans} onSave={handleSaveImport} onClose={() => setImportOpen(false)} />}
  </section>
}
