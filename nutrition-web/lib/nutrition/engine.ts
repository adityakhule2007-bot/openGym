// Nutrition engine: pure functions, no React, no storage. Vectors are 33-element arrays aligned with KEYS.

export const KEYS = [
  'k', 'p', 'c', 'f',
  'fib', 'sug', 'sat', 'chol', 'o3', 'o6',
  'va', 'b1', 'b2', 'b3', 'b5', 'b6', 'b7', 'b9', 'b12', 'c_', 'd', 'e', 'kk',
  'ca', 'fe', 'mg', 'ph', 'kp', 'na', 'zn', 'cu', 'mn', 'se',
] as const

export type NutrientKey = (typeof KEYS)[number]
export const N = KEYS.length
export const IDX: Record<NutrientKey, number> = Object.fromEntries(
  KEYS.map((k, i) => [k, i])
) as Record<NutrientKey, number>

export interface NutrientMeta {
  l: string
  u: string
  g: 'vit' | 'min' | 'oth'
  t: number
  lim?: 1
}

export const META: Record<Exclude<NutrientKey, 'k' | 'p' | 'c' | 'f'>, NutrientMeta> = {
  fib: { l: 'Fiber', u: 'g', g: 'oth', t: 38 },
  sug: { l: 'Free sugars', u: 'g', g: 'oth', t: 50, lim: 1 },
  sat: { l: 'Saturated fat', u: 'g', g: 'oth', t: 25, lim: 1 },
  chol: { l: 'Cholesterol', u: 'mg', g: 'oth', t: 300, lim: 1 },
  o3: { l: 'Omega-3', u: 'g', g: 'oth', t: 1.6 },
  o6: { l: 'Omega-6', u: 'g', g: 'oth', t: 17 },
  va: { l: 'Vitamin A', u: 'µg', g: 'vit', t: 900 },
  b1: { l: 'Thiamine (B1)', u: 'mg', g: 'vit', t: 1.2 },
  b2: { l: 'Riboflavin (B2)', u: 'mg', g: 'vit', t: 1.3 },
  b3: { l: 'Niacin (B3)', u: 'mg', g: 'vit', t: 16 },
  b5: { l: 'Pantothenic acid (B5)', u: 'mg', g: 'vit', t: 5 },
  b6: { l: 'Vitamin B6', u: 'mg', g: 'vit', t: 1.3 },
  b7: { l: 'Biotin (B7)', u: 'µg', g: 'vit', t: 30 },
  b9: { l: 'Folate (B9)', u: 'µg', g: 'vit', t: 400 },
  b12: { l: 'Vitamin B12', u: 'µg', g: 'vit', t: 2.4 },
  c_: { l: 'Vitamin C', u: 'mg', g: 'vit', t: 90 },
  d: { l: 'Vitamin D', u: 'µg', g: 'vit', t: 15 },
  e: { l: 'Vitamin E', u: 'mg', g: 'vit', t: 15 },
  kk: { l: 'Vitamin K', u: 'µg', g: 'vit', t: 120 },
  ca: { l: 'Calcium', u: 'mg', g: 'min', t: 1000 },
  fe: { l: 'Iron', u: 'mg', g: 'min', t: 8 },
  mg: { l: 'Magnesium', u: 'mg', g: 'min', t: 420 },
  ph: { l: 'Phosphorus', u: 'mg', g: 'min', t: 700 },
  kp: { l: 'Potassium', u: 'mg', g: 'min', t: 3400 },
  na: { l: 'Sodium', u: 'mg', g: 'min', t: 2000, lim: 1 },
  zn: { l: 'Zinc', u: 'mg', g: 'min', t: 11 },
  cu: { l: 'Copper', u: 'mg', g: 'min', t: 0.9 },
  mn: { l: 'Manganese', u: 'mg', g: 'min', t: 2.3 },
  se: { l: 'Selenium', u: 'µg', g: 'min', t: 55 },
}

export const ORDER: Record<'vit' | 'min' | 'oth', Array<keyof typeof META>> = {
  vit: ['va', 'b1', 'b2', 'b3', 'b5', 'b6', 'b7', 'b9', 'b12', 'c_', 'd', 'e', 'kk'],
  min: ['ca', 'fe', 'mg', 'ph', 'kp', 'na', 'zn', 'cu', 'mn', 'se'],
  oth: ['fib', 'sug', 'sat', 'chol', 'o3', 'o6'],
}

export const GNAME: Record<'vit' | 'min' | 'oth', string> = {
  vit: 'Vitamins',
  min: 'Minerals',
  oth: 'Fiber, fats & sugars',
}

export interface NutritionGoals {
  kcal: number
  p: number
  c: number
  f: number
  water: number
}

export const DEFAULT_GOALS: NutritionGoals = {
  kcal: 2450,
  p: 155,
  c: 290,
  f: 70,
  water: 3000,
}

export const DEFAULT_REST_GOALS: NutritionGoals = {
  kcal: 2150,
  p: 155,
  c: 215,
  f: 72,
  water: 2750,
}

export type FoodCategory =
  | 'indian'
  | 'protein'
  | 'carbs'
  | 'fats'
  | 'produce'
  | 'supplements'
  | 'dining'
  | 'drinks'

export interface ServingDef {
  l: string
  g: number
}

export interface FoodItem {
  id: string
  n: string
  alt?: string
  brand?: string
  cat?: FoodCategory
  u: 'g' | 's'
  b: number
  s?: string
  sv?: ServingDef[]
  ean?: string
  src?: string
  v: number[]
  custom?: boolean
  recipe?: boolean
  partial?: boolean
  hay?: string
}

export interface DiaryEntry {
  id: string
  at: number
  name: string
  desc: string
  v: number[]
  mealOverride?: MealSlot
  quick?: boolean
}

export type MealSlot = 'Breakfast' | 'Lunch' | 'Snack' | 'Dinner' | 'Late night'

export interface WaterEntry {
  id: string
  at: number
  ml: number
}

export interface CaffeineEntry {
  id: string
  at: number
  mg: number
  source: string
}

export interface WorkoutLog {
  id: string
  d: string // YYYY-MM-DD
  name: string
  sets: number
  vol: number // kg
  start: number
  end: number
  muscles: string[]
}

export interface WeighIn {
  id: string
  d: string
  at: number
  w: number
}

export const zeros = (): number[] => new Array(N).fill(0)

export const makeVec = (partial: Partial<Record<NutrientKey, number>>): number[] => {
  const v = zeros()
  for (const [k, val] of Object.entries(partial)) {
    const idx = IDX[k as NutrientKey]
    if (idx !== undefined && Number.isFinite(val)) v[idx] = val as number
  }
  return v
}

export const addVec = (a: number[], b: number[]): number[] => {
  for (let i = 0; i < N; i++) a[i] += b[i] || 0
  return a
}

export const scaleVec = (v: number[], x: number): number[] => v.map((n) => (n || 0) * x)

const pad = (n: number) => (n < 10 ? '0' : '') + n

export const dayKey = (ms: number): string => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const todayISO = (): string => dayKey(Date.now())

export const addDaysISO = (iso: string, delta: number): string => {
  const [y, m, d] = iso.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + delta).getTime())
}

export const hhmm = (ms: number): string => {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export const atOf = (iso: string, time = '12:00'): number => {
  const [y, m, d] = iso.split('-').map(Number)
  const [h, mi] = (time || '12:00').split(':').map(Number)
  return new Date(y, m - 1, d, h || 0, mi || 0).getTime()
}

export const fmtQty = (q: number): string => String(Math.round(q * 100) / 100)

export const fmtNum = (x: number): string => {
  if (!Number.isFinite(x) || x <= 0) return '0'
  if (x >= 10) return String(Math.round(x))
  if (x >= 1) return String(Math.round(x * 10) / 10)
  return String(Math.round(x * 100) / 100)
}

export const safePct = (val: number, goal: number): number => {
  if (!Number.isFinite(goal) || goal <= 0) return 0
  return Math.max(0, (val / goal) * 100)
}

export interface UnitOption {
  id: string
  label: string
  per: number
}

export function unitsFor(food: FoodItem): UnitOption[] {
  if (food.u === 'g') {
    const u: UnitOption[] = (food.sv || [])
      .filter((x) => x.g > 0)
      .map((x, i) => ({ id: 's' + i, label: x.l, per: x.g }))
    u.push({ id: 'g', label: 'g', per: 1 }, { id: 'oz', label: 'oz', per: 28.3495 })
    return u
  }
  const out: UnitOption[] = [{ id: 's0', label: food.s || 'serving', per: 1 }]
  const m = (food.s || '').match(/(?:^|\()\s*(\d+(?:\.\d+)?)\s*g(?=\s*(?:\)|$|edible|cooked|raw|dry|\())/)
  const g = m ? Number(m[1]) : 0
  if (g > 0) out.push({ id: 'g', label: 'g', per: 1 / g }, { id: 'oz', label: 'oz', per: 28.3495 / g })
  return out
}

export function defaultAmount(food: FoodItem): { unit: string; qty: number } {
  const u = unitsFor(food)
  if (food.u === 'g' && !(food.sv || []).length) return { unit: 'g', qty: 100 }
  return { unit: u[0].id, qty: 1 }
}

export function entryFromUnit(
  food: FoodItem,
  qty: number,
  unit: UnitOption,
  at: number,
  id = ''
): DiaryEntry {
  const per = food.u === 'g' ? food.b || 100 : food.b || 1
  const x = (qty * unit.per) / per
  const desc =
    unit.id === 'g' || unit.id === 'oz'
      ? `${fmtQty(qty)} ${unit.label}`
      : `${fmtQty(qty)} × ${unit.label}`
  return { id, at, name: food.n, desc, v: scaleVec(food.v, x) }
}

export function entryFromMacros(
  name: string,
  kcal: number,
  p: number,
  c: number,
  f: number,
  at: number,
  id = '',
  mealOverride?: MealSlot
): DiaryEntry {
  const v = zeros()
  v[0] = kcal
  v[1] = p
  v[2] = c
  v[3] = f
  return { id, at, name, desc: '1 × quick add', v, mealOverride, quick: true }
}

export function dayTotals(entries: DiaryEntry[]): number[] {
  const t = zeros()
  for (const e of entries) addVec(t, e.v)
  return t
}

export function mealLabel(ms: number, override?: MealSlot): MealSlot {
  if (override) return override
  const h = new Date(ms).getHours()
  if (h < 5) return 'Late night'
  if (h < 11) return 'Breakfast'
  if (h < 15) return 'Lunch'
  if (h < 18) return 'Snack'
  if (h < 22) return 'Dinner'
  return 'Late night'
}

export function defaultTimeForMeal(slot: MealSlot): string {
  const map: Record<MealSlot, string> = {
    Breakfast: '08:30',
    Lunch: '13:00',
    Snack: '16:30',
    Dinner: '20:00',
    'Late night': '22:30',
  }
  return map[slot] || '12:00'
}

export const entryQty = (e: DiaryEntry): number | null => {
  const m = /^(\d+(?:\.\d+)?)\s/.exec(e.desc || '')
  return m && parseFloat(m[1]) > 0 ? parseFloat(m[1]) : null
}

export function rescaleEntry(e: DiaryEntry, qty: number): DiaryEntry | null {
  const old = entryQty(e)
  if (!old || !Number.isFinite(qty) || qty <= 0 || qty > 100000) return null
  const prefix = e.desc.match(/^\S+/)?.[0] || ''
  return {
    ...e,
    desc: fmtQty(qty) + e.desc.slice(prefix.length),
    v: scaleVec(e.v, qty / old),
  }
}

export function buildCustomFood(params: {
  id?: string
  name: string
  brand?: string
  servingLabel?: string
  servingG?: number | string
  basis?: 'serving' | '100'
  values: Record<string, string | number | undefined>
  extra?: Array<{ l: string; g: string | number }>
  ean?: string
  cat?: FoodCategory
}): FoodItem {
  const g = Number(params.servingG) > 0 ? Number(params.servingG) : 100
  const mul = params.basis === 'serving' ? 100 / g : 1
  const v = zeros()
  for (const k of KEYS) {
    const raw = params.values[k]
    const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? ''))
    if (Number.isFinite(n) && n >= 0) v[IDX[k]] = n * mul
  }
  const sv: ServingDef[] = [
    { l: (params.servingLabel || '1 serving').trim(), g },
    ...(params.extra || [])
      .filter((e) => e.l && Number(e.g) > 0)
      .map((e) => ({ l: e.l.trim(), g: Number(e.g) })),
  ]
  const cleanName = params.name.trim()
  const cleanBrand = (params.brand || '').trim()
  return {
    id: params.id || 'my-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    n: cleanName,
    brand: cleanBrand,
    cat: params.cat,
    u: 'g',
    b: 100,
    sv,
    v,
    ean: String(params.ean || '').replace(/\D/g, '').slice(0, 14),
    src: 'My foods',
    custom: true,
    hay: `${cleanName} ${cleanBrand}`.toLowerCase(),
  }
}

export function valuesPer(food: FoodItem, grams: number): Record<string, string> {
  const out: Record<string, string> = {}
  const base = food.u === 'g' ? food.b || 100 : 1
  const factor = food.u === 'g' ? grams / base : 1
  KEYS.forEach((k, i) => {
    const x = (food.v[i] || 0) * factor
    if (x > 0) out[k] = String(Math.round(x * 1000) / 1000)
  })
  return out
}

// Convert form values cleanly when toggling between per-serving and per-100g (fixes original bug!)
export function convertBasisValues(
  vals: Record<string, string>,
  fromBasis: 'serving' | '100',
  toBasis: 'serving' | '100',
  servingG: number
): Record<string, string> {
  if (fromBasis === toBasis || !(servingG > 0)) return vals
  const factor = fromBasis === 'serving' ? 100 / servingG : servingG / 100
  const next: Record<string, string> = {}
  for (const [k, raw] of Object.entries(vals)) {
    if (raw === '' || raw == null) continue
    const n = parseFloat(raw)
    if (Number.isFinite(n) && n >= 0) {
      next[k] = String(Math.round(n * factor * 100) / 100)
    }
  }
  return next
}

// Build a reusable recipe FoodItem from multiple ingredients
export function buildRecipeFood(params: {
  name: string
  servings: number
  ingredients: Array<{ food: FoodItem; qty: number; unit: UnitOption }>
}): FoodItem {
  const totalVec = zeros()
  let totalGrams = 0
  for (const item of params.ingredients) {
    const per = item.food.u === 'g' ? item.food.b || 100 : item.food.b || 1
    const factor = (item.qty * item.unit.per) / per
    addVec(totalVec, scaleVec(item.food.v, factor))
    if (item.food.u === 'g') totalGrams += item.qty * item.unit.per
    else totalGrams += item.qty * 100
  }
  const servings = Math.max(1, params.servings || 1)
  const perServingGrams = Math.max(1, Math.round(totalGrams / servings))
  const per100g = scaleVec(totalVec, 100 / Math.max(1, totalGrams))
  return {
    id: 'rec-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    n: params.name.trim() || 'Custom Recipe',
    u: 'g',
    b: 100,
    sv: [
      { l: `1 serving (${perServingGrams} g)`, g: perServingGrams },
      { l: `Full batch (${servings} srv)`, g: Math.max(1, Math.round(totalGrams)) },
    ],
    v: per100g,
    src: 'Recipe',
    custom: true,
    recipe: true,
    hay: params.name.trim().toLowerCase(),
  }
}

// Search foods
export function scoreFood(hay: string, words: string[]): number {
  let s = 0
  for (const w of words) {
    const i = hay.indexOf(w)
    if (i < 0) return 0
    s += i === 0 ? 6 : hay.charAt(i - 1) === ' ' ? 4 : 1
  }
  return s
}

export function searchFoods(
  core: FoodItem[],
  query: string,
  limit = 40,
  mine: FoodItem[] = [],
  category?: FoodCategory | 'all'
): FoodItem[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const filterCat = (f: FoodItem) => !category || category === 'all' || f.cat === category
  if (!words.length) {
    return [...mine, ...core].filter(filterCat).slice(0, limit)
  }
  const out: Array<{ s: number; f: FoodItem }> = []
  for (const f of mine) {
    if (!filterCat(f)) continue
    const h = f.hay || `${f.n} ${f.brand || ''} ${f.alt || ''}`.toLowerCase()
    const s = scoreFood(h, words)
    if (s) out.push({ s: s + 8, f })
  }
  for (const f of core) {
    if (!filterCat(f)) continue
    const h = f.hay || `${f.n} ${f.alt || ''} ${f.brand || ''}`.toLowerCase()
    const s = scoreFood(h, words)
    if (s) out.push({ s: s + 3 - f.n.length / 120, f })
  }
  out.sort((a, b) => b.s - a.s)
  return out.slice(0, limit).map((o) => o.f)
}

// Natural Language Meal Parser: "2 eggs, 150g chicken breast, 1 cup rice and 1 banana"
export interface ParsedMealItem {
  raw: string
  food: FoodItem
  qty: number
  unit: UnitOption
  confidence: 'high' | 'medium'
}

const WORD_NUMS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  half: 0.5, quarter: 0.25, couple: 2,
}

export function parseMealText(input: string, foods: FoodItem[]): ParsedMealItem[] {
  const cleaned = input
    .replace(/\bwith\b|\band\b|\bplus\b|\+/gi, ',')
    .replace(/\n+/g, ',')
  const chunks = cleaned
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)

  const results: ParsedMealItem[] = []
  for (const raw of chunks) {
    let text = raw.toLowerCase().trim()
    let qty = 1
    let explicitUnit: string | null = null

    // Match leading number + optional unit (e.g. "150g", "2 cups", "1.5 scoops", "half avocado")
    const numMatch = text.match(
      /^(\d+(?:\.\d+)?|\d+\/\d+|a|an|one|two|three|four|five|six|half|quarter)\s*(g|gm|gms|grams?|kg|ml|l|oz|cups?|bowls?|katori|scoops?|tbsp|tablespoons?|tsp|teaspoons?|slices?|pieces?|pcs?|servings?|plates?|glasses?|bottles?|cans?|bars?|rotis?|chapatis?|eggs?)?\b\s*(?:of\s+)?(.*)$/i
    )

    if (numMatch) {
      const rawNum = numMatch[1].toLowerCase()
      if (rawNum.includes('/')) {
        const [a, b] = rawNum.split('/').map(Number)
        qty = b ? a / b : 1
      } else if (WORD_NUMS[rawNum] !== undefined) {
        qty = WORD_NUMS[rawNum]
      } else {
        qty = parseFloat(rawNum) || 1
      }
      if (numMatch[2]) {
        const u = numMatch[2].toLowerCase()
        // If the unit itself is a food word (e.g. "2 rotis", "3 eggs"), keep it in the query!
        if (/^(rotis?|chapatis?|eggs?)$/.test(u)) {
          text = `${u} ${numMatch[3] || ''}`.trim()
        } else {
          explicitUnit = u
          text = (numMatch[3] || '').trim()
        }
      } else {
        text = (numMatch[3] || '').trim()
      }
    }

    if (!text) continue

    // Normalize plurals softly for matching
    const searchStr = text.replace(/\b(\w{4,})s\b/g, '$1')
    const matches = searchFoods(foods, text, 3).length
      ? searchFoods(foods, text, 3)
      : searchFoods(foods, searchStr, 3)

    if (!matches.length) continue
    const food = matches[0]
    const units = unitsFor(food)
    let chosenUnit = units[0]

    if (explicitUnit) {
      if (/^(g|gm|gms|grams?|ml)$/.test(explicitUnit)) {
        chosenUnit = units.find((u) => u.id === 'g') || units[0]
      } else if (explicitUnit === 'kg' || explicitUnit === 'l') {
        chosenUnit = units.find((u) => u.id === 'g') || units[0]
        qty = qty * 1000
      } else if (explicitUnit === 'oz') {
        chosenUnit = units.find((u) => u.id === 'oz') || units[0]
      } else {
        const normU = explicitUnit.replace(/s$/, '')
        const matchedU = units.find((u) => u.label.toLowerCase().includes(normU))
        if (matchedU) chosenUnit = matchedU
      }
    } else if (food.u === 'g' && !(food.sv || []).length && qty <= 10) {
      // No serving defined and small number -> assume 100g servings
      chosenUnit = units.find((u) => u.id === 'g') || units[0]
      qty = qty * 100
    }

    results.push({
      raw,
      food,
      qty: Math.round(qty * 100) / 100,
      unit: chosenUnit,
      confidence: matches.length === 1 || food.n.toLowerCase().includes(text) ? 'high' : 'medium',
    })
  }
  return results
}

// Restaurant / Dining Out Plate Estimator
export interface PlateEstimateInput {
  presetId: string
  portion: 'small' | 'regular' | 'large'
  style: 'light' | 'balanced' | 'rich'
  extraProtein: boolean
  customName?: string
}

export const PLATE_PRESETS = [
  { id: 'thali', label: 'Indian Thali (Roti, Dal, Sabzi, Rice)', base: { k: 680, p: 24, c: 96, f: 21, fib: 12, na: 980, fe: 4.5, ca: 210, kp: 780 } },
  { id: 'biryani', label: 'Chicken / Paneer Biryani Bowl', base: { k: 640, p: 32, c: 76, f: 22, fib: 5, na: 1050, fe: 3.2, kp: 540 } },
  { id: 'protein-bowl', label: 'Grill / Burrito Protein Bowl', base: { k: 610, p: 44, c: 62, f: 19, fib: 11, na: 920, kp: 820, mg: 95 } },
  { id: 'burger-meal', label: 'Burger + Side Fries', base: { k: 840, p: 30, c: 88, f: 40, fib: 6, sat: 13, na: 1350 } },
  { id: 'pasta', label: 'Pasta / Noodles Plate', base: { k: 590, p: 20, c: 84, f: 18, fib: 5, na: 880 } },
  { id: 'salad-bowl', label: 'Loaded Salad + Dressing', base: { k: 390, p: 26, c: 28, f: 19, fib: 8, va: 420, c_: 48, kp: 720, na: 640 } },
  { id: 'cafe-drink', label: 'Cafe Latte / Frappe / Smoothie', base: { k: 260, p: 9, c: 38, f: 8, sug: 28, ca: 240 } },
  { id: 'pizza', label: 'Pizza (2–3 Restaurant Slices)', base: { k: 720, p: 28, c: 86, f: 29, sat: 12, na: 1420, ca: 380 } },
] as const

export function estimatePlateMeal(input: PlateEstimateInput): {
  name: string
  desc: string
  v: number[]
} {
  const preset = PLATE_PRESETS.find((p) => p.id === input.presetId) || PLATE_PRESETS[0]
  const portionMul = input.portion === 'small' ? 0.72 : input.portion === 'large' ? 1.35 : 1
  const oilBonusF = input.style === 'light' ? -5 : input.style === 'rich' ? 14 : 0
  const extraP = input.extraProtein ? 24 : 0

  const v = makeVec(preset.base)
  for (let i = 0; i < N; i++) v[i] *= portionMul
  v[IDX.f] = Math.max(2, v[IDX.f] + oilBonusF)
  v[IDX.p] += extraP
  v[IDX.k] = Math.round(4 * v[IDX.p] + 4 * v[IDX.c] + 9 * v[IDX.f])

  const styleTag = input.style === 'light' ? 'grilled/light' : input.style === 'rich' ? 'creamy/rich' : 'standard'
  return {
    name: input.customName?.trim() || preset.label,
    desc: `1 × ${input.portion} · ${styleTag}${input.extraProtein ? ' + extra protein' : ''}`,
    v,
  }
}

// Open Food Facts parser (bug-fixed: allows pure fats/oils up to 940 kcal/100g)
const OFF_MAP: Record<string, [string, number]> = {
  p: ['proteins', 1],
  c: ['carbohydrates', 1],
  f: ['fat', 1],
  fib: ['fiber', 1],
  sug: ['sugars', 1],
  sat: ['saturated-fat', 1],
  chol: ['cholesterol', 1e3],
  o3: ['omega-3-fat', 1],
  o6: ['omega-6-fat', 1],
  va: ['vitamin-a', 1e6],
  b1: ['vitamin-b1', 1e3],
  b2: ['vitamin-b2', 1e3],
  b3: ['vitamin-pp', 1e3],
  b5: ['pantothenic-acid', 1e3],
  b6: ['vitamin-b6', 1e3],
  b7: ['biotin', 1e6],
  b9: ['vitamin-b9', 1e6],
  b12: ['vitamin-b12', 1e6],
  c_: ['vitamin-c', 1e3],
  d: ['vitamin-d', 1e6],
  e: ['vitamin-e', 1e3],
  kk: ['vitamin-k', 1e6],
  ca: ['calcium', 1e3],
  fe: ['iron', 1e3],
  mg: ['magnesium', 1e3],
  ph: ['phosphorus', 1e3],
  kp: ['potassium', 1e3],
  na: ['sodium', 1e3],
  zn: ['zinc', 1e3],
  cu: ['copper', 1e3],
  mn: ['manganese', 1e3],
  se: ['selenium', 1e6],
}

function pullOFF(n: Record<string, unknown>, suf: '_100g' | '_serving') {
  const num = (k: string) => {
    const raw = n[k + suf]
    if (raw === undefined || raw === null || raw === '') return null
    const x = Number(raw)
    return Number.isFinite(x) && x >= 0 ? x : null
  }
  const v = zeros()
  let any = false
  let kcal = num('energy-kcal')
  if (kcal == null) {
    const kj = num('energy') ?? num('energy-kj')
    kcal = kj != null ? kj / 4.184 : null
  }
  for (const [key, [off, mul]] of Object.entries(OFF_MAP)) {
    const x = num(off)
    if (x != null) {
      v[IDX[key as NutrientKey]] = x * mul
      any = true
    }
  }
  if (!v[IDX.na]) {
    const salt = num('salt')
    if (salt != null) {
      v[IDX.na] = salt * 400
      any = true
    }
  }
  return { v, kcal, any }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function foodFromOFF(p: any): FoodItem | null {
  if (!p) return null
  const name = String(p.product_name || p.generic_name || '').trim()
  if (!name) return null
  const n = p.nutriments || {}
  const q = Number(p.serving_quantity)
  const servingG = q > 0 && q < 2000 ? q : 0
  let { v, kcal, any } = pullOFF(n, '_100g')
  let perServing = false
  if (kcal == null && !any) {
    const s = pullOFF(n, '_serving')
    if (s.kcal == null && !s.any) return null
    if (servingG) {
      const k = 100 / servingG
      v = s.v.map((x) => x * k)
      kcal = s.kcal == null ? null : s.kcal * k
    } else {
      v = s.v
      kcal = s.kcal
      perServing = true
    }
  }
  let partial = false
  if (kcal == null) {
    kcal = 4 * (v[1] + v[2]) + 9 * v[3]
    partial = true
  }
  v[0] = kcal
  if (!partial && kcal > 0 && v[1] + v[2] + v[3] === 0) partial = true
  if (
    perServing
      ? v[0] > 3500 || v[1] > 500 || v[2] > 500 || v[3] > 500
      : v[0] > 940 || v[1] > 108 || v[2] > 108 || v[3] > 108
  ) {
    return null
  }
  const brand = String(p.brands || '').split(',')[0].trim()
  const base = {
    id: 'off-' + (p.code || name),
    n: brand ? `${name} (${brand})` : name,
    brand,
    ean: String(p.code || ''),
    src: 'Open Food Facts',
    v,
    partial,
    hay: `${name} ${brand}`.toLowerCase(),
  }
  if (perServing) {
    return { ...base, u: 's', b: 1, s: String(p.serving_size || '1 serving').slice(0, 80), sv: [] }
  }
  return {
    ...base,
    u: 'g',
    b: 100,
    sv: servingG ? [{ l: String(p.serving_size || `${servingG} g`), g: servingG }] : [],
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function draftFromOFF(p: any): Partial<FoodItem> | null {
  if (!p) return null
  const name = String(p.product_name || p.generic_name || '').trim()
  const q = Number(p.serving_quantity)
  return {
    n: name,
    brand: String(p.brands || '').split(',')[0].trim(),
    ean: String(p.code || ''),
    sv: q > 0 && q < 2000 ? [{ l: String(p.serving_size || `${q} g`), g: q }] : [],
  }
}

// Training Load & Post-Workout Fuel
export interface SessionLoad {
  vol: number
  sets: number
  min: number
  end: number | null
}

export function sessionLoad(w: WorkoutLog): SessionLoad {
  const min =
    Number.isFinite(w.end) && Number.isFinite(w.start) && w.end > w.start
      ? Math.min(240, (w.end - w.start) / 60000)
      : 50
  return {
    vol: w.vol || 0,
    sets: w.sets || 0,
    min,
    end: Number.isFinite(w.end) ? w.end : null,
  }
}

export function postWorkoutFuel(load: SessionLoad, kgBody = 75) {
  const strain = Math.min(1.5, Math.max(0.5, load.sets / 18 + load.min / 120))
  return {
    carbs: Math.round((kgBody * (0.6 + 0.6 * strain)) / 5) * 5,
    protein: Math.max(25, Math.round((kgBody * 0.4) / 5) * 5),
    sodiumMg: load.min > 60 ? 500 : 300,
  }
}

const sumIdx = (arr: DiaryEntry[], i: number) => arr.reduce((a, e) => a + (e.v[i] || 0), 0)

export interface CoachTip {
  id: string
  level: 'now' | 'info'
  title: string
  text: string
}

export function coachTips(params: {
  entries: DiaryEntry[]
  waterMl?: number
  goals?: NutritionGoals
  now?: number
  workouts?: WorkoutLog[]
  bodyKg?: number
  plannedToday?: boolean
}): CoachTip[] {
  const {
    entries,
    waterMl = 0,
    goals = DEFAULT_GOALS,
    now = Date.now(),
    workouts = [],
    bodyKg = 75,
    plannedToday = false,
  } = params

  const tips: CoachTip[] = []
  const dNow = new Date(now)
  const hour = dNow.getHours() + dNow.getMinutes() / 60
  const today = dayKey(now)
  const carbs = sumIdx(entries, IDX.c)
  const protein = sumIdx(entries, IDX.p)
  const kcal = sumIdx(entries, IDX.k)
  const lastCarbAt = entries
    .filter((e) => (e.v[IDX.c] || 0) >= 15)
    .reduce((m, e) => Math.max(m, e.at), 0)

  const todays = workouts.filter((w) => w.d === today)
  const loads = todays.map(sessionLoad)
  const done = loads.filter((l) => l.end).sort((a, b) => (b.end || 0) - (a.end || 0))[0]

  if (done && done.end) {
    const fuel = postWorkoutFuel(done, bodyKg)
    const after = entries.filter((e) => e.at >= done.end! - 15 * 60000)
    const gotC = sumIdx(after, IDX.c)
    const gotP = sumIdx(after, IDX.p)
    const mins = Math.max(1, Math.round((now - done.end) / 60000))
    if (gotC < fuel.carbs * 0.7 || gotP < fuel.protein * 0.7) {
      tips.push({
        id: 'post',
        level: mins < 180 ? 'now' : 'info',
        title: 'Post-workout fuel window',
        text: `Training finished ${mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago. Aim for ~${Math.max(0, Math.round(fuel.carbs - gotC))} g carbs and ${Math.max(0, Math.round(fuel.protein - gotP))} g protein next${done.min > 60 ? ', plus electrolytes' : ''}.`,
      })
    }
  } else if (plannedToday) {
    const gap = lastCarbAt ? (now - lastCarbAt) / 3600000 : Infinity
    if (gap > 3) {
      tips.push({
        id: 'pre',
        level: 'now',
        title: 'Fuel before training',
        text: `A session is planned and your last carb meal was ${lastCarbAt ? `${Math.round(gap)} h ago` : 'not logged today'}. Have 40–60 g carbs (rice, banana, oats, roti) 1–2 h before lifting.`,
      })
    }
  }

  if (goals.c > 0) {
    if (hour >= 11 && carbs < goals.c * 0.15) {
      tips.push({
        id: 'carbs',
        level: 'now',
        title: carbs < 5 ? 'No carbs logged yet' : 'Carbs are low so far',
        text: `${Math.round(carbs)} g of ${goals.c} g. Add ~${Math.round(Math.min(80, goals.c * 0.25))} g from rice, roti, oats, potato, or fruit.`,
      })
    } else if (hour >= 18 && carbs < goals.c * 0.6) {
      tips.push({
        id: 'carbs2',
        level: 'info',
        title: 'Carbs are behind pace',
        text: `${Math.round(goals.c - carbs)} g carbs left today. A carb-rich dinner supports glycogen recovery and sleep.`,
      })
    }
  }

  const frac = Math.min(1, Math.max(0, (hour - 7) / 16))
  if (goals.p > 0 && frac > 0.35 && protein < goals.p * frac * 0.7) {
    tips.push({
      id: 'protein',
      level: 'info',
      title: 'Protein is behind pace',
      text: `${Math.round(protein)} g so far (~${Math.round(goals.p * frac)} g on pace). Aim for 30–40 g in your next meal (eggs, chicken, paneer, curd, whey).`,
    })
  }

  if (goals.water > 0 && frac > 0.3 && waterMl < goals.water * frac * 0.7) {
    tips.push({
      id: 'water',
      level: 'info',
      title: 'Hydration behind pace',
      text: `${(waterMl / 1000).toFixed(1)} L of ${(goals.water / 1000).toFixed(1)} L logged. Drink 250–500 ml now.`,
    })
  }

  const kp = sumIdx(entries, IDX.kp)
  const mg = sumIdx(entries, IDX.mg)
  if (hour >= 17 && kp < 1800) {
    tips.push({
      id: 'k',
      level: 'info',
      title: 'Potassium is low',
      text: `${Math.round(kp)} mg of ${META.kp.t} mg. Banana, coconut water, potato, dal, curd, or spinach will close the gap.`,
    })
  }
  if (hour >= 18 && mg < 200) {
    tips.push({
      id: 'mg',
      level: 'info',
      title: 'Magnesium is low',
      text: 'Nuts, seeds, oats, spinach, or a magnesium supplement support muscle relaxation and sleep.',
    })
  }

  if (!entries.length && hour >= 9) {
    tips.push({
      id: 'log',
      level: 'info',
      title: 'Start your day log',
      text: 'Log your first meal via Search, Smart Text, Barcode, or Recipe Builder to activate live coaching.',
    })
  }
  if (goals.kcal > 0 && kcal > goals.kcal * 1.1) {
    tips.push({
      id: 'over',
      level: 'info',
      title: 'Above calorie target',
      text: 'No stress — keep the next meal protein-forward and lighter, or balance across the week.',
    })
  }

  return tips
}

// ---------------------------------------------------------------- NeuroFuel Engine (with midnight-rollover fix!)
export interface NeuroFuelConfig {
  sessionTime: string
  bedtime: string
  caffeineCutoffHours: number
  caffeineHalfLife: number
  caffeineLimit: number
  sleepHours: string
  sleepQuality: 'unknown' | 'poor' | 'average' | 'good'
  sleepLoggedAt?: number
}

export const DEFAULT_NEUROFUEL: NeuroFuelConfig = {
  sessionTime: '17:00',
  bedtime: '23:00',
  caffeineCutoffHours: 8,
  caffeineHalfLife: 5,
  caffeineLimit: 400,
  sleepHours: '7.5',
  sleepQuality: 'good',
}

export function nextBedtimeMs(bedtime: string, now = Date.now()): number {
  const [h, m] = String(bedtime || '23:00').split(':').map(Number)
  const d = new Date(now)
  d.setHours(h || 23, m || 0, 0, 0)
  // Fix: if bedtime is already in the past (e.g. bedtime 00:30 or current time 23:30), advance to tomorrow!
  if (d.getTime() <= now) {
    d.setDate(d.getDate() + 1)
  }
  return d.getTime()
}

export function caffeineRemainingMg(
  caffeine: CaffeineEntry[],
  atMs: number,
  halfLifeHours = 5
): number {
  const hl = Math.max(1, halfLifeHours || 5)
  let total = 0
  for (const c of caffeine) {
    if (c.at > atMs) continue
    const hrs = (atMs - c.at) / 3600000
    if (hrs > 36) continue
    total += c.mg * Math.pow(0.5, hrs / hl)
  }
  return total
}

export function analyseNeuroFuel(params: {
  entries: DiaryEntry[]
  caffeine: CaffeineEntry[]
  workouts: WorkoutLog[]
  bodyKg: number
  goals: NutritionGoals
  config: NeuroFuelConfig
  plannedToday: boolean
  now?: number
}) {
  const { entries, caffeine, workouts, goals, config, plannedToday, now = Date.now() } = params
  const today = dayKey(now)
  const todayEntries = entries.filter((e) => dayKey(e.at) === today)
  const tot = dayTotals(todayEntries)

  // Last 7 days comparison
  const last7: string[] = []
  for (let i = 0; i < 7; i++) last7.push(addDaysISO(today, -i))
  const workoutDays = new Set(workouts.map((w) => w.d))

  let tDays = 0
  let rDays = 0
  let loggedDays = 0
  const tSum = { kcal: 0, p: 0, c: 0 }
  const rSum = { kcal: 0, p: 0, c: 0 }

  for (const d of last7) {
    const de = entries.filter((e) => dayKey(e.at) === d)
    if (!de.length) continue
    loggedDays++
    const dt = dayTotals(de)
    if (workoutDays.has(d)) {
      tDays++
      tSum.kcal += dt[0]
      tSum.p += dt[1]
      tSum.c += dt[2]
    } else {
      rDays++
      rSum.kcal += dt[0]
      rSum.p += dt[1]
      rSum.c += dt[2]
    }
  }

  const trainingDaysCount = last7.filter((d) => workoutDays.has(d)).length
  const dataQuality = loggedDays >= 5 ? 'High' : loggedDays >= 2 ? 'Moderate' : 'Building'

  const sessionAt = atOf(today, config.sessionTime || '17:00')
  const todayW = workouts.filter((w) => w.d === today)
  const todayLoads = todayW.length ? sessionLoad(todayW[todayW.length - 1]) : null

  const todaysCaf = caffeine.filter((x) => dayKey(x.at) === today)
  const caffeineTotal = todaysCaf.reduce((a, b) => a + b.mg, 0)
  const caffeineEstimate = caffeineRemainingMg(caffeine, now, config.caffeineHalfLife)
  const bedMs = nextBedtimeMs(config.bedtime, now)
  const caffeineAtBed = caffeineRemainingMg(caffeine, bedMs, config.caffeineHalfLife)
  const cutoffMs = bedMs - (config.caffeineCutoffHours || 8) * 3600000
  const pastCutoff = now >= cutoffMs

  const nextCaffeineText = pastCutoff
    ? `Past your ${config.caffeineCutoffHours}h bedtime cutoff (${hhmm(cutoffMs)}). Skip caffeine to protect deep sleep.`
    : caffeineTotal >= config.caffeineLimit
      ? `Reached your ${config.caffeineLimit} mg daily cap. Switch to water or electrolytes.`
      : `Safe window open until ${hhmm(cutoffMs)} (${Math.max(0, Math.round(config.caffeineLimit - caffeineTotal))} mg remaining under cap).`

  const recs: Array<{ id: string; level: 'now' | 'info'; title: string; text: string; reason: string }> = []

  if (plannedToday && now < sessionAt) {
    const hrsUntil = (sessionAt - now) / 3600000
    if (hrsUntil <= 3) {
      recs.push({
        id: 'pre-carb',
        level: 'now',
        title: 'Pre-session glycogen top-up',
        text: `Session in ~${Math.max(0.5, Math.round(hrsUntil * 10) / 10)} h. Prioritize 40–60 g easy-digesting carbs (banana, rice, oats) + 20–30 g lean protein.`,
        reason: `Anchored to your ${config.sessionTime} planned start`,
      })
    }
  }

  if (caffeineAtBed > 60) {
    recs.push({
      id: 'caf-bed',
      level: 'now',
      title: 'Elevated bedtime caffeine',
      text: `~${Math.round(caffeineAtBed)} mg estimated active at ${config.bedtime}. Avoid additional stimulants today.`,
      reason: `Calculated with ${config.caffeineHalfLife}h half-life model`,
    })
  }

  const sleepH = parseFloat(config.sleepHours || '')
  if (Number.isFinite(sleepH) && sleepH > 0 && sleepH < 6.5) {
    recs.push({
      id: 'sleep-low',
      level: 'info',
      title: 'Short sleep recovery focus',
      text: `Logged ${sleepH} h sleep. Keep protein high and avoid stacking late caffeine to compensate.`,
      reason: 'Based on your latest sleep check-in',
    })
  }

  if (goals.p - tot[1] > 40) {
    recs.push({
      id: 'p-gap',
      level: 'info',
      title: 'Close protein target cleanly',
      text: `${Math.round(goals.p - tot[1])} g protein left today. Split across your remaining meals for better muscle protein synthesis.`,
      reason: `${Math.round(tot[1])} g / ${goals.p} g logged today`,
    })
  }

  if (!recs.length) {
    recs.push({
      id: 'on-track',
      level: 'info',
      title: 'Fueling & timing look balanced',
      text: 'Your macro pace, session timing, and caffeine clearance are aligned for today.',
      reason: 'Local on-device evaluation',
    })
  }

  return {
    dataQuality,
    trainingDays: trainingDaysCount,
    loggedDays,
    sessionAt,
    todayLoads,
    kcalLeft: Math.max(0, goals.kcal - tot[0]),
    pLeft: Math.max(0, goals.p - tot[1]),
    cLeft: Math.max(0, goals.c - tot[2]),
    trainingDayAvg: {
      kcal: tDays ? tSum.kcal / tDays : null,
      protein: tDays ? tSum.p / tDays : null,
      carbs: tDays ? tSum.c / tDays : null,
    },
    restDayAvg: {
      kcal: rDays ? rSum.kcal / rDays : null,
      protein: rDays ? rSum.p / rDays : null,
      carbs: rDays ? rSum.c / rDays : null,
    },
    caffeineTotal,
    caffeineEstimate,
    caffeineAtBed,
    bedMs,
    nextCaffeine: { text: nextCaffeineText, pastCutoff },
    recs,
  }
}
