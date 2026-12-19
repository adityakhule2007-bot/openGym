import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useNutrition } from '../lib/nutrition/store.js'
import { todayISO } from '../lib/format.js'
import { buildDailyBrief, loadBriefChecks, saveBriefChecks } from '../lib/daily-brief.js'
import { tap, ok } from '../lib/nutrition/haptics.js'
import Icon from './Icon.jsx'

// Daily Brief: Home screen checklist following the user's current plan (workouts, meals, targets, sleep).
// Separate from AI Coach and NeuroFuel; completion state resets daily.
export default function DailyBrief() {
  const nav = useNavigate()
  const S = useStore(s => s.S)
  const entries = useNutrition(s => s.entries)
  const water = useNutrition(s => s.water)
  const goals = useNutrition(s => s.goals)
  const sleepLog = useNutrition(s => s.sleep)

  const today = todayISO()
  const [checked, setChecked] = useState(() => loadBriefChecks(today))

  // Reset if app stays open across midnight.
  useEffect(() => {
    setChecked(loadBriefChecks(today))
  }, [today])

  const brief = useMemo(
    () => buildDailyBrief({ S, today, entries, water, goals, sleepLog, checked }),
    [S, today, entries, water, goals, sleepLog, checked]
  )

  const toggleTask = task => {
    const next = { ...checked, [task.id]: !task.done }
    setChecked(next)
    saveBriefChecks(today, next)
    if (!task.done) ok(); else tap()
  }

  return <section className="card og-brief" aria-label="Daily Brief">
    <div className="og-brief-hd">
      <div>
        <div className="og-brief-kicker">Daily Brief</div>
        <h2>Today’s checklist</h2>
      </div>
      <span className="og-brief-count">{brief.completedCount}/{brief.totalCount}</span>
    </div>

    <div className="og-brief-bar" role="progressbar" aria-valuenow={Math.round(brief.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: Math.round(brief.progress * 100) + '%' }} />
    </div>

    <div className="og-brief-list">
      {brief.tasks.map(task => (
        <div className={'og-brief-item' + (task.done ? ' done' : '')} key={task.id}>
          <button
            className={'og-brief-check' + (task.done ? ' on' : '')}
            onClick={() => toggleTask(task)}
            aria-pressed={task.done}
            aria-label={task.done ? `Mark ${task.title} incomplete` : `Mark ${task.title} complete`}
          >
            {task.done && <Icon name="check" style={{ fontSize: 13 }} />}
          </button>
          <button className="og-brief-body" onClick={() => { tap(); nav(task.route) }}>
            <span className="og-brief-ttl">{task.title}</span>
            <small>{task.category} · {task.detail}</small>
          </button>
          <Icon name="chevronRight" className="chev" style={{ fontSize: 14 }} />
        </div>
      ))}
    </div>
  </section>
}
