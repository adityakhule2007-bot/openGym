'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Download, RotateCcw, Trophy, Upload } from 'lucide-react'
import { todayISO } from '@/lib/nutrition/engine'
import { ACCENT_PRESETS, DEFAULT_ACCENT, isHex } from '@/lib/nutrition/accent'
import { useNutrition } from '@/lib/nutrition/store'

const MEET_CHECKLIST = [
  'Confirm weigh-in and lifting flight schedule',
  'Keep familiar foods and easy-digesting carbs available',
  'Pack competition meals, electrolytes, and kit',
  'Record morning bodyweight consistently',
  'Avoid untested supplements or last-minute diet changes',
]

export function MeetTab() {
  const { state, setMeet } = useNutrition()
  const { meet, bodyweight, unit } = state

  const recent7 = bodyweight.slice(-7)
  const avg7 = recent7.length ? recent7.reduce((a, b) => a + b.w, 0) / recent7.length : null
  const latest = bodyweight.length ? bodyweight[bodyweight.length - 1] : null
  const daysToMeet = meet.date
    ? Math.ceil(
        (new Date(meet.date + 'T00:00:00').getTime() - new Date(todayISO() + 'T00:00:00').getTime()) / 86400000
      )
    : null

  return (
    <div className="space-y-3 pb-24">
      <section className="og-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4" style={{ color: '#ffd60a' }} />
          <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
            Competition Mode
          </span>
        </div>
        <h2 className="text-xl font-bold">{meet.enabled ? 'Meet week workspace' : 'Prepare for competition'}</h2>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
          A calm view for weigh-ins, meal consistency, and logistics. Does not prescribe dehydration or rapid weight cuts.
        </p>

        <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={meet.enabled}
            onChange={(e) => setMeet({ enabled: e.target.checked })}
            className="w-4 h-4"
          />
          Enable meet mode
        </label>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
              Competition date
            </span>
            <input
              type="date"
              value={meet.date || ''}
              onChange={(e) => setMeet({ date: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
              Weight class
            </span>
            <input
              placeholder="e.g. 74 kg"
              value={meet.weightClass || ''}
              onChange={(e) => setMeet({ weightClass: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            />
          </label>
        </div>

        {daysToMeet !== null && (
          <div className="pt-2 flex items-baseline gap-2.5">
            <span className="text-4xl font-bold tabular-nums tracking-tight">
              {daysToMeet < 0 ? 'Done' : daysToMeet === 0 ? 'Today' : daysToMeet}
            </span>
            <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
              {daysToMeet > 0 ? 'days remaining' : daysToMeet < 0 ? `${Math.abs(daysToMeet)} days ago` : 'Competition day'}
            </span>
          </div>
        )}
      </section>

      <section className="og-card p-4 space-y-3">
        <h3 className="text-sm font-bold">Meet-week checklist</h3>
        {latest && (
          <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl" style={{ background: 'var(--og-surface-2)' }}>
            <div>
              <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
                Latest
              </div>
              <div className="text-sm font-bold tabular-nums">
                {latest.w.toFixed(1)} {unit}
              </div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
                7d average
              </div>
              <div className="text-sm font-bold tabular-nums">
                {avg7 === null ? '—' : `${avg7.toFixed(1)} ${unit}`}
              </div>
            </div>
            <div>
              <div className="text-[10px]" style={{ color: 'var(--og-label-2)' }}>
                Entries
              </div>
              <div className="text-sm font-bold tabular-nums">{recent7.length}/7</div>
            </div>
          </div>
        )}

        <div className="divide-y" style={{ borderColor: 'var(--og-sep)' }}>
          {MEET_CHECKLIST.map((item, i) => (
            <label key={item} className="flex items-center gap-3 py-2.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={!!meet.checklist?.[i]}
                onChange={(e) => setMeet({ checklist: { ...(meet.checklist || {}), [i]: e.target.checked } })}
                className="w-4 h-4  shrink-0"
              />
              <span className={meet.checklist?.[i] ? 'line-through opacity-55' : ''}>{item}</span>
            </label>
          ))}
        </div>
      </section>
    </div>
  )
}

export function GoalsThemeTab() {
  const { state, setGoals, setTheme, exportBackup, importBackup, resetDemo } = useNutrition()
  const [editProfile, setEditProfile] = useState<'training' | 'rest'>(state.dayType)
  const [backupMsg, setBackupMsg] = useState('')
  const [hexDraft, setHexDraft] = useState(state.theme.accent)

  useEffect(() => {
    setHexDraft((draft) => (draft.toLowerCase() === state.theme.accent.toLowerCase() ? draft : state.theme.accent))
  }, [state.theme.accent])
  const fileRef = useRef<HTMLInputElement>(null)

  const activeGoals = editProfile === 'rest' ? state.restGoals : state.trainingGoals

  const handleExport = () => {
    const blob = new Blob([exportBackup()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `opengym-nutrition-backup-${todayISO()}.json`
    a.click()
    URL.revokeObjectURL(url)
    setBackupMsg('Exported JSON backup.')
  }

  const handleImport = async (file?: File) => {
    if (!file) return
    const text = await file.text()
    const res = importBackup(text)
    setBackupMsg(res.ok ? 'Backup imported successfully ✓' : res.error || 'Import failed.')
  }

  return (
    <div className="space-y-3 pb-24">
      {/* Daily Targets (Bug-fixed: controlled inputs that immediately reflect Training/Rest profile switches!) */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Daily nutrition goals</h3>
          <div className="flex p-0.5 rounded-full text-xs font-semibold" style={{ background: 'var(--og-surface-3)' }}>
            {(['training', 'rest'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setEditProfile(t)}
                className="px-3 py-1 rounded-full capitalize"
                style={editProfile === t ? { background: 'var(--og-surface-2)' } : { color: 'var(--og-label-2)' }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {(
            [
              ['kcal', 'Calories (kcal)'],
              ['p', 'Protein (g)'],
              ['c', 'Carbs (g)'],
              ['f', 'Fat (g)'],
              ['water', 'Water (ml)'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="space-y-1">
              <span className="text-xs" style={{ color: 'var(--og-label-2)' }}>
                {label}
              </span>
              <input
                type="number"
                min="0"
                value={activeGoals[k]}
                onChange={(e) => {
                  const v = parseFloat(e.target.value)
                  if (Number.isFinite(v) && v >= 0) setGoals({ [k]: v }, editProfile)
                }}
                className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent tabular-nums"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Liquid Glass Appearance */}
      <section className="og-card p-4 space-y-3">
        <h3 className="text-sm font-bold">Liquid Glass appearance</h3>

        <div className="space-y-2.5 text-sm">
          <label className="flex items-center justify-between cursor-pointer">
            <span>Liquid glass translucent surfaces</span>
            <input
              type="checkbox"
              checked={state.theme.glass}
              onChange={(e) => setTheme({ glass: e.target.checked })}
              className="w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>True-black AMOLED background</span>
            <input
              type="checkbox"
              checked={state.theme.amoled}
              onChange={(e) => setTheme({ amoled: e.target.checked })}
              className="w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Light mode</span>
            <input
              type="checkbox"
              checked={state.theme.mode === 'light'}
              onChange={(e) => setTheme({ mode: e.target.checked ? 'light' : 'dark' })}
              className="w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Animated wave background</span>
            <input
              type="checkbox"
              checked={state.theme.waves}
              onChange={(e) => setTheme({ waves: e.target.checked })}
              className="w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Small animations</span>
            <input
              type="checkbox"
              checked={state.theme.motion}
              onChange={(e) => setTheme({ motion: e.target.checked })}
              className="w-4 h-4"
            />
          </label>
        </div>

        <div className="pt-2 space-y-3">
          <div className="text-xs font-semibold" style={{ color: 'var(--og-label-2)' }}>
            Accent colour
          </div>
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Accent colour presets">
            {ACCENT_PRESETS.map((p) => {
              const on = state.theme.accent.toLowerCase() === p.color
              return (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={on}
                  onClick={() => setTheme({ accent: p.color })}
                  className="flex flex-col items-center gap-1.5 py-2 rounded-xl transition"
                  style={on ? { background: 'var(--og-surface-3)' } : undefined}
                >
                  <span
                    className="w-9 h-9 rounded-full shadow-lg"
                    style={{
                      background: `radial-gradient(circle at 30% 25%, #fff6, transparent 45%), ${p.color}`,
                      outline: on ? '2px solid var(--og-label)' : '2px solid transparent',
                      outlineOffset: '3px',
                    }}
                  />
                  <span className="text-[11px] font-medium">{p.label}</span>
                </button>
              )
            })}
          </div>
          <div
            className="flex items-center gap-3 rounded-xl p-2.5"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <label className="relative w-10 h-10 shrink-0 cursor-pointer">
              <span className="sr-only">Pick a custom accent colour</span>
              <input
                type="color"
                value={isHex(state.theme.accent) ? state.theme.accent : DEFAULT_ACCENT}
                onChange={(e) => setTheme({ accent: e.target.value })}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <span
                className="block w-full h-full rounded-full"
                style={{ background: 'var(--og-acc)', boxShadow: '0 0 0 2px var(--og-glass-rim)' }}
              />
            </label>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold">Custom accent</div>
              <div className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
                Tints buttons, rings highlights, waves and glass rims.
              </div>
            </div>
            <input
              aria-label="Accent hex code"
              value={hexDraft}
              maxLength={7}
              spellCheck={false}
              onChange={(e) => {
                const v = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`
                setHexDraft(v)
                if (isHex(v)) setTheme({ accent: v.toLowerCase() })
              }}
              className="w-[84px] px-2 py-1.5 rounded-lg text-xs tabular-nums border bg-transparent uppercase"
            />
          </div>
        </div>
      </section>

      {/* Diet Backup Export / Import */}
      <section className="og-card p-4 space-y-3">
        <h3 className="text-sm font-bold">Diet backup &amp; device data</h3>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
          Export your entire diary, custom foods, recipes, templates, NeuroFuel logs, and goals as a single portable JSON file.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleExport}
            className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold"
            style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
          >
            <Download className="w-4 h-4" /> Export JSON
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <Upload className="w-4 h-4" /> Import JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              handleImport(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
        {backupMsg && (
          <p className="text-xs font-medium" style={{ color: 'var(--og-teal)' }}>
            {backupMsg}
          </p>
        )}
        <button
          onClick={() => {
            resetDemo()
            setBackupMsg('Reset to fresh sample data.')
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold pt-1"
          style={{ color: 'var(--og-label-2)' }}
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset sample data
        </button>
      </section>
    </div>
  )
}
