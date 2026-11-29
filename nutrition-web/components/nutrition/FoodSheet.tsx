'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Globe,
  Image as ImageIcon,
  Minus,
  Pencil,
  Plus,
  ScanBarcode,
  Search,
  Sparkles,
  Star,
  Trash2,
  Utensils,
  WifiOff,
  X,
  Zap,
} from 'lucide-react'
import { barcodeProblem, classifyBarcode, looksLikeBarcode } from '@/lib/nutrition/barcode'
import {
  FoodCategory,
  FoodItem,
  GNAME,
  IDX,
  META,
  MealSlot,
  ORDER,
  PLATE_PRESETS,
  ParsedMealItem,
  UnitOption,
  atOf,
  buildRecipeFood,
  defaultAmount,
  draftFromOFF,
  entryFromMacros,
  entryFromUnit,
  estimatePlateMeal,
  fmtNum,
  fmtQty,
  foodFromOFF,
  hhmm,
  parseMealText,
  searchFoods,
  unitsFor,
} from '@/lib/nutrition/engine'
import { SAMPLE_BARCODES } from '@/lib/nutrition/foods-db'
import { useNutrition } from '@/lib/nutrition/store'
import { CustomFoodForm } from './CustomFoodForm'
import type { FoodSheetMode } from './DiaryTab'

const CATEGORIES: Array<{ id: FoodCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'indian', label: 'Indian / IFCT' },
  { id: 'protein', label: 'Protein' },
  { id: 'carbs', label: 'Carbs' },
  { id: 'fats', label: 'Healthy Fats' },
  { id: 'produce', label: 'Produce' },
  { id: 'supplements', label: 'Supplements' },
  { id: 'dining', label: 'Dining' },
  { id: 'drinks', label: 'Drinks' },
]

const SMART_EXAMPLES = [
  '2 whole eggs, 2 roti, 1 bowl dal tadka and 1 banana',
  '1 scoop whey protein, 50g oats, 250ml milk, 1 tbsp peanut butter',
  '150g chicken breast, 1 cup white rice, 1 cup steamed broccoli',
  '1 plate poha, 1 cup curd and 10 almonds',
]

function foodBlurb(f: FoodItem) {
  const sv = f.u === 'g' ? f.sv?.[0] : null
  const kcal = Math.round(f.u === 'g' ? (sv ? (f.v[0] * sv.g) / 100 : f.v[0]) : f.v[0])
  const p = Math.round(f.u === 'g' ? (sv ? (f.v[1] * sv.g) / 100 : f.v[1]) : f.v[1])
  return `${f.u === 'g' ? (sv ? sv.l : '100 g') : f.s || '1 serving'} · ${kcal} kcal · ${p}g P`
}

interface FoodSheetProps {
  day: string
  initialMode?: FoodSheetMode
  onClose: () => void
}

export function FoodSheet({ day, initialMode = 'search', onClose }: FoodSheetProps) {
  const { state, allFoods, addEntry, saveFood, deleteFood, toggleFavorite } = useNutrition()

  const [mode, setMode] = useState<FoodSheetMode>(initialMode)
  const [pick, setPick] = useState<FoodItem | null>(null)
  const [scanned, setScanned] = useState(false)
  const [addedFood, setAddedFood] = useState<FoodItem | null>(null)
  const [form, setForm] = useState<'new' | Partial<FoodItem> | null>(null)
  const [online, setOnline] = useState(true)

  // Search state
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<FoodCategory | 'all'>('all')
  const [web, setWeb] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; items: FoodItem[] }>({
    status: 'idle',
    items: [],
  })

  // Barcode state
  const [bcInput, setBcInput] = useState('')
  const [bcState, setBcState] = useState<{
    status: 'idle' | 'loading' | 'problem' | 'notfound' | 'nonutrition' | 'error'
    msg: string
    draft: Partial<FoodItem> | null
    code: string
  }>({ status: 'idle', msg: '', draft: null, code: '' })
  const [camActive, setCamActive] = useState(false)
  const [camMsg, setCamMsg] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const photoFileRef = useRef<HTMLInputElement>(null)

  // Smart Text Parser state
  const [smartText, setSmartText] = useState('')
  const [smartItems, setSmartItems] = useState<ParsedMealItem[]>([])
  const [smartTime, setSmartTime] = useState(hhmm(Date.now()))

  // Recipe Builder state
  const [recName, setRecName] = useState('')
  const [recServings, setRecServings] = useState('1')
  const [recQuery, setRecQuery] = useState('')
  const [recIngredients, setRecIngredients] = useState<Array<{ food: FoodItem; qty: number; unit: UnitOption }>>([])

  // Plate / Dining Estimator state
  const [platePreset, setPlatePreset] = useState<string>(PLATE_PRESETS[0].id)
  const [platePortion, setPlatePortion] = useState<'small' | 'regular' | 'large'>('regular')
  const [plateStyle, setPlateStyle] = useState<'light' | 'balanced' | 'rich'>('balanced')
  const [plateExtraP, setPlateExtraP] = useState(false)
  const [plateName, setPlateName] = useState('')
  const [plateTime, setPlateTime] = useState(hhmm(Date.now()))

  // Quick Macro Add state
  const [quick, setQuick] = useState({ name: '', k: '', p: '', c: '', f: '' })
  const [quickSlot, setQuickSlot] = useState<MealSlot>('Lunch')
  const [quickTime, setQuickTime] = useState(hhmm(Date.now()))
  const [quickErr, setQuickErr] = useState('')

  useEffect(() => {
    setOnline(typeof navigator === 'undefined' || navigator.onLine !== false)
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  // Stop camera on unmount or tab change
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setCamActive(false)
  }

  useEffect(() => () => stopCamera(), [])
  useEffect(() => {
    if (mode !== 'scan') stopCamera()
  }, [mode])

  // Local search results
  const localResults = useMemo(
    () => searchFoods(allFoods, q, 40, [], cat),
    [allFoods, q, cat]
  )

  useEffect(() => {
    setWeb({ status: 'idle', items: [] })
  }, [q])

  const searchOpenFoodFacts = async () => {
    if (q.trim().length < 2) return
    setWeb({ status: 'loading', items: [] })
    try {
      const res = await fetch(`/api/openfoodfacts?q=${encodeURIComponent(q.trim())}`)
      if (!res.ok) throw new Error('network')
      const data = await res.json()
      const items = (data.products || []).map(foodFromOFF).filter(Boolean) as FoodItem[]
      setWeb({ status: 'done', items })
    } catch {
      setWeb({ status: 'error', items: [] })
    }
  }

  // Barcode Lookup
  const lookupBarcode = async (rawCode: string, force = false) => {
    const clean = rawCode.trim()
    if (!looksLikeBarcode(clean)) {
      setBcState({ status: 'problem', msg: 'Enter an 8 to 14 digit barcode number.', draft: null, code: clean })
      return
    }
    const problem = barcodeProblem(clean)
    if (problem && !force) {
      setBcState({ status: 'problem', msg: problem, draft: null, code: clean })
      return
    }
    const { variants } = classifyBarcode(clean)
    setBcState({ status: 'loading', msg: '', draft: null, code: clean })

    // 1. Check custom foods & built-in foods
    const localHit = allFoods.find((f) => f.ean && variants.includes(String(f.ean)))
    if (localHit) {
      setBcState({ status: 'idle', msg: '', draft: null, code: clean })
      setScanned(true)
      setPick(localHit)
      return
    }

    // 2. Live Open Food Facts API
    try {
      let foundProduct = null
      for (const v of variants) {
        const res = await fetch(`/api/openfoodfacts?barcode=${encodeURIComponent(v)}`)
        if (!res.ok) continue
        const data = await res.json()
        if (data.status === 1 && data.product) {
          foundProduct = data.product
          const parsed = foodFromOFF(data.product)
          if (parsed) {
            setBcState({ status: 'idle', msg: '', draft: null, code: clean })
            setScanned(true)
            setPick(parsed)
            return
          }
        }
      }
      if (foundProduct) {
        const draft = draftFromOFF(foundProduct) || { n: '', brand: '', ean: variants[0], sv: [] }
        setBcState({
          status: 'nonutrition',
          msg: 'Product found in Open Food Facts, but its nutrition label is missing (common for supplements). Add it once and future scans will match automatically.',
          draft: { ...draft, ean: variants[0] },
          code: clean,
        })
      } else {
        setBcState({
          status: 'notfound',
          msg: 'Barcode not found in local library or Open Food Facts. Create a custom food with this barcode once to save it forever.',
          draft: { n: '', brand: '', ean: variants[0], sv: [] },
          code: clean,
        })
      }
    } catch {
      setBcState({
        status: 'error',
        msg: 'Could not reach Open Food Facts. You can still save this barcode as a custom food offline.',
        draft: { n: '', brand: '', ean: variants[0], sv: [] },
        code: clean,
      })
    }
  }

  // Live Browser Camera Barcode Scanner (BarcodeDetector API)
  const startCameraScan = async () => {
    setCamMsg('')
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCamMsg('Camera access is not available in this browser. Type the barcode or pick a sample below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      streamRef.current = stream
      setCamActive(true)
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      }, 60)

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const BD = (window as any).BarcodeDetector
      if (!BD) {
        setCamMsg('Live camera preview started, but this browser lacks built-in BarcodeDetector. Enter the digits below.')
        return
      }
      const detector = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
      const loop = async () => {
        if (!streamRef.current || !videoRef.current) return
        try {
          const codes = await detector.detect(videoRef.current)
          if (codes?.length && codes[0].rawValue) {
            const code = String(codes[0].rawValue).replace(/\D/g, '')
            if (code.length >= 8) {
              stopCamera()
              setBcInput(code)
              lookupBarcode(code)
              return
            }
          }
        } catch {
          // ignore frame error
        }
        if (streamRef.current) requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    } catch {
      setCamMsg('Camera permission denied or unavailable. Type the barcode or upload a barcode photo instead.')
    }
  }

  const scanFromPhoto = async (file?: File) => {
    if (!file) return
    setCamMsg('')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const BD = typeof window !== 'undefined' ? (window as any).BarcodeDetector : null
    if (!BD) {
      setCamMsg('Photo barcode decoding requires a Chromium/Safari browser with BarcodeDetector. Type the barcode digits below.')
      return
    }
    try {
      const bmp = await createImageBitmap(file)
      const detector = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
      const codes = await detector.detect(bmp)
      bmp.close?.()
      const code = codes?.[0]?.rawValue ? String(codes[0].rawValue).replace(/\D/g, '') : ''
      if (code.length >= 8) {
        setBcInput(code)
        lookupBarcode(code)
      } else {
        setCamMsg('No barcode detected in that photo. Try a closer, flatter shot without glare.')
      }
    } catch {
      setCamMsg('Could not read barcode from that photo.')
    }
  }

  // Smart Text Parser live update
  useEffect(() => {
    if (!smartText.trim()) {
      setSmartItems([])
      return
    }
    setSmartItems(parseMealText(smartText, allFoods))
  }, [smartText, allFoods])

  const logSmartItems = () => {
    if (!smartItems.length) return
    const baseAt = atOf(day, smartTime)
    smartItems.forEach((item, i) => {
      addEntry(entryFromUnit(item.food, item.qty, item.unit, baseAt + i * 500), item.food)
    })
    onClose()
  }

  // Recipe Builder helpers
  const recipeSearchResults = useMemo(
    () => (recQuery.trim() ? searchFoods(allFoods, recQuery, 8) : []),
    [allFoods, recQuery]
  )

  const recipeTotals = useMemo(() => {
    const totals = { k: 0, p: 0, c: 0, f: 0 }
    for (const item of recIngredients) {
      const e = entryFromUnit(item.food, item.qty, item.unit, 0)
      totals.k += e.v[0]
      totals.p += e.v[1]
      totals.c += e.v[2]
      totals.f += e.v[3]
    }
    const srv = Math.max(1, parseFloat(recServings) || 1)
    return {
      total: totals,
      perServing: {
        k: totals.k / srv,
        p: totals.p / srv,
        c: totals.c / srv,
        f: totals.f / srv,
      },
    }
  }, [recIngredients, recServings])

  const saveAndLogRecipe = (alsoLog: boolean) => {
    if (!recIngredients.length) return
    const recipeFood = buildRecipeFood({
      name: recName.trim() || 'Custom Meal Recipe',
      servings: Math.max(1, parseFloat(recServings) || 1),
      ingredients: recIngredients,
    })
    const saved = saveFood(recipeFood)
    if (alsoLog) {
      const u = unitsFor(saved)[0]
      addEntry(entryFromUnit(saved, 1, u, atOf(day, hhmm(Date.now()))), saved)
      onClose()
    } else {
      setPick(saved)
    }
  }

  // Plate Estimator live preview
  const platePreview = useMemo(
    () =>
      estimatePlateMeal({
        presetId: platePreset,
        portion: platePortion,
        style: plateStyle,
        extraProtein: plateExtraP,
        customName: plateName,
      }),
    [platePreset, platePortion, plateStyle, plateExtraP, plateName]
  )

  const logPlateMeal = () => {
    addEntry({
      at: atOf(day, plateTime),
      name: platePreview.name,
      desc: platePreview.desc,
      v: platePreview.v,
    })
    onClose()
  }

  // Quick Macro Add
  const submitQuickAdd = () => {
    setQuickErr('')
    const name = quick.name.trim()
    const p = Math.max(0, parseFloat(quick.p) || 0)
    const c = Math.max(0, parseFloat(quick.c) || 0)
    const f = Math.max(0, parseFloat(quick.f) || 0)
    const kRaw = parseFloat(quick.k)
    const k = Number.isFinite(kRaw) && kRaw > 0 ? kRaw : Math.round(4 * p + 4 * c + 9 * f)
    if (!name) return setQuickErr('Enter a name for this entry.')
    if (!(k > 0)) return setQuickErr('Enter calories or at least one macro.')
    addEntry(entryFromMacros(name, k, p, c, f, atOf(day, quickTime), '', quickSlot))
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Add food"
        onClick={(e) => e.stopPropagation()}
        className="og-sheet-surface w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-4 sm:p-5"
      >
        {form ? (
          <CustomFoodForm
            initial={form === 'new' ? null : form}
            onCancel={() => setForm(null)}
            onSave={(f) => {
              const saved = saveFood(f)
              setForm(null)
              setBcState({ status: 'idle', msg: '', draft: null, code: '' })
              setScanned(!!saved.ean)
              setPick(saved)
            }}
            onDelete={(f) => {
              deleteFood(f.id)
              setForm(null)
              setPick(null)
            }}
          />
        ) : addedFood ? (
          <div className="py-6 text-center space-y-4">
            <div
              className="w-14 h-14 rounded-full mx-auto flex items-center justify-center"
              style={{ background: 'var(--og-acc-soft)', color: 'var(--og-acc)' }}
            >
              <Check className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold">Added {addedFood.n}</h3>
              <p className="text-xs mt-1" style={{ color: 'var(--og-label-2)' }}>
                Logged to your diary for {day}.
              </p>
            </div>
            <div className="flex flex-col gap-2 max-w-xs mx-auto">
              <button
                onClick={() => {
                  setAddedFood(null)
                  setPick(null)
                  setScanned(false)
                  setBcInput('')
                }}
                className="w-full py-3 rounded-2xl text-sm font-bold"
                style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
              >
                Add another food
              </button>
              <button onClick={onClose} className="py-2 text-xs font-semibold" style={{ color: 'var(--og-label-2)' }}>
                Done
              </button>
            </div>
          </div>
        ) : pick ? (
          <FoodDetailView
            food={pick}
            day={day}
            scanned={scanned}
            isFavorite={state.favorites.some((f) => f.id === pick.id)}
            isMine={state.customFoods.some((f) => f.id === pick.id)}
            onBack={() => {
              setPick(null)
              setScanned(false)
            }}
            onEdit={(f) => setForm(f)}
            onToggleFavorite={() => toggleFavorite(pick)}
            onSaveToMine={() => saveFood(pick)}
            onLog={(entry) => {
              addEntry(entry, pick)
              if (scanned) setAddedFood(pick)
              else onClose()
            }}
          />
        ) : (
          <div className="space-y-3.5">
            {/* Sheet Header */}
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Add food</h2>
              <button
                onClick={onClose}
                aria-label="Close"
                className="w-8 h-8 rounded-full flex items-center justify-center"
                style={{ background: 'var(--og-surface-3)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!online && (
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs"
                style={{ background: 'rgba(255,159,10,0.16)', color: '#ffd479' }}
              >
                <WifiOff className="w-3.5 h-3.5 shrink-0" />
                Offline mode — built-in foods, Smart Text, Recipe Builder, Plate Estimator &amp; My Foods all work offline.
              </div>
            )}

            {/* 6-Mode Segmented Bar */}
            <div className="flex gap-1 p-1 rounded-2xl overflow-x-auto og-no-scrollbar" style={{ background: 'var(--og-surface-3)' }}>
              {(
                [
                  ['search', 'Search', Search],
                  ['smart', 'Smart Text', Sparkles],
                  ['scan', 'Barcode', ScanBarcode],
                  ['recipe', 'Recipe', Utensils],
                  ['plate', 'Dining', Plus],
                  ['quick', 'Quick / My', Zap],
                ] as const
              ).map(([k, label, IconComp]) => (
                <button
                  key={k}
                  onClick={() => setMode(k)}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition"
                  style={
                    mode === k
                      ? { background: 'var(--og-surface-2)', color: 'var(--og-label)', boxShadow: '0 2px 8px rgba(0,0,0,0.22)' }
                      : { color: 'var(--og-label-2)' }
                  }
                >
                  <IconComp className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* 1. SEARCH MODE */}
            {mode === 'search' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                    <input
                      autoFocus
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                      placeholder="Search IFCT, gym staples, brands, or barcode…"
                      value={q}
                      onChange={(e) => {
                        const v = e.target.value
                        setQ(v)
                        if (looksLikeBarcode(v)) {
                          setMode('scan')
                          setBcInput(v)
                          lookupBarcode(v)
                        }
                      }}
                    />
                  </div>
                  <button
                    onClick={() => setMode('scan')}
                    aria-label="Scan barcode"
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: 'var(--og-surface-3)' }}
                  >
                    <ScanBarcode className="w-4 h-4" />
                  </button>
                </div>

                {/* Category Filter Pills */}
                <div className="flex gap-1.5 overflow-x-auto og-no-scrollbar pb-0.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setCat(c.id)}
                      className="shrink-0 px-3 py-1 rounded-full text-xs font-medium transition"
                      style={
                        cat === c.id
                          ? { background: 'var(--og-acc)', color: 'var(--og-on-acc)' }
                          : { background: 'var(--og-surface-3)', color: 'var(--og-label-2)' }
                      }
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                {/* Favorites & Recents when query is empty and cat is all */}
                {!q.trim() && cat === 'all' && state.favorites.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider px-0.5" style={{ color: 'var(--og-label-2)' }}>
                      Favourites · 1-tap
                    </div>
                    <div className="divide-y" style={{ borderColor: 'var(--og-sep)' }}>
                      {state.favorites.slice(0, 5).map((f) => (
                        <FoodRow key={'fav-' + f.id} food={f} onPick={() => setPick(f)} />
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider px-0.5" style={{ color: 'var(--og-label-2)' }}>
                    {q.trim() ? `Matches (${localResults.length})` : cat === 'all' ? 'Built-in Library' : `${CATEGORIES.find((x) => x.id === cat)?.label} foods`}
                  </div>
                  <div className="divide-y max-h-[42vh] overflow-y-auto" style={{ borderColor: 'var(--og-sep)' }}>
                    {localResults.map((f) => (
                      <FoodRow key={f.id} food={f} onPick={() => setPick(f)} />
                    ))}
                    {!localResults.length && (
                      <p className="py-4 text-xs text-center" style={{ color: 'var(--og-label-2)' }}>
                        No local matches for &ldquo;{q.trim()}&rdquo;. Search Open Food Facts below or add a custom food.
                      </p>
                    )}
                  </div>
                </div>

                {/* Live Open Food Facts Online Search */}
                {q.trim().length >= 2 && (
                  <div className="pt-1">
                    {web.status === 'idle' && (
                      <button
                        onClick={searchOpenFoodFacts}
                        disabled={!online}
                        className="w-full p-3 rounded-2xl text-left text-xs font-semibold flex items-center gap-2.5 disabled:opacity-45"
                        style={{ background: 'var(--og-acc-soft)' }}
                      >
                        <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--og-acc)' }} />
                        <span>
                          Search Open Food Facts for &ldquo;{q.trim()}&rdquo;
                          <small className="block font-normal opacity-75">
                            Live lookup across 3M+ packaged products &amp; supplements
                          </small>
                        </span>
                      </button>
                    )}
                    {web.status === 'loading' && (
                      <p className="text-xs py-2 text-center" style={{ color: 'var(--og-label-2)' }}>
                        Searching Open Food Facts…
                      </p>
                    )}
                    {web.status === 'error' && (
                      <p className="text-xs py-2" style={{ color: 'var(--og-red)' }}>
                        Could not reach Open Food Facts.{' '}
                        <button onClick={searchOpenFoodFacts} className="underline font-semibold">
                          Retry
                        </button>
                      </p>
                    )}
                    {web.status === 'done' && (
                      <div className="space-y-1 pt-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
                          Open Food Facts ({web.items.length})
                        </div>
                        {!web.items.length ? (
                          <p className="text-xs py-2" style={{ color: 'var(--og-label-2)' }}>
                            No matching packaged products found.
                          </p>
                        ) : (
                          <div className="divide-y" style={{ borderColor: 'var(--og-sep)' }}>
                            {web.items.map((f) => (
                              <FoodRow key={f.id} food={f} onPick={() => setPick(f)} />
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 2. SMART TEXT PARSER MODE */}
            {mode === 'smart' && (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
                  Describe an entire meal in plain English — separate items with commas or &ldquo;and&rdquo;. Quantities like{' '}
                  <code className="font-mono">150g</code>, <code className="font-mono">2 eggs</code>,{' '}
                  <code className="font-mono">1 bowl</code>, or <code className="font-mono">1 scoop</code> are parsed instantly offline.
                </p>

                <textarea
                  rows={3}
                  autoFocus
                  value={smartText}
                  onChange={(e) => setSmartText(e.target.value)}
                  placeholder="e.g. 2 whole eggs, 2 roti, 1 bowl dal tadka and 1 banana"
                  className="w-full p-3.5 rounded-2xl text-sm border bg-transparent resize-none"
                />

                {!smartText.trim() && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
                      Try an example
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SMART_EXAMPLES.map((ex) => (
                        <button
                          key={ex}
                          onClick={() => setSmartText(ex)}
                          className="text-left text-xs px-3 py-1.5 rounded-xl transition active:scale-[0.98]"
                          style={{ background: 'var(--og-surface-3)', color: 'var(--og-label)' }}
                        >
                          {ex}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {smartItems.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
                        Parsed items ({smartItems.length})
                      </span>
                      <input
                        type="time"
                        value={smartTime}
                        onChange={(e) => setSmartTime(e.target.value)}
                        className="px-2.5 py-1 rounded-lg text-xs border bg-transparent"
                      />
                    </div>
                    <div className="space-y-2 max-h-[34vh] overflow-y-auto">
                      {smartItems.map((item, idx) => {
                        const preview = entryFromUnit(item.food, item.qty, item.unit, 0)
                        return (
                          <div
                            key={`${item.food.id}-${idx}`}
                            className="p-3 rounded-2xl flex items-center justify-between gap-2"
                            style={{ background: 'var(--og-surface-3)' }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-semibold truncate">{item.food.n}</div>
                              <div className="text-xs tabular-nums" style={{ color: 'var(--og-label-2)' }}>
                                {Math.round(preview.v[0])} kcal · {Math.round(preview.v[1])}P {Math.round(preview.v[2])}C {Math.round(preview.v[3])}F
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                inputMode="decimal"
                                value={item.qty}
                                onChange={(e) => {
                                  const v = parseFloat(e.target.value)
                                  setSmartItems((prev) =>
                                    prev.map((x, j) => (j === idx ? { ...x, qty: Number.isFinite(v) && v >= 0 ? v : 0 } : x))
                                  )
                                }}
                                className="w-14 px-2 py-1 rounded-lg text-xs border bg-transparent text-center tabular-nums"
                              />
                              <span className="text-[11px] max-w-[78px] truncate" style={{ color: 'var(--og-label-2)' }}>
                                {item.unit.label}
                              </span>
                              <button
                                onClick={() => setSmartItems((prev) => prev.filter((_, j) => j !== idx))}
                                aria-label="Remove parsed item"
                                className="p-1 opacity-60 hover:opacity-100"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    {(() => {
                      const total = smartItems.reduce(
                        (acc, it) => {
                          const e = entryFromUnit(it.food, it.qty, it.unit, 0)
                          acc.k += e.v[0]
                          acc.p += e.v[1]
                          acc.c += e.v[2]
                          acc.f += e.v[3]
                          return acc
                        },
                        { k: 0, p: 0, c: 0, f: 0 }
                      )
                      return (
                        <button
                          onClick={logSmartItems}
                          className="w-full py-3 rounded-2xl text-sm font-bold transition active:scale-[0.98]"
                          style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
                        >
                          Log {smartItems.length} items · {Math.round(total.k)} kcal ({Math.round(total.p)}P / {Math.round(total.c)}C / {Math.round(total.f)}F)
                        </button>
                      )
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* 3. BARCODE SCANNER & LOOKUP MODE */}
            {mode === 'scan' && (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    className="flex-1 px-3.5 py-2.5 rounded-xl text-sm font-mono border bg-transparent"
                    inputMode="numeric"
                    placeholder="Type EAN-13 / UPC-A barcode…"
                    value={bcInput}
                    onChange={(e) => setBcInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        lookupBarcode(bcInput)
                      }
                    }}
                  />
                  <button
                    onClick={() => lookupBarcode(bcInput)}
                    className="px-4 py-2.5 rounded-xl text-xs font-bold"
                    style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
                  >
                    Lookup
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={camActive ? stopCamera : startCameraScan}
                    className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold"
                    style={{ background: 'var(--og-surface-3)' }}
                  >
                    <Camera className="w-4 h-4" />
                    {camActive ? 'Stop camera' : 'Live camera scan'}
                  </button>
                  <button
                    onClick={() => photoFileRef.current?.click()}
                    className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold"
                    style={{ background: 'var(--og-surface-3)' }}
                  >
                    <ImageIcon className="w-4 h-4" />
                    Read from photo
                  </button>
                  <input
                    ref={photoFileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      scanFromPhoto(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </div>

                {camActive && (
                  <div className="relative rounded-2xl overflow-hidden bg-black aspect-video">
                    <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                    <div className="absolute inset-6 border-2 border-dashed border-white/70 rounded-xl pointer-events-none" />
                  </div>
                )}

                {camMsg && (
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--og-label-2)' }}>
                    {camMsg}
                  </p>
                )}

                {bcState.status === 'loading' && (
                  <p className="text-xs py-2 text-center" style={{ color: 'var(--og-label-2)' }}>
                    Checking My Foods, local library &amp; Open Food Facts…
                  </p>
                )}

                {bcState.msg && bcState.status !== 'loading' && (
                  <div
                    className="p-3.5 rounded-2xl space-y-2.5 text-xs"
                    style={{
                      background: bcState.status === 'problem' ? 'rgba(255,159,10,0.14)' : 'var(--og-surface-3)',
                    }}
                  >
                    <p className="leading-relaxed">{bcState.msg}</p>
                    <div className="flex flex-wrap gap-2">
                      {bcState.status === 'problem' && (
                        <button
                          onClick={() => lookupBarcode(bcState.code, true)}
                          className="font-semibold underline"
                          style={{ color: 'var(--og-acc)' }}
                        >
                          Look it up anyway
                        </button>
                      )}
                      {bcState.draft && (
                        <button
                          onClick={() => setForm(bcState.draft)}
                          className="px-3.5 py-2 rounded-xl font-bold"
                          style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
                        >
                          Save as custom food with barcode
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
                    Test barcodes (1-tap)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SAMPLE_BARCODES.map((b) => (
                      <button
                        key={b.code}
                        onClick={() => {
                          setBcInput(b.code)
                          lookupBarcode(b.code)
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-medium"
                        style={{ background: 'var(--og-surface-3)' }}
                      >
                        {b.label} <span className="font-mono opacity-60 ml-1">{b.code.slice(-4)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 4. RECIPE / MULTI-INGREDIENT BUILDER MODE */}
            {mode === 'recipe' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <input
                    className="col-span-2 px-3 py-2.5 rounded-xl text-sm border bg-transparent"
                    placeholder="Recipe name (e.g. Post-Workout Shake)"
                    value={recName}
                    onChange={(e) => setRecName(e.target.value)}
                  />
                  <input
                    className="px-3 py-2.5 rounded-xl text-sm border bg-transparent tabular-nums"
                    inputMode="decimal"
                    placeholder="Servings"
                    value={recServings}
                    onChange={(e) => setRecServings(e.target.value)}
                    aria-label="Number of servings"
                  />
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    placeholder="Add ingredient (e.g. whey, oats, milk, banana)…"
                    value={recQuery}
                    onChange={(e) => setRecQuery(e.target.value)}
                  />
                </div>

                {recipeSearchResults.length > 0 && (
                  <div className="rounded-2xl border divide-y max-h-40 overflow-y-auto" style={{ borderColor: 'var(--og-sep)' }}>
                    {recipeSearchResults.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          const d = defaultAmount(f)
                          const u = unitsFor(f).find((x) => x.id === d.unit) || unitsFor(f)[0]
                          setRecIngredients((prev) => [...prev, { food: f, qty: d.qty, unit: u }])
                          setRecQuery('')
                        }}
                        className="w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:opacity-80"
                      >
                        <span className="font-medium truncate">{f.n}</span>
                        <span className="shrink-0 ml-2 font-semibold" style={{ color: 'var(--og-acc)' }}>
                          + Add
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {recIngredients.length > 0 ? (
                  <div className="space-y-2">
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {recIngredients.map((ing, idx) => (
                        <div
                          key={`${ing.food.id}-${idx}`}
                          className="p-2.5 rounded-xl flex items-center justify-between gap-2"
                          style={{ background: 'var(--og-surface-3)' }}
                        >
                          <span className="text-xs font-medium truncate flex-1">{ing.food.n}</span>
                          <input
                            inputMode="decimal"
                            value={ing.qty}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value)
                              setRecIngredients((prev) =>
                                prev.map((x, j) => (j === idx ? { ...x, qty: Number.isFinite(v) && v >= 0 ? v : 0 } : x))
                              )
                            }}
                            className="w-14 px-2 py-1 rounded-lg text-xs border bg-transparent text-center tabular-nums"
                          />
                          <span className="text-[11px] max-w-[70px] truncate" style={{ color: 'var(--og-label-2)' }}>
                            {ing.unit.label}
                          </span>
                          <button
                            onClick={() => setRecIngredients((prev) => prev.filter((_, j) => j !== idx))}
                            aria-label="Remove ingredient"
                            className="p-1 opacity-60 hover:opacity-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="p-3 rounded-2xl flex items-center justify-between text-xs" style={{ background: 'var(--og-acc-soft)' }}>
                      <div>
                        <div className="font-bold">Per serving (1 of {Math.max(1, parseFloat(recServings) || 1)})</div>
                        <div className="tabular-nums opacity-80">
                          {Math.round(recipeTotals.perServing.p)}g P · {Math.round(recipeTotals.perServing.c)}g C ·{' '}
                          {Math.round(recipeTotals.perServing.f)}g F
                        </div>
                      </div>
                      <div className="text-lg font-bold tabular-nums">{Math.round(recipeTotals.perServing.k)} kcal</div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => saveAndLogRecipe(true)}
                        className="py-3 rounded-2xl text-xs font-bold"
                        style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
                      >
                        Save &amp; log 1 serving
                      </button>
                      <button
                        onClick={() => saveAndLogRecipe(false)}
                        className="py-3 rounded-2xl text-xs font-semibold"
                        style={{ background: 'var(--og-surface-3)' }}
                      >
                        Save to My Foods
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-center py-6" style={{ color: 'var(--og-label-2)' }}>
                    Search and add 2+ ingredients above to build a reusable meal or protein shake with full micronutrients.
                  </p>
                )}
              </div>
            )}

            {/* 5. DINING OUT / PLATE ESTIMATOR MODE */}
            {mode === 'plate' && (
              <div className="space-y-3">
                <p className="text-xs" style={{ color: 'var(--og-label-2)' }}>
                  Eating out or at a buffet with no nutrition label? Pick the meal style, portion, and richness for a realistic estimate.
                </p>

                <div className="grid grid-cols-2 gap-1.5">
                  {PLATE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPlatePreset(p.id)}
                      className="p-2.5 rounded-xl text-left text-xs font-medium transition"
                      style={
                        platePreset === p.id
                          ? { background: 'var(--og-acc-soft)', border: '1px solid var(--og-acc-line)' }
                          : { background: 'var(--og-surface-3)', border: '1px solid transparent' }
                      }
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold uppercase" style={{ color: 'var(--og-label-2)' }}>
                      Portion
                    </span>
                    <div className="flex p-0.5 rounded-xl text-xs" style={{ background: 'var(--og-surface-3)' }}>
                      {(['small', 'regular', 'large'] as const).map((sz) => (
                        <button
                          key={sz}
                          onClick={() => setPlatePortion(sz)}
                          className="flex-1 py-1.5 rounded-lg capitalize font-semibold"
                          style={platePortion === sz ? { background: 'var(--og-surface-2)' } : { color: 'var(--og-label-2)' }}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold uppercase" style={{ color: 'var(--og-label-2)' }}>
                      Cooking oil / sauce
                    </span>
                    <div className="flex p-0.5 rounded-xl text-xs" style={{ background: 'var(--og-surface-3)' }}>
                      {(['light', 'balanced', 'rich'] as const).map((st) => (
                        <button
                          key={st}
                          onClick={() => setPlateStyle(st)}
                          className="flex-1 py-1.5 rounded-lg capitalize font-semibold"
                          style={plateStyle === st ? { background: 'var(--og-surface-2)' } : { color: 'var(--og-label-2)' }}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={plateExtraP}
                    onChange={(e) => setPlateExtraP(e.target.checked)}
                    className="w-4 h-4 "
                  />
                  Double / extra protein (+24g protein)
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    className="col-span-2 px-3 py-2 rounded-xl text-xs border bg-transparent"
                    placeholder="Custom label (optional)"
                    value={plateName}
                    onChange={(e) => setPlateName(e.target.value)}
                  />
                  <input
                    type="time"
                    value={plateTime}
                    onChange={(e) => setPlateTime(e.target.value)}
                    className="px-2.5 py-2 rounded-xl text-xs border bg-transparent"
                  />
                </div>

                <div className="p-3.5 rounded-2xl flex items-center justify-between" style={{ background: 'var(--og-acc-soft)' }}>
                  <div>
                    <div className="text-xs font-bold">{platePreview.name}</div>
                    <div className="text-xs tabular-nums mt-0.5 opacity-85">
                      {Math.round(platePreview.v[1])}g P · {Math.round(platePreview.v[2])}g C · {Math.round(platePreview.v[3])}g F
                    </div>
                  </div>
                  <div className="text-xl font-bold tabular-nums">{Math.round(platePreview.v[0])} kcal</div>
                </div>

                <button
                  onClick={logPlateMeal}
                  className="w-full py-3 rounded-2xl text-sm font-bold"
                  style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
                >
                  Log estimated meal
                </button>
              </div>
            )}

            {/* 6. QUICK MACRO ADD & MY CUSTOM FOODS */}
            {mode === 'quick' && (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
                      Quick macro entry (editable later)
                    </span>
                  </div>
                  <input
                    className="w-full px-3.5 py-2.5 rounded-xl text-sm border bg-transparent"
                    placeholder="Name (e.g. Cafe protein shake)"
                    value={quick.name}
                    onChange={(e) => setQuick({ ...quick, name: e.target.value })}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ['k', 'Calories (auto)'],
                        ['p', 'Protein g'],
                        ['c', 'Carbs g'],
                        ['f', 'Fat g'],
                      ] as const
                    ).map(([k, label]) => (
                      <label key={k} className="space-y-1">
                        <span className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
                          {label}
                        </span>
                        <input
                          className="w-full px-3 py-2 rounded-xl text-sm border bg-transparent tabular-nums"
                          inputMode="decimal"
                          value={quick[k]}
                          onChange={(e) => setQuick({ ...quick, [k]: e.target.value })}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quickSlot}
                      onChange={(e) => setQuickSlot(e.target.value as MealSlot)}
                      className="px-3 py-2 rounded-xl text-sm border bg-transparent"
                    >
                      {(['Breakfast', 'Lunch', 'Snack', 'Dinner', 'Late night'] as MealSlot[]).map((s) => (
                        <option key={s} value={s} className="text-black">
                          {s}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      value={quickTime}
                      onChange={(e) => setQuickTime(e.target.value)}
                      className="px-3 py-2 rounded-xl text-sm border bg-transparent"
                    />
                  </div>
                  {quickErr && (
                    <p className="text-xs font-medium" style={{ color: 'var(--og-red)' }}>
                      {quickErr}
                    </p>
                  )}
                  <button
                    onClick={submitQuickAdd}
                    className="w-full py-2.5 rounded-2xl text-sm font-bold"
                    style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
                  >
                    Quick add to {quickSlot}
                  </button>
                </div>

                <div className="border-t pt-3 space-y-2" style={{ borderColor: 'var(--og-sep)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--og-label-2)' }}>
                      My custom foods &amp; recipes ({state.customFoods.length})
                    </span>
                    <button
                      onClick={() => setForm('new')}
                      className="px-3 py-1.5 rounded-full text-xs font-bold"
                      style={{ background: 'var(--og-acc-soft)', color: 'var(--og-label)' }}
                    >
                      + New custom food
                    </button>
                  </div>
                  {state.customFoods.length > 0 ? (
                    <div className="divide-y max-h-44 overflow-y-auto" style={{ borderColor: 'var(--og-sep)' }}>
                      {state.customFoods.map((f) => (
                        <FoodRow key={f.id} food={f} onPick={() => setPick(f)} />
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs py-2" style={{ color: 'var(--og-label-2)' }}>
                      Save your own supplements, packaged foods, or homemade recipes here for instant reuse and barcode matching.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function FoodRow({ food, onPick }: { food: FoodItem; onPick: () => void }) {
  return (
    <button
      onClick={onPick}
      className="w-full py-2.5 px-1 text-left flex flex-col gap-0.5 hover:opacity-80 transition"
    >
      <span className="text-sm font-medium leading-snug">{food.n}</span>
      <span className="text-xs flex items-center gap-2 flex-wrap tabular-nums" style={{ color: 'var(--og-label-2)' }}>
        {foodBlurb(food)}
        {food.src && (
          <span
            className="text-[10px] px-2 py-0.5 rounded-full font-medium"
            style={{
              background:
                food.src === 'Open Food Facts'
                  ? 'var(--og-acc-soft)'
                  : food.src === 'My foods' || food.src === 'Recipe'
                    ? 'rgba(48,209,88,0.2)'
                    : 'var(--og-surface-3)',
              color:
                food.src === 'Open Food Facts'
                  ? 'var(--og-acc-2)'
                  : food.src === 'My foods' || food.src === 'Recipe'
                    ? '#4ade80'
                    : 'var(--og-label-2)',
            }}
          >
            {food.src}
          </span>
        )}
      </span>
    </button>
  )
}

function FoodDetailView({
  food,
  day,
  scanned,
  isFavorite,
  isMine,
  onBack,
  onEdit,
  onToggleFavorite,
  onSaveToMine,
  onLog,
}: {
  food: FoodItem
  day: string
  scanned: boolean
  isFavorite: boolean
  isMine: boolean
  onBack: () => void
  onEdit: (f: FoodItem) => void
  onToggleFavorite: () => void
  onSaveToMine: () => void
  onLog: (entry: ReturnType<typeof entryFromUnit>) => void
}) {
  const units = unitsFor(food)
  const def = defaultAmount(food)
  const [unitId, setUnitId] = useState(def.unit)
  const [qty, setQty] = useState(String(def.qty))
  const [time, setTime] = useState(hhmm(Date.now()))
  const [showAll, setShowAll] = useState(false)

  const unit = units.find((u) => u.id === unitId) || units[0]
  const n = Math.max(0, parseFloat(qty) || 0)
  const preview = entryFromUnit(food, n, unit, 0)
  const step = unit.id === 'g' ? 10 : 0.5

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: 'var(--og-surface-3)' }}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-center min-w-0 flex-1">
          <div className="text-sm font-bold truncate">{food.n}</div>
          <div className="text-[11px]" style={{ color: 'var(--og-label-2)' }}>
            {food.src}
            {scanned && food.ean ? ` · ${food.ean}` : ''}
          </div>
        </div>
        {food.custom ? (
          <button
            onClick={() => onEdit(food)}
            aria-label="Edit food"
            className="w-9 h-9 rounded-full flex items-center justify-center"
            style={{ background: 'var(--og-surface-3)' }}
          >
            <Pencil className="w-4 h-4" />
          </button>
        ) : (
          <span className="w-9" />
        )}
      </div>

      {food.partial && (
        <div className="p-3 rounded-2xl text-xs space-y-1.5" style={{ background: 'rgba(255,159,10,0.14)' }}>
          <div className="font-bold">Check this against the pack</div>
          <p className="opacity-85">
            Open Food Facts has partial nutrition for this item. Fix the label once and future scans will use your numbers.
          </p>
          <button onClick={() => onEdit(food)} className="font-semibold underline" style={{ color: 'var(--og-acc)' }}>
            Fix &amp; save to My Foods
          </button>
        </div>
      )}

      <div className="text-center py-1">
        <span className="text-5xl font-bold tracking-tight tabular-nums">{Math.round(preview.v[0])}</span>
        <span className="text-sm ml-1.5" style={{ color: 'var(--og-label-2)' }}>
          kcal
        </span>
      </div>

      <div className="flex items-center justify-center gap-4 text-xs" style={{ color: 'var(--og-label-2)' }}>
        <span className="flex items-center gap-1.5">
          <i className="w-2 h-2 rounded-full inline-block" style={{ background: 'var(--og-acc)' }} />
          Protein <b style={{ color: 'var(--og-label)' }}>{fmtNum(preview.v[1])}g</b>
        </span>
        <span className="flex items-center gap-1.5">
          <i className="w-2 h-2 rounded-full inline-block" style={{ background: '#ff9f0a' }} />
          Carbs <b style={{ color: 'var(--og-label)' }}>{fmtNum(preview.v[2])}g</b>
        </span>
        <span className="flex items-center gap-1.5">
          <i className="w-2 h-2 rounded-full inline-block" style={{ background: '#bf5af2' }} />
          Fat <b style={{ color: 'var(--og-label)' }}>{fmtNum(preview.v[3])}g</b>
        </span>
      </div>

      {/* Amount & Unit Picker (bug-fixed unit conversion!) */}
      <div className="grid grid-cols-[40px_72px_40px_1fr] gap-2 items-center">
        <button
          onClick={() => setQty(fmtQty(Math.max(0, n - step)))}
          aria-label="Decrease amount"
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ background: 'var(--og-surface-3)' }}
        >
          <Minus className="w-4 h-4" />
        </button>
        <input
          inputMode="decimal"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          aria-label="Amount"
          className="w-full py-2 rounded-xl text-sm font-semibold text-center border bg-transparent tabular-nums"
        />
        <button
          onClick={() => setQty(fmtQty(n + step))}
          aria-label="Increase amount"
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{ background: 'var(--og-surface-3)' }}
        >
          <Plus className="w-4 h-4" />
        </button>
        <select
          value={unit.id}
          onChange={(e) => {
            const nu = units.find((u) => u.id === e.target.value)
            if (!nu) return
            setUnitId(nu.id)
            if (n > 0) {
              const converted = Math.round(((n * unit.per) / nu.per) * 100) / 100
              setQty(fmtQty(Math.max(0.05, converted)))
            } else {
              setQty(nu.id === 'g' ? '100' : '1')
            }
          }}
          aria-label="Serving size"
          className="w-full px-3 py-2.5 rounded-xl text-sm border bg-transparent"
        >
          {units.map((u) => (
            <option key={u.id} value={u.id} className="text-black">
              {u.label}
            </option>
          ))}
        </select>
      </div>

      <label className="flex items-center justify-between gap-3 text-xs" style={{ color: 'var(--og-label-2)' }}>
        <span>Meal time</span>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="px-3 py-2 rounded-xl text-sm border bg-transparent"
          style={{ color: 'var(--og-label)' }}
        />
      </label>

      <button
        disabled={!(n > 0)}
        onClick={() => onLog(entryFromUnit(food, n, unit, atOf(day, time)))}
        className="w-full py-3.5 rounded-2xl text-sm font-bold disabled:opacity-40 transition active:scale-[0.98]"
        style={{ background: 'var(--og-acc)', color: 'var(--og-on-acc)' }}
      >
        Add to diary
      </button>

      {/* Expandable 29-micronutrient breakdown */}
      <div className="border-t pt-2" style={{ borderColor: 'var(--og-sep)' }}>
        <button
          onClick={() => setShowAll(!showAll)}
          className="w-full flex items-center justify-between py-1.5 text-xs font-semibold"
        >
          <span>Full nutrition for this amount</span>
          {showAll ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showAll && (
          <div className="space-y-2 pt-2">
            {(['oth', 'vit', 'min'] as const).map((g) => {
              const rows = ORDER[g].filter((k) => preview.v[IDX[k]] > 0)
              if (!rows.length) return null
              return (
                <div key={g}>
                  <div className="text-[10px] font-semibold uppercase tracking-wider mb-1" style={{ color: 'var(--og-label-2)' }}>
                    {GNAME[g]}
                  </div>
                  {rows.map((k) => (
                    <div
                      key={k}
                      className="flex items-center justify-between py-1 text-xs border-t"
                      style={{ borderColor: 'var(--og-sep)' }}
                    >
                      <span>{META[k].l}</span>
                      <span className="tabular-nums font-semibold">
                        {fmtNum(preview.v[IDX[k]])} {META[k].u}{' '}
                        <span className="font-normal opacity-65">({Math.round((preview.v[IDX[k]] / META[k].t) * 100)}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          onClick={onToggleFavorite}
          className="inline-flex items-center gap-1.5 text-xs font-semibold"
          style={{ color: 'var(--og-acc)' }}
        >
          <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
          {isFavorite ? 'In Favourites' : 'Add to Favourites'}
        </button>
        {!isMine && !food.custom ? (
          <button onClick={onSaveToMine} className="text-xs font-semibold" style={{ color: 'var(--og-acc)' }}>
            Save to My Foods
          </button>
        ) : (
          <span className="text-xs" style={{ color: 'var(--og-teal)' }}>
            Saved in My Foods ✓
          </span>
        )}
      </div>
    </div>
  )
}
