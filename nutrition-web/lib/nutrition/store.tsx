'use client'

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  CaffeineEntry,
  DEFAULT_GOALS,
  DEFAULT_NEUROFUEL,
  DEFAULT_REST_GOALS,
  DiaryEntry,
  FoodItem,
  MealSlot,
  NeuroFuelConfig,
  NutritionGoals,
  WaterEntry,
  WeighIn,
  WorkoutLog,
  addDaysISO,
  atOf,
  dayKey,
  entryFromUnit,
  todayISO,
  unitsFor,
} from './engine'
import { DEFAULT_ACCENT, accentVars } from './accent'
import { BUILTIN_FOODS } from './foods-db'


export interface MealTemplate {
  id: string
  name: string
  type: 'training' | 'rest'
  items: Array<{ name: string; desc: string; v: number[]; meal: MealSlot; time: string }>
}

export interface MealPhoto {
  id: string
  day: string
  note: string
  data: string
  at: number
}

export interface MeetState {
  enabled: boolean
  date: string
  weightClass: string
  checklist: Record<number, boolean>
}

export interface ThemeSettings {
  glass: boolean
  amoled: boolean
  mode: 'dark' | 'light'
  accent: string
  waves: boolean
  motion: boolean
  haptics: boolean
}

export interface NutritionState {
  entries: DiaryEntry[]
  water: WaterEntry[]
  trainingGoals: NutritionGoals
  restGoals: NutritionGoals
  dayType: 'training' | 'rest'
  customFoods: FoodItem[]
  favorites: FoodItem[]
  recentFoods: FoodItem[]
  templates: MealTemplate[]
  mealPhotos: MealPhoto[]
  caffeine: CaffeineEntry[]
  neuroFuel: NeuroFuelConfig
  meet: MeetState
  workouts: WorkoutLog[]
  bodyweight: WeighIn[]
  unit: 'kg' | 'lb'
  theme: ThemeSettings
}

const STORAGE_KEY = 'opengym:liquid-glass:v2'

function buildSeedState(): NutritionState {
  const today = todayISO()
  const y1 = addDaysISO(today, -1)
  const y2 = addDaysISO(today, -2)
  const y3 = addDaysISO(today, -3)

  const byId = (id: string) => BUILTIN_FOODS.find((f) => f.id === id)!
  const makeEntry = (id: string, foodId: string, qty: number, iso: string, time: string, unitIdx = 0): DiaryEntry => {
    const f = byId(foodId)
    const u = unitsFor(f)[unitIdx] || unitsFor(f)[0]
    return entryFromUnit(f, qty, u, atOf(iso, time), id)
  }

  const entries: DiaryEntry[] = [
    // Today
    makeEntry('seed-1', 'cb-oats', 1, today, '08:15'),
    makeEntry('seed-2', 'pr-whey', 1, today, '08:16'),
    makeEntry('seed-3', 'fr-banana', 1, today, '08:17'),
    makeEntry('seed-4', 'pr-chicken-breast', 1, today, '13:10'),
    makeEntry('seed-5', 'cb-rice', 1, today, '13:12'),
    makeEntry('seed-6', 'in-dal-tadka', 1, today, '13:14'),
    makeEntry('seed-7', 'in-curd', 1, today, '13:15'),
    // Yesterday
    makeEntry('seed-y1', 'pr-egg-whole', 3, y1, '08:30'),
    makeEntry('seed-y2', 'in-roti', 2, y1, '08:35'),
    makeEntry('seed-y3', 'in-paneer-bhurji', 1, y1, '13:20'),
    makeEntry('seed-y4', 'cb-rice', 1.5, y1, '13:22'),
    makeEntry('seed-y5', 'pr-whey', 1, y1, '18:05'),
    makeEntry('seed-y6', 'pr-chicken-breast', 1.2, y1, '20:15'),
    makeEntry('seed-y7', 'cb-sweet-potato', 1.5, y1, '20:17'),
    // 2 days ago
    makeEntry('seed-y2a', 'in-poha', 1, y2, '08:40'),
    makeEntry('seed-y2b', 'pr-greek-yogurt', 1, y2, '08:42'),
    makeEntry('seed-y2c', 'in-rajma', 1.5, y2, '13:15'),
    makeEntry('seed-y2d', 'cb-rice', 1.5, y2, '13:16'),
    makeEntry('seed-y2e', 'pr-salmon', 1, y2, '20:00'),
    // 3 days ago
    makeEntry('seed-y3a', 'cb-oats', 1.5, y3, '08:10'),
    makeEntry('seed-y3b', 'pr-chicken-breast', 1.5, y3, '13:30'),
    makeEntry('seed-y3c', 'in-roti', 3, y3, '20:10'),
    makeEntry('seed-y3d', 'in-dal-tadka', 1.5, y3, '20:12'),
  ]

  const water: WaterEntry[] = [
    { id: 'w-1', at: atOf(today, '08:20'), ml: 500 },
    { id: 'w-2', at: atOf(today, '11:15'), ml: 500 },
    { id: 'w-3', at: atOf(today, '13:45'), ml: 500 },
    { id: 'w-y1', at: atOf(y1, '10:00'), ml: 2800 },
    { id: 'w-y2', at: atOf(y2, '10:00'), ml: 2500 },
    { id: 'w-y3', at: atOf(y3, '10:00'), ml: 3100 },
  ]

  const caffeine: CaffeineEntry[] = [
    { id: 'c-1', at: atOf(today, '08:30'), mg: 95, source: 'Coffee' },
  ]

  const workouts: WorkoutLog[] = [
    {
      id: 'wk-y1',
      d: y1,
      name: 'Upper Push (Hypertrophy)',
      sets: 18,
      vol: 11400,
      start: atOf(y1, '17:00'),
      end: atOf(y1, '18:05'),
      muscles: ['Chest', 'Shoulders', 'Triceps'],
    },
    {
      id: 'wk-y3',
      d: y3,
      name: 'Lower Body Strength',
      sets: 20,
      vol: 15800,
      start: atOf(y3, '17:15'),
      end: atOf(y3, '18:25'),
      muscles: ['Quads', 'Glutes', 'Hamstrings'],
    },
  ]

  const bodyweight: WeighIn[] = [
    { id: 'bw-1', d: y3, at: atOf(y3, '07:15'), w: 74.8 },
    { id: 'bw-2', d: y2, at: atOf(y2, '07:15'), w: 74.6 },
    { id: 'bw-3', d: y1, at: atOf(y1, '07:15'), w: 74.5 },
    { id: 'bw-4', d: today, at: atOf(today, '07:15'), w: 74.4 },
  ]

  const templates: MealTemplate[] = [
    {
      id: 'tpl-1',
      name: 'Post-Workout Shake + Oats',
      type: 'training',
      items: [
        { name: byId('pr-whey').n, desc: '1 × 1 scoop (30 g)', v: entryFromUnit(byId('pr-whey'), 1, unitsFor(byId('pr-whey'))[0], 0).v, meal: 'Snack', time: '18:00' },
        { name: byId('fr-banana').n, desc: '1 × 1 medium (118 g)', v: entryFromUnit(byId('fr-banana'), 1, unitsFor(byId('fr-banana'))[0], 0).v, meal: 'Snack', time: '18:01' },
      ],
    },
  ]

  return {
    entries,
    water,
    trainingGoals: DEFAULT_GOALS,
    restGoals: DEFAULT_REST_GOALS,
    dayType: 'training',
    customFoods: [],
    favorites: [byId('pr-whey'), byId('pr-chicken-breast'), byId('in-roti'), byId('fr-banana')],
    recentFoods: [byId('cb-oats'), byId('pr-whey'), byId('pr-chicken-breast'), byId('cb-rice'), byId('in-dal-tadka')],
    templates,
    mealPhotos: [],
    caffeine,
    neuroFuel: DEFAULT_NEUROFUEL,
    meet: { enabled: false, date: '', weightClass: '74 kg', checklist: {} },
    workouts,
    bodyweight,
    unit: 'kg',
    theme: {
      glass: true,
      amoled: true,
      mode: 'dark',
      accent: DEFAULT_ACCENT,
      waves: true,
      motion: true,
      haptics: true,
    },
  }
}

interface NutritionContextValue {
  state: NutritionState
  goals: NutritionGoals
  allFoods: FoodItem[]
  bodyKg: number
  addEntry: (entry: Omit<DiaryEntry, 'id'> & { id?: string }, food?: FoodItem) => string
  updateEntry: (id: string, next: DiaryEntry) => void
  removeEntry: (id: string) => void
  addWater: (ml: number, at?: number) => void
  undoWater: (day: string) => void
  setDayType: (t: 'training' | 'rest') => void
  setGoals: (patch: Partial<NutritionGoals>, target?: 'training' | 'rest') => void
  saveFood: (food: FoodItem) => FoodItem
  deleteFood: (id: string) => void
  toggleFavorite: (food: FoodItem) => void
  addTemplate: (tpl: Omit<MealTemplate, 'id'>) => void
  removeTemplate: (id: string) => void
  addMealPhoto: (photo: Omit<MealPhoto, 'id' | 'at'>) => void
  removeMealPhoto: (id: string) => void
  addCaffeine: (mg: number, source: string, at?: number) => void
  removeCaffeine: (id: string) => void
  setNeuroFuel: (patch: Partial<NeuroFuelConfig>) => void
  setMeet: (patch: Partial<MeetState>) => void
  addWorkout: (w: Omit<WorkoutLog, 'id'>) => void
  removeWorkout: (id: string) => void
  addWeighIn: (w: number, d?: string) => void
  setTheme: (patch: Partial<ThemeSettings>) => void
  exportBackup: () => string
  importBackup: (json: string) => { ok: boolean; error?: string }
  resetDemo: () => void
}

const NutritionContext = createContext<NutritionContextValue | null>(null)

export function NutritionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<NutritionState>(buildSeedState)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed && Array.isArray(parsed.entries)) {
          setState((prev) => ({
            ...prev,
            ...parsed,
            theme: { ...prev.theme, ...(parsed.theme || {}) },
            neuroFuel: { ...prev.neuroFuel, ...(parsed.neuroFuel || {}) },
            meet: { ...prev.meet, ...(parsed.meet || {}) },
          }))
        }
      }
    } catch {
      // Keep seed state
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Quota or private mode
    }
  }, [state, hydrated])

  // Apply Liquid Glass attributes to <html>
  useEffect(() => {
    const root = document.documentElement
    root.dataset.ogGlass = state.theme.glass ? '1' : '0'
    root.dataset.ogAmoled = state.theme.amoled ? '1' : '0'
    root.dataset.ogMode = state.theme.mode
    root.dataset.ogWaves = state.theme.waves ? '1' : '0'
    root.dataset.ogMotion = state.theme.motion ? '1' : '0'
    const vars = accentVars(state.theme.accent, state.theme.mode)
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)
  }, [state.theme])

  const goals = state.dayType === 'rest' ? state.restGoals : state.trainingGoals

  const allFoods = useMemo(
    () => [...state.customFoods, ...BUILTIN_FOODS],
    [state.customFoods]
  )

  const bodyKg = useMemo(() => {
    if (!state.bodyweight.length) return 75
    const latest = state.bodyweight[state.bodyweight.length - 1].w
    return state.unit === 'lb' ? latest * 0.4536 : latest
  }, [state.bodyweight, state.unit])

  const addEntry = useCallback((entry: Omit<DiaryEntry, 'id'> & { id?: string }, food?: FoodItem) => {
    const id = entry.id || 'e-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)
    const full: DiaryEntry = { ...entry, id }
    setState((s) => {
      let recentFoods = s.recentFoods
      if (food) {
        recentFoods = [food, ...s.recentFoods.filter((f) => f.id !== food.id)].slice(0, 16)
      }
      return { ...s, entries: [...s.entries, full], recentFoods }
    })
    return id
  }, [])

  // Bug-fixed in-place update: preserves entry id & prevents re-triggering "new" animation
  const updateEntry = useCallback((id: string, next: DiaryEntry) => {
    setState((s) => ({
      ...s,
      entries: s.entries.map((e) => (e.id === id ? { ...next, id } : e)),
    }))
  }, [])

  const removeEntry = useCallback((id: string) => {
    setState((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) }))
  }, [])

  const addWater = useCallback((ml: number, at = Date.now()) => {
    const id = 'w-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5)
    setState((s) => ({ ...s, water: [...s.water, { id, at, ml }] }))
  }, [])

  const undoWater = useCallback((day: string) => {
    setState((s) => {
      const idx = [...s.water].map((w, i) => ({ w, i })).reverse().find((x) => dayKey(x.w.at) === day)?.i
      if (idx === undefined) return s
      return { ...s, water: s.water.filter((_, i) => i !== idx) }
    })
  }, [])

  const setDayType = useCallback((dayType: 'training' | 'rest') => {
    setState((s) => ({ ...s, dayType }))
  }, [])

  const setGoals = useCallback((patch: Partial<NutritionGoals>, target?: 'training' | 'rest') => {
    setState((s) => {
      const which = target || s.dayType
      if (which === 'rest') return { ...s, restGoals: { ...s.restGoals, ...patch } }
      return { ...s, trainingGoals: { ...s.trainingGoals, ...patch } }
    })
  }, [])

  const saveFood = useCallback((food: FoodItem) => {
    const saved: FoodItem = {
      ...food,
      id: food.id || 'my-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      custom: true,
    }
    setState((s) => ({
      ...s,
      customFoods: [saved, ...s.customFoods.filter((f) => f.id !== saved.id)],
    }))
    return saved
  }, [])

  const deleteFood = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      customFoods: s.customFoods.filter((f) => f.id !== id),
      favorites: s.favorites.filter((f) => f.id !== id),
    }))
  }, [])

  const toggleFavorite = useCallback((food: FoodItem) => {
    setState((s) => {
      const exists = s.favorites.some((f) => f.id === food.id)
      return {
        ...s,
        favorites: exists ? s.favorites.filter((f) => f.id !== food.id) : [food, ...s.favorites],
      }
    })
  }, [])

  const addTemplate = useCallback((tpl: Omit<MealTemplate, 'id'>) => {
    const id = 'tpl-' + Date.now()
    setState((s) => ({ ...s, templates: [{ ...tpl, id }, ...s.templates] }))
  }, [])

  const removeTemplate = useCallback((id: string) => {
    setState((s) => ({ ...s, templates: s.templates.filter((t) => t.id !== id) }))
  }, [])

  const addMealPhoto = useCallback((photo: Omit<MealPhoto, 'id' | 'at'>) => {
    const id = 'ph-' + Date.now()
    setState((s) => ({ ...s, mealPhotos: [{ ...photo, id, at: Date.now() }, ...s.mealPhotos] }))
  }, [])

  const removeMealPhoto = useCallback((id: string) => {
    setState((s) => ({ ...s, mealPhotos: s.mealPhotos.filter((p) => p.id !== id) }))
  }, [])

  const addCaffeine = useCallback((mg: number, source: string, at = Date.now()) => {
    const id = 'caf-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5)
    setState((s) => ({ ...s, caffeine: [...s.caffeine, { id, at, mg, source }] }))
  }, [])

  const removeCaffeine = useCallback((id: string) => {
    setState((s) => ({ ...s, caffeine: s.caffeine.filter((c) => c.id !== id) }))
  }, [])

  const setNeuroFuel = useCallback((patch: Partial<NeuroFuelConfig>) => {
    setState((s) => ({ ...s, neuroFuel: { ...s.neuroFuel, ...patch } }))
  }, [])

  const setMeet = useCallback((patch: Partial<MeetState>) => {
    setState((s) => ({ ...s, meet: { ...s.meet, ...patch } }))
  }, [])

  const addWorkout = useCallback((w: Omit<WorkoutLog, 'id'>) => {
    const id = 'wk-' + Date.now()
    setState((s) => ({ ...s, workouts: [...s.workouts, { ...w, id }] }))
  }, [])

  const removeWorkout = useCallback((id: string) => {
    setState((s) => ({ ...s, workouts: s.workouts.filter((w) => w.id !== id) }))
  }, [])

  const addWeighIn = useCallback((w: number, d = todayISO()) => {
    if (!(w > 0 && w < 500)) return
    const id = 'bw-' + Date.now()
    setState((s) => ({
      ...s,
      bodyweight: [...s.bodyweight.filter((b) => b.d !== d), { id, d, at: Date.now(), w }].sort((a, b) =>
        a.d.localeCompare(b.d)
      ),
    }))
  }, [])

  const setTheme = useCallback((patch: Partial<ThemeSettings>) => {
    setState((s) => ({ ...s, theme: { ...s.theme, ...patch } }))
  }, [])

  const exportBackup = useCallback(() => {
    return JSON.stringify({ app: 'openGym-Nutrition', version: 2, exportedAt: new Date().toISOString(), data: state }, null, 2)
  }, [state])

  const importBackup = useCallback((json: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(json)
      const data = parsed?.data || parsed
      if (!data || !Array.isArray(data.entries)) {
        return { ok: false, error: 'Backup file does not contain valid nutrition entries.' }
      }
      setState((prev) => ({
        ...prev,
        ...data,
        theme: { ...prev.theme, ...(data.theme || {}) },
        neuroFuel: { ...prev.neuroFuel, ...(data.neuroFuel || {}) },
        meet: { ...prev.meet, ...(data.meet || {}) },
      }))
      return { ok: true }
    } catch {
      return { ok: false, error: 'Could not parse JSON backup file.' }
    }
  }, [])

  const resetDemo = useCallback(() => {
    const seed = buildSeedState()
    setState(seed)
  }, [])

  const value: NutritionContextValue = {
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
    setGoals,
    saveFood,
    deleteFood,
    toggleFavorite,
    addTemplate,
    removeTemplate,
    addMealPhoto,
    removeMealPhoto,
    addCaffeine,
    removeCaffeine,
    setNeuroFuel,
    setMeet,
    addWorkout,
    removeWorkout,
    addWeighIn,
    setTheme,
    exportBackup,
    importBackup,
    resetDemo,
  }

  return <NutritionContext.Provider value={value}>{children}</NutritionContext.Provider>
}

export function useNutrition() {
  const ctx = useContext(NutritionContext)
  if (!ctx) throw new Error('useNutrition must be used inside NutritionProvider')
  return ctx
}
