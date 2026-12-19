// Nutrition data lives in its own localStorage key, separate from the synced workout state S,
// so it never leaves the device and cannot disturb the workout sync or backups.
// Photos are not here: only a small record per photo (`shots`); the picture itself is in IndexedDB (photos.js).
import { create } from 'zustand'
import { DEFAULT_GOALS, atOf, dayKey, hhmm } from './engine.js'
import { cleanMeet } from './meet.js'
import { MAX_TEMPLATES } from './templates.js'
import { pruneCache } from './cache.js'
import { buildSleepDayRecord } from './sleep.js'

const KEY = 'opengym:nutrition:v1'
const EMPTY = {
  entries: [], water: [], recentFoods: [], customFoods: [], goals: DEFAULT_GOALS,
  goalHistory: [], templates: [], shots: [], meet: null, caffeine: [],
  neuroFuel: {}, sleep: [], favorites: [], dayType: 'training',
  trainingGoals: DEFAULT_GOALS, restGoals: DEFAULT_GOALS,
}
const arr = a => (Array.isArray(a) ? a : [])
const round3 = x => Math.round((Number(x) || 0) * 1000) / 1000
const compactVec = v => (Array.isArray(v) ? v.map(round3) : [])
const strip = f => { const { hay, ...rest } = f; return rest.v ? { ...rest, v: compactVec(rest.v) } : rest }
const dedupeById = list => {
  const seen = new Set()
  const out = []
  for (const item of arr(list)) {
    if (!item || !item.id || seen.has(item.id)) continue
    seen.add(item.id)
    out.push(item)
  }
  return out
}
const compactEntries = list => arr(list).map(e => ({ ...e, v: compactVec(e.v) }))

// Pick the target that applied on `day` (YYYY-MM-DD): latest goalHistory entry with entry.day <= day,
// falling back to `fallbackGoals` (current goals) when no historical entry exists.
export function targetForDay(goalHistory, day, fallbackGoals = DEFAULT_GOALS) {
  const list = arr(goalHistory).filter(g => g && /^\d{4}-\d{2}-\d{2}$/.test(g.day))
  if (!list.length) return fallbackGoals
  let best = null
  for (const g of list) {
    if (g.day <= day && (!best || g.day >= best.day)) best = g
  }
  if (!best) return fallbackGoals
  return {
    kcal: Number(best.kcal) || fallbackGoals.kcal,
    p: Number(best.p) || fallbackGoals.p,
    c: Number(best.c) || fallbackGoals.c,
    f: Number(best.f) || fallbackGoals.f,
    water: Number(best.water) || fallbackGoals.water,
  }
}

function upsertGoalHistory(history, goals, day = dayKey(Date.now())) {
  const snapshot = { day, kcal: goals.kcal, p: goals.p, c: goals.c, f: goals.f, water: goals.water }
  return [...arr(history).filter(x => x && x.day !== day), snapshot]
    .sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .slice(-400)
}

const load = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    if (s && Array.isArray(s.entries)) {
      const goals = { ...DEFAULT_GOALS, ...s.goals }
      return {
        ...EMPTY,
        ...s,
        recentFoods: dedupeById(arr(s.recentFoods)),
        customFoods: dedupeById(arr(s.customFoods)),
        templates: arr(s.templates),
        shots: arr(s.shots),
        caffeine: arr(s.caffeine),
        sleep: arr(s.sleep),
        goalHistory: arr(s.goalHistory),
        neuroFuel: s.neuroFuel && typeof s.neuroFuel === 'object' ? s.neuroFuel : {},
        meet: cleanMeet(s.meet),
        favorites: dedupeById(arr(s.favorites)),
        dayType: s.dayType === 'rest' ? 'rest' : 'training',
        goals,
        trainingGoals: { ...DEFAULT_GOALS, ...(s.trainingGoals || s.goals) },
        restGoals: { ...DEFAULT_GOALS, ...(s.restGoals || s.goals) },
      }
    }
  } catch { /* start empty */ }
  return { ...EMPTY }
}

// Writes are batched and compacted (3-decimal vectors, no `hay` search cache, deduped lists).
let timer = 0
const write = () => {
  timer = 0
  const s = useNutrition.getState()
  try {
    localStorage.setItem(KEY, JSON.stringify({
      entries: compactEntries(s.entries),
      water: s.water,
      recentFoods: dedupeById(s.recentFoods).map(strip).slice(0, 30),
      customFoods: dedupeById(s.customFoods).map(strip),
      goals: s.goals,
      goalHistory: arr(s.goalHistory).slice(-400),
      templates: s.templates,
      shots: s.shots,
      meet: s.meet,
      caffeine: s.caffeine,
      neuroFuel: s.neuroFuel,
      sleep: s.sleep,
      favorites: dedupeById(s.favorites).map(strip).slice(0, 100),
      dayType: s.dayType,
      trainingGoals: s.trainingGoals,
      restGoals: s.restGoals,
    }))
  } catch { /* quota: keep in memory */ }
}
const save = () => { if (!timer) timer = setTimeout(write, 300) }
if (typeof window !== 'undefined') {
  const flush = () => { if (timer) { clearTimeout(timer); write() } }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() })
  // Auto-clear Open Nutrition / Open Food Facts cached items older than 2 days (never touches custom foods/favourites).
  const runPrune = () => { pruneCache().catch(() => {}) }
  if (typeof requestIdleCallback === 'function') requestIdleCallback(runPrune, { timeout: 5000 })
  else setTimeout(runPrune, 2000)
}
export const uid = () => Math.random().toString(36).slice(2, 10)

export const useNutrition = create((set, get) => ({
  ...load(),
  addEntry: (e, food) => {
    const entries = [...get().entries, { ...e, id: e.id || uid(), v: compactVec(e.v) }]
    const recentFoods = food ? [strip(food), ...get().recentFoods.filter(f => f.id !== food.id)].slice(0, 30) : get().recentFoods
    set({ entries, recentFoods }); save()
  },
  addEntries: list => {
    set({ entries: [...get().entries, ...list.map(e => ({ ...e, id: e.id || uid(), v: compactVec(e.v) }))] }); save()
  },
  updateEntry: (id, patch) => {
    set({ entries: get().entries.map(e => (e.id === id ? { ...e, ...patch, id } : e)) }); save()
  },
  // Edit a logged meal group: updates optional mealName and shifts all entries in that group to `newTime` (HH:MM) on `day`.
  editMealGroup: (ids, { name, time, day }) => {
    const idSet = new Set(ids)
    const targetDay = day || dayKey(Date.now())
    const nextAt = time && /^\d{2}:\d{2}$/.test(time) ? atOf(targetDay, time) : null
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 60) : undefined
    set({
      entries: get().entries.map(e => {
        if (!idSet.has(e.id)) return e
        const updated = { ...e }
        if (nextAt !== null) updated.at = nextAt
        if (cleanName !== undefined) {
          if (cleanName) updated.mealName = cleanName
          else delete updated.mealName
        }
        return updated
      }),
    })
    save()
  },
  removeEntry: id => { set({ entries: get().entries.filter(e => e.id !== id) }); save() },
  addWater: (ml, at = Date.now()) => { set({ water: [...get().water, { id: uid(), at, ml }] }); save() },
  undoWater: day => { const last = get().water.filter(x => x.at >= day.from && x.at < day.to).sort((a, b) => b.at - a.at)[0]; if (last) { set({ water: get().water.filter(x => x.id !== last.id) }); save() } },
  // Daily targets persist as a fixed baseline AND snapshot into goalHistory so past days retain their applicable target.
  setGoals: (g, targetDay) => {
    const goals = { ...get().goals, ...g }
    const day = targetDay || dayKey(Date.now())
    const goalHistory = upsertGoalHistory(get().goalHistory, goals, day)
    set({ goals, goalHistory, [get().dayType === 'rest' ? 'restGoals' : 'trainingGoals']: goals }); save()
  },
  setDayType: t => {
    const dayType = t === 'rest' ? 'rest' : 'training'
    const goals = dayType === 'rest' ? get().restGoals : get().trainingGoals
    const goalHistory = upsertGoalHistory(get().goalHistory, goals, dayKey(Date.now()))
    set({ dayType, goals, goalHistory }); save()
  },
  toggleFavorite: f => {
    const has = get().favorites.some(x => x.id === f.id)
    set({ favorites: has ? get().favorites.filter(x => x.id !== f.id) : [strip(f), ...get().favorites].slice(0, 100) }); save()
  },
  removeFavorite: id => {
    set({ favorites: get().favorites.filter(x => x.id !== id) }); save()
  },
  // My foods: custom foods and any food saved from search / Open Food Facts. Editing keeps favorites & recentFoods in sync.
  saveFood: f => {
    const food = strip({ ...f, id: f.id && f.custom ? f.id : 'c' + uid(), custom: true, src: f.src || 'My foods' })
    const rest = get().customFoods.filter(x => x.id !== food.id)
    set({
      customFoods: [food, ...rest],
      recentFoods: get().recentFoods.map(r => (r.id === food.id ? food : r)),
      favorites: get().favorites.map(r => (r.id === food.id ? food : r)),
    })
    save()
    return food
  },
  deleteFood: id => {
    set({
      customFoods: get().customFoods.filter(f => f.id !== id),
      recentFoods: get().recentFoods.filter(f => f.id !== id),
      favorites: get().favorites.filter(f => f.id !== id),
    })
    save()
  },

  // Saved meals and day templates (templates.js).
  saveTemplate: t => { set({ templates: [t, ...get().templates.filter(x => x.id !== t.id)].slice(0, MAX_TEMPLATES) }); save() },
  // Edit a saved meal's name and time; changing the time updates every ingredient in the template.
  updateTemplate: (id, { name, time, tag }) => {
    const cleanTime = time && /^\d{2}:\d{2}$/.test(time) ? time : null
    set({
      templates: get().templates.map(t => {
        if (t.id !== id) return t
        return {
          ...t,
          ...(name !== undefined && String(name).trim() ? { name: String(name).trim().slice(0, 60) } : {}),
          ...(tag ? { tag } : {}),
          items: cleanTime ? t.items.map(i => ({ ...i, t: cleanTime })) : t.items,
        }
      }),
    })
    save()
  },
  deleteTemplate: id => { set({ templates: get().templates.filter(t => t.id !== id) }); save() },
  touchTemplate: id => { set({ templates: get().templates.map(t => (t.id === id ? { ...t, used: Date.now() } : t)) }); save() },

  // Meet-week mode
  setMeet: m => { set({ meet: cleanMeet(m) }); save() },

  // NeuroFuel & sleep tracking (supports both legacy `{ day, hours, quality }` and multi-entry `{ day, hours, quality, entries }`).
  addCaffeine: ({ mg, source }) => { set({ caffeine: [...get().caffeine, { id: uid(), at: Date.now(), mg, source }].slice(-500) }); save() },
  removeCaffeine: id => { set({ caffeine: get().caffeine.filter(x => x.id !== id) }); save() },
  setNeuroFuel: patch => { set({ neuroFuel: { ...get().neuroFuel, ...patch } }); save() },
  logSleep: n => {
    set({ sleep: [...get().sleep.filter(x => x.day !== n.day), n].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-400) }); save()
  },
  addSleepEntry: (day, { start, end, quality = 'unknown' }) => {
    const existing = get().sleep.find(x => x.day === day)
    const prevEntries = Array.isArray(existing?.entries) ? existing.entries : []
    const rec = buildSleepDayRecord(day, [...prevEntries, { id: uid(), start, end, quality }], quality || existing?.quality || 'unknown')
    if (!rec.entries.length) return null
    set({ sleep: [...get().sleep.filter(x => x.day !== day), rec].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-400) })
    save()
    return rec
  },
  removeSleepEntry: (day, entryId) => {
    const existing = get().sleep.find(x => x.day === day)
    if (!existing) return
    const nextEntries = (existing.entries || []).filter(e => e.id !== entryId)
    if (!nextEntries.length) {
      set({ sleep: get().sleep.filter(x => x.day !== day) })
    } else {
      const rec = buildSleepDayRecord(day, nextEntries, existing.quality || 'unknown')
      set({ sleep: [...get().sleep.filter(x => x.day !== day), rec].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-400) })
    }
    save()
  },

  // Meal photo records.
  setShots: shots => { set({ shots }); save() },
  addShot: s => { set({ shots: [...get().shots, s] }); save() },
  removeShot: id => { set({ shots: get().shots.filter(s => s.id !== id) }); save() },

  // Diet backup import
  setData: d => {
    const dayType = d.dayType ?? get().dayType
    const trainingGoals = d.trainingGoals ?? get().trainingGoals, restGoals = d.restGoals ?? get().restGoals
    set({
      entries: d.entries, water: d.water, customFoods: d.customFoods, recentFoods: d.recentFoods,
      favorites: d.favorites ?? get().favorites, dayType, trainingGoals, restGoals,
      goals: d.trainingGoals || d.restGoals ? (dayType === 'rest' ? restGoals : trainingGoals) : d.goals,
      goalHistory: d.goalHistory ?? get().goalHistory,
      templates: d.templates ?? get().templates, meet: d.meet === undefined ? get().meet : d.meet,
      caffeine: d.caffeine ?? get().caffeine, sleep: d.sleep ?? get().sleep, neuroFuel: d.neuroFuel ?? get().neuroFuel,
    })
    save()
  },
}))

export { hhmm }
