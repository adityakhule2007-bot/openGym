'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Droplets,
  Pencil,
  Plus,
  RotateCcw,
  ScanBarcode,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react'
import {
  DiaryEntry,
  IDX,
  MealSlot,
  addDaysISO,
  atOf,
  coachTips,
  dayKey,
  dayTotals,
  defaultTimeForMeal,
  entryFromUnit,
  entryQty,
  hhmm,
  mealLabel,
  rescaleEntry,
  safePct,
  todayISO,
  unitsFor,
} from '@/lib/nutrition/engine'
import { QUICK_ADD_CHIPS } from '@/lib/nutrition/foods-db'
import { useNutrition } from '@/lib/nutrition/store'
import { NutritionRings } from './NutritionRings'

export type FoodSheetMode = 'search' | 'scan' | 'smart' | 'recipe' | 'plate' | 'quick'

interface DiaryTabProps {
  day: string
  setDay: (d: string) => void
  onOpenSheet: (mode?: FoodSheetMode) => void
}

const r0 = (n: number) => Math.round(n)

function macroSplit(t: number[]): [number, number, number] {
  const p = t[IDX.p] * 4
  const c = t[IDX.c] * 4
  const f = t[IDX.f] * 9
  const s = p + c + f
  return s > 0 ? [(p / s) * 100, (c / s) * 100, (f / s) * 100] : [0, 0, 0]
}

export function DiaryTab({ day, setDay, onOpenSheet }: DiaryTabProps) {
  const {
    state,
    goals,
    allFoods,
    bodyKg,
    addEntry,
    updateEntry,
    removeEntry,
    addWater,
    undoWater,
    setDayType,
    addTemplate,
    removeTemplate,
    addMealPhoto,
    removeMealPhoto,
  } = useNutrition()

  const photoInput = useRef<HTMLInputElement>(null)
  const [templateName, setTemplateName] = useState('')
  const [photoNote, setPhotoNote] = useState('')
  const [photoErr, setPhotoErr] = useState('') // Fixed bug: dedicated error state instead of overwriting photoNote!
  const [allTips, setAllTips] = useState(false)
  const [editing, setEditing] = useState<{ id: string; qty: string; kcal?: string; p?: string; c?: string; f?: string; quick?: boolean } | null>(null)
  const [removed, setRemoved] = useState<DiaryEntry | null>(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!removed) return
    const t = setTimeout(() => setRemoved(null), 6000)
    return () => clearTimeout(t)
  }, [removed])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2400)
    return () => clearTimeout(t)
  }, [toast])

  const isToday = day === todayISO()
  const dayEntries = useMemo(
    () => state.entries.filter((e) => dayKey(e.at) === day).sort((a, b) => a.at - b.at),
    [state.entries, day]
  )
  const yesterdayEntries = useMemo(() => {
    const y = addDaysISO(day, -1)
    return state.entries.filter((e) => dayKey(e.at) === y)
  }, [state.entries, day])

  const dayWater = useMemo(
    () => state.water.filter((w) => dayKey(w.at) === day).reduce((a, w) => a + w.ml, 0),
    [state.water, day]
  )
  const tot = useMemo(() => dayTotals(dayEntries), [dayEntries])

  const plannedToday = isToday && state.dayType === 'training' && !state.workouts.some((w) => w.d === day)
  const tips = useMemo(
    () =>
      isToday
        ? coachTips({
            entries: dayEntries,
            waterMl: dayWater,
            goals,
            workouts: state.workouts,
            bodyKg,
            plannedToday,
          })
        : [],
    [isToday, dayEntries, dayWater, goals, state.workouts, bodyKg, plannedToday]
  )
  const shownTips = allTips ? tips : tips.slice(0, 2)

  const groups = useMemo(() => {
    const list: Array<{ l: MealSlot; items: DiaryEntry[] }> = []
    for (const e of dayEntries) {
      const l = mealLabel(e.at, e.mealOverride)
      const g = list.find((x) => x.l === l)
      if (g) g.items.push(e)
      else list.push({ l, items: [e] })
    }
    return list
  }, [dayEntries])

  const handleRemove = (e: DiaryEntry) => {
    removeEntry(e.id)
    setRemoved(e)
    if (editing?.id === e.id) setEditing(null)
  }

  // Fixed bug: edits both regular foods (in-place rescale) AND quick-add entries (macro edit)!
  const saveEdit = (e: DiaryEntry) => {
    if (!editing) return
    if (editing.quick) {
      const p = Math.max(0, parseFloat(editing.p || '0') || 0)
      const c = Math.max(0, parseFloat(editing.c || '0') || 0)
      const f = Math.max(0, parseFloat(editing.f || '0') || 0)
      const kRaw = parseFloat(editing.kcal || '')
      const k = Number.isFinite(kRaw) && kRaw > 0 ? kRaw : Math.round(4 * p + 4 * c + 9 * f)
      const v = e.v.slice()
      v[0] = k
      v[1] = p
      v[2] = c
      v[3] = f
      updateEntry(e.id, { ...e, v })
      setEditing(null)
      return
    }
    const next = rescaleEntry(e, parseFloat(editing.qty))
    if (!next) return
    updateEntry(e.id, next)
    setEditing(null)
  }

  const quickChipAdd = (foodId: string, qty: number) => {
    const food = allFoods.find((f) => f.id === foodId)
    if (!food) return
    const u = unitsFor(food)[0]
    const at = isToday ? Date.now() : atOf(day, '12:00')
    addEntry(entryFromUnit(food, qty, u, at), food)
    setToast(`Added ${food.n}`)
  }

  const copyYesterday = () => {
    if (!yesterdayEntries.length) return
    yesterdayEntries.forEach((e, i) => {
      const t = hhmm(e.at)
      addEntry({ at: atOf(day, t) + i * 500, name: e.name, desc: e.desc, v: e.v.slice(), mealOverride: e.mealOverride, quick: e.quick })
    })
    setToast(`Copied ${yesterdayEntries.length} items from yesterday`)
  }

  const saveCurrentTemplate = () => {
    if (!dayEntries.length) return
    const name = templateName.trim() || (state.dayType === 'training' ? 'Training day meals' : 'Rest day meals')
    addTemplate({
      name,
      type: state.dayType,
      items: dayEntries.map((e) => ({
        name: e.name,
        desc: e.desc,
        v: e.v.slice(),
        meal: mealLabel(e.at, e.mealOverride),
        time: hhmm(e.at),
      })),
    })
    setTemplateName('')
    setToast(`Saved template "${name}"`)
  }

  const applyTemplate = (tpl: (typeof state.templates)[number]) => {
    tpl.items.forEach((item, i) => {
      const time = item.time || defaultTimeForMeal(item.meal)
      addEntry({ at: atOf(day, time) + i * 500, name: item.name, desc: item.desc, v: item.v.slice() })
    })
    setToast(`Added ${tpl.items.length} foods from "${tpl.name}"`)
  }

  const attachPhoto = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return
    setPhotoErr('')
    try {
      let data: string
      if (typeof window !== 'undefined' && 'createImageBitmap' in window) {
        const bmp = await createImageBitmap(file)
        const scale = Math.min(1, 960 / Math.max(bmp.width, bmp.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(bmp.width * scale))
        canvas.height = Math.max(1, Math.round(bmp.height * scale))
        canvas.getContext('2d')?.drawImage(bmp, 0, 0, canvas.width, canvas.height)
        data = canvas.toDataURL('image/jpeg', 0.68)
        bmp.close?.()
      } else {
        data = await new Promise<string>((resolve, reject) => {
          const r = new FileReader()
          r.onload = () => resolve(String(r.result))
          r.onerror = reject
          r.readAsDataURL(file)
        })
      }
      if (data.length > 350000) {
        setPhotoErr('Image is too large after compression. Choose a smaller photo.')
        return
      }
      addMealPhoto({ day, note: photoNote.trim(), data })
      setPhotoNote('')
    } catch {
      setPhotoErr('Could not attach this image. Try another photo.')
    }
  }

  const dayPhotos = state.mealPhotos.filter((p) => p.day === day)
  const dayLabel = isToday
    ? 'Today'
    : new Date(atOf(day, '12:00')).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const waterAt = () => (isToday ? Date.now() : atOf(day, '12:00'))

  return (
    <div className="space-y-3 pb-24">
      {/* Training vs Rest Profile + Day Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setDay(addDaysISO(day, -1))}
            aria-label="Previous day"
            className="w-8 h-8 rounded-full flex items-center justify-center transition active:scale-95"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="min-w-[104px] text-center text-sm font-semibold">{dayLabel}</span>
          <button
            disabled={isToday}
            onClick={() => setDay(addDaysISO(day, 1))}
            aria-label="Next day"
            className="w-8 h-8 rounded-full flex items-center justify-center transition active:scale-95 disabled:opacity-35"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div
          className="flex p-0.5 rounded-full text-xs font-semibold"
          style={{ background: 'var(--og-surface-3)' }}
          role="group"
          aria-label="Nutrition profile"
        >
          {(['training', 'rest'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setDayType(t)}
              className="px-3 py-1 rounded-full capitalize transition"
              style={
                state.dayType === t
                  ? { background: 'var(--og-surface-2)', color: 'var(--og-label)', boxShadow: '0 2px 8px rgba(0,0,0,0.22)' }
                  : { color: 'var(--og-label-2)' }
              }
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Hero Rings Card */}
      <section className="og-card p-5">
        <NutritionRings
          kcal={tot[0]}
          kcalGoal={goals.kcal}
          protein={tot[IDX.p]}
          proteinGoal={goals.p}
          carbs={tot[IDX.c]}
          carbsGoal={goals.c}
          fat={tot[IDX.f]}
          fatGoal={goals.f}
        />
        <div
          className="flex items-center justify-between pt-3 mt-4 border-t text-xs font-medium tabular-nums"
          style={{ borderColor: 'var(--og-sep)', color: 'var(--og-label-2)' }}
        >
          <span>{r0(tot[0])} kcal eaten</span>
          <span>
            {state.dayType === 'training' ? 'Training' : 'Rest'} goal · {goals.kcal} kcal
          </span>
        </div>
      </section>

      {/* Multi-Mode Quick Add Launcher Strip */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Add food your way</h2>
          <span className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
            6 fast input modes
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={() => onOpenSheet('smart')}
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-left text-xs font-semibold transition active:scale-[0.98]"
            style={{ background: 'var(--og-acc-soft)', color: 'var(--og-label)', border: '1px solid var(--og-acc-line)' }}
          >
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--og-acc)' }} />
            <span className="leading-tight">Smart Text<small className="block font-normal opacity-75">Type a meal</small></span>
          </button>
          <button
            onClick={() => onOpenSheet('scan')}
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-left text-xs font-semibold transition active:scale-[0.98]"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <ScanBarcode className="w-4 h-4 shrink-0" style={{ color: 'var(--og-acc-2)' }} />
            <span className="leading-tight">Barcode<small className="block font-normal opacity-70">Scan / Photo</small></span>
          </button>
          <button
            onClick={() => onOpenSheet('recipe')}
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-left text-xs font-semibold transition active:scale-[0.98]"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <Utensils className="w-4 h-4 shrink-0" style={{ color: '#ff9f0a' }} />
            <span className="leading-tight">Recipe<small className="block font-normal opacity-70">Multi-item</small></span>
          </button>
          <button
            onClick={() => onOpenSheet('plate')}
            className="flex items-center gap-2 px-3 py-2.5 rounded-2xl text-left text-xs font-semibold transition active:scale-[0.98]"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <Plus className="w-4 h-4 shrink-0" style={{ color: '#bf5af2' }} />
            <span className="leading-tight">Dining Out<small className="block font-normal opacity-70">Plate estimator</small></span>
          </button>
        </div>

        {/* 1-tap staple chips */}
        <div className="flex gap-1.5 overflow-x-auto og-no-scrollbar pt-0.5">
          {QUICK_ADD_CHIPS.map((chip) => (
            <button
              key={chip.label}
              onClick={() => quickChipAdd(chip.foodId, chip.qty)}
              className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition active:scale-95"
              style={{ background: 'var(--og-surface-3)', color: 'var(--og-label)' }}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      {/* Coach Tips */}
      {tips.length > 0 && (
        <div className="space-y-2">
          {shownTips.map((t) => (
            <div
              key={t.id}
              className="og-card p-3.5 flex gap-3"
              style={
                t.level === 'now'
                  ? { borderColor: 'var(--og-acc-line)', boxShadow: '0 0 24px var(--og-acc-soft)' }
                  : undefined
              }
            >
              <span
                className="w-1 rounded-full shrink-0"
                style={{ background: t.level === 'now' ? 'var(--og-orange)' : 'var(--og-teal)' }}
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold">{t.title}</div>
                <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
                  {t.text}
                </p>
              </div>
            </div>
          ))}
          {tips.length > 2 && (
            <button
              onClick={() => setAllTips(!allTips)}
              className="text-xs font-semibold px-1"
              style={{ color: 'var(--og-acc)' }}
            >
              {allTips ? 'Show fewer tips' : `Show ${tips.length - 2} more coach tips`}
            </button>
          )}
        </div>
      )}

      {/* Water Hydration Tracker */}
      <section className="og-card p-4">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(48, 176, 255, 0.16)', color: '#64e0ff' }}
            >
              <Droplets className="w-4 h-4" />
            </div>
            <div>
              <div className="text-[11px] font-medium" style={{ color: 'var(--og-label-2)' }}>
                Water
              </div>
              <div className="text-lg font-bold tabular-nums leading-tight">
                {(dayWater / 1000).toFixed(2)}
                <span className="text-xs font-normal ml-1" style={{ color: 'var(--og-label-2)' }}>
                  / {(goals.water / 1000).toFixed(1)} L
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => addWater(250, waterAt())}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold transition active:scale-95"
              style={{ background: 'var(--og-acc-soft)' }}
            >
              +250
            </button>
            <button
              onClick={() => addWater(500, waterAt())}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold transition active:scale-95"
              style={{ background: 'var(--og-acc-soft)' }}
            >
              +500
            </button>
            <button
              onClick={() => undoWater(day)}
              aria-label="Undo last water"
              className="w-8 h-8 rounded-full flex items-center justify-center transition active:scale-95"
              style={{ background: 'var(--og-surface-3)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--og-track)' }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${Math.min(100, safePct(dayWater, goals.water))}%`,
              background: 'linear-gradient(90deg, #30b0ff, #64e0ff)',
            }}
          />
        </div>
      </section>

      {/* Meal Groups */}
      {groups.map((g) => {
        const t = dayTotals(g.items)
        const [sp, sc, sf] = macroSplit(t)
        return (
          <section key={g.l} className="og-card p-4">
            <div className="flex items-baseline justify-between mb-1.5">
              <h3 className="text-base font-semibold">{g.l}</h3>
              <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--og-label-2)' }}>
                {r0(t[0])} kcal
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs mb-2" style={{ color: 'var(--og-label-2)' }}>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--og-p1)' }} />
                P <b style={{ color: 'var(--og-label)' }}>{r0(t[IDX.p])}g</b>
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--og-c1)' }} />
                C <b style={{ color: 'var(--og-label)' }}>{r0(t[IDX.c])}g</b>
              </span>
              <span className="flex items-center gap-1">
                <i className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--og-f1)' }} />
                F <b style={{ color: 'var(--og-label)' }}>{r0(t[IDX.f])}g</b>
              </span>
            </div>
            <div className="flex h-1.5 rounded-full overflow-hidden mb-2 gap-0.5" style={{ background: 'var(--og-track)' }}>
              <div style={{ width: `${sp}%`, background: 'var(--og-p1)' }} />
              <div style={{ width: `${sc}%`, background: 'var(--og-c1)' }} />
              <div style={{ width: `${sf}%`, background: 'var(--og-f1)' }} />
            </div>

            <div className="divide-y" style={{ borderColor: 'var(--og-sep)' }}>
              {g.items.map((e) => {
                const isEditing = editing?.id === e.id
                const qtyVal = entryQty(e)
                return (
                  <div key={e.id} className="py-2.5 flex items-center gap-2.5" style={{ borderColor: 'var(--og-sep)' }}>
                    <time className="text-[11px] tabular-nums w-10 shrink-0" style={{ color: 'var(--og-label-2)' }}>
                      {hhmm(e.at)}
                    </time>
                    {isEditing ? (
                      <form
                        className="flex-1 flex flex-wrap items-center gap-1.5 min-w-0"
                        onSubmit={(ev) => {
                          ev.preventDefault()
                          saveEdit(e)
                        }}
                      >
                        {editing.quick ? (
                          <div className="grid grid-cols-4 gap-1 flex-1 min-w-[180px]">
                            <input
                              className="px-2 py-1 rounded-lg text-xs border bg-transparent"
                              placeholder="kcal"
                              inputMode="decimal"
                              value={editing.kcal ?? ''}
                              onChange={(ev) => setEditing({ ...editing, kcal: ev.target.value })}
                            />
                            <input
                              className="px-2 py-1 rounded-lg text-xs border bg-transparent"
                              placeholder="P"
                              inputMode="decimal"
                              value={editing.p ?? ''}
                              onChange={(ev) => setEditing({ ...editing, p: ev.target.value })}
                            />
                            <input
                              className="px-2 py-1 rounded-lg text-xs border bg-transparent"
                              placeholder="C"
                              inputMode="decimal"
                              value={editing.c ?? ''}
                              onChange={(ev) => setEditing({ ...editing, c: ev.target.value })}
                            />
                            <input
                              className="px-2 py-1 rounded-lg text-xs border bg-transparent"
                              placeholder="F"
                              inputMode="decimal"
                              value={editing.f ?? ''}
                              onChange={(ev) => setEditing({ ...editing, f: ev.target.value })}
                            />
                          </div>
                        ) : (
                          <>
                            <input
                              autoFocus
                              inputMode="decimal"
                              value={editing.qty}
                              onChange={(ev) => setEditing({ ...editing, qty: ev.target.value })}
                              onKeyDown={(ev) => {
                                if (ev.key === 'Escape') setEditing(null)
                              }}
                              className="w-16 px-2 py-1 rounded-lg text-xs border bg-transparent text-center tabular-nums"
                              aria-label={`New amount for ${e.name}`}
                            />
                            <span className="text-xs truncate" style={{ color: 'var(--og-label-2)' }}>
                              {e.desc.replace(/^\S+\s*/, '')}
                            </span>
                          </>
                        )}
                        <button
                          type="submit"
                          className="px-2.5 py-1 rounded-full text-xs font-semibold"
                          style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(null)}
                          className="p-1 rounded-full"
                          style={{ color: 'var(--og-label-2)' }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <button
                        onClick={() => {
                          if (e.quick || !qtyVal) {
                            setEditing({
                              id: e.id,
                              qty: '1',
                              quick: true,
                              kcal: String(r0(e.v[0])),
                              p: String(r0(e.v[1])),
                              c: String(r0(e.v[2])),
                              f: String(r0(e.v[3])),
                            })
                          } else {
                            setEditing({ id: e.id, qty: String(qtyVal), quick: false })
                          }
                        }}
                        className="flex-1 text-left min-w-0 group"
                      >
                        <div className="text-sm font-medium leading-snug flex items-center gap-1.5">
                          <span className="truncate">{e.name}</span>
                          <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-60 shrink-0 transition" />
                        </div>
                        <div className="text-xs tabular-nums" style={{ color: 'var(--og-label-2)' }}>
                          {e.desc} · {r0(e.v[1])}P {r0(e.v[2])}C {r0(e.v[3])}F
                        </div>
                      </button>
                    )}

                    <span className="text-sm font-bold tabular-nums shrink-0">{r0(e.v[0])}</span>
                    <button
                      onClick={() => handleRemove(e)}
                      aria-label={`Remove ${e.name}`}
                      className="w-7 h-7 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}

      {!groups.length && (
        <div className="og-card p-8 text-center">
          <p className="text-sm font-medium">Nothing logged for {dayLabel.toLowerCase()} yet.</p>
          <p className="text-xs mt-1" style={{ color: 'var(--og-label-2)' }}>
            Use Smart Text, Barcode, Recipe Builder, or tap + below.
          </p>
          {yesterdayEntries.length > 0 && (
            <button
              onClick={copyYesterday}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold"
              style={{ background: 'var(--og-acc-soft)', color: 'var(--og-label)' }}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy yesterday ({yesterdayEntries.length} items)
            </button>
          )}
        </div>
      )}

      {/* Templates & Meal Photos */}
      <section className="og-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Templates &amp; meal photos</h3>
          {yesterdayEntries.length > 0 && groups.length > 0 && (
            <button
              onClick={copyYesterday}
              className="text-xs font-semibold flex items-center gap-1"
              style={{ color: 'var(--og-acc)' }}
            >
              <Copy className="w-3 h-3" /> Copy yesterday
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            placeholder="Template name (optional)"
            value={templateName}
            onChange={(e) => setTemplateName(e.target.value)}
          />
          <input
            className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent"
            placeholder="Meal photo note (optional)"
            value={photoNote}
            onChange={(e) => setPhotoNote(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={saveCurrentTemplate}
            disabled={!dayEntries.length}
            className="px-3.5 py-2 rounded-full text-xs font-semibold disabled:opacity-40 transition active:scale-95"
            style={{ background: 'var(--og-surface-3)' }}
          >
            Save day as template
          </button>
          <button
            onClick={() => photoInput.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition active:scale-95"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <Camera className="w-3.5 h-3.5" /> Add meal photo
          </button>
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              attachPhoto(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>

        {photoErr && (
          <p className="text-xs font-medium" style={{ color: 'var(--og-red)' }}>
            {photoErr}
          </p>
        )}

        {state.templates.length > 0 && (
          <div className="pt-2 space-y-2 border-t" style={{ borderColor: 'var(--og-sep)' }}>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
              Saved meal templates
            </div>
            {state.templates.map((tpl) => (
              <div key={tpl.id} className="flex items-center justify-between gap-2 py-1">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{tpl.name}</div>
                  <div className="text-xs" style={{ color: 'var(--og-label-2)' }}>
                    {tpl.items.length} foods · {tpl.type === 'rest' ? 'Rest day' : 'Training day'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => applyTemplate(tpl)}
                    className="px-3 py-1.5 rounded-full text-xs font-semibold"
                    style={{ background: 'var(--og-acc-soft)' }}
                  >
                    Add
                  </button>
                  <button
                    onClick={() => removeTemplate(tpl.id)}
                    aria-label="Delete template"
                    className="p-1.5 rounded-full opacity-60 hover:opacity-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {dayPhotos.length > 0 && (
          <div className="pt-2 border-t" style={{ borderColor: 'var(--og-sep)' }}>
            <div className="grid grid-cols-3 gap-2">
              {dayPhotos.map((p) => (
                <div key={p.id} className="space-y-1">
                  <img
                    src={p.data}
                    alt={p.note || 'Meal photo'}
                    className="w-full aspect-square object-cover rounded-xl"
                  />
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] truncate" style={{ color: 'var(--og-label-2)' }}>
                      {p.note || 'Meal photo'}
                    </span>
                    <button
                      onClick={() => removeMealPhoto(p.id)}
                      className="text-[11px] font-semibold shrink-0"
                      style={{ color: 'var(--og-red)' }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Undo Banner / Toast */}
      {removed && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-20 bottom-6 z-30 max-w-md mx-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-xl border"
          style={{ background: 'var(--og-bg-el)', borderColor: 'var(--og-sep)' }}
        >
          <span className="text-xs font-medium truncate">Removed {removed.name}</span>
          <button
            onClick={() => {
              addEntry(removed)
              setRemoved(null)
            }}
            className="text-xs font-bold shrink-0"
            style={{ color: 'var(--og-acc)' }}
          >
            Undo
          </button>
        </div>
      )}

      {toast && !removed && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-24 z-30 px-4 py-2 rounded-full text-xs font-semibold shadow-xl border"
          style={{ background: 'var(--og-bg-el)', borderColor: 'var(--og-acc-line)', color: 'var(--og-label)' }}
        >
          {toast}
        </div>
      )}
    </div>
  )
}
