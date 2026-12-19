// Pure controller & bounding-box zoom math for the Interactive Muscle Diagram (Workstream 8).
// Exposes createMuscleZoomController() with selectMuscle(id), clearSelection(), and flipView(),
// plus buildMuscleInfoMap() keyed by SVG muscle ID.
import { MUSCLES, MUSCLE_NAME, musclesOf } from './muscles.js'
import { fatigueOf } from './recovery.js'
import { fatigueStateOf, fatigueRecoveryMs, fmtRecoveryIn } from './recovery-view.js'
import { workoutAt } from './history.js'
import { isWarmupRow } from './workout-model.js'
import { allExercises } from './exercises.js'

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5
export const TARGET_FILL_RATIO = 0.6
export const ZOOM_DURATION_MS = 450
export const DIM_DURATION_MS = 250
export const SHEET_DURATION_MS = 300
export const FLIP_DURATION_MS = 400

// Small muscles receive an enlarged invisible hit stroke (min 44px touch target).
export const SMALL_MUSCLES = new Set(['forearm', 'calves', 'tibialis', 'serratus', 'deltoids'])

// Preferred side when a user selects a muscle by ID (if on the opposite side, flip first then zoom).
export const MUSCLE_PRIMARY_SIDE = {
  chest: 'front',
  abs: 'front',
  obliques: 'front',
  serratus: 'front',
  biceps: 'front',
  quadriceps: 'front',
  adductors: 'front',
  'hip-flexors': 'front',
  tibialis: 'front',
  deltoids: 'front',
  forearm: 'front',
  trapezius: 'back',
  'upper-back': 'back',
  'lower-back': 'back',
  triceps: 'back',
  gluteal: 'back',
  hamstring: 'back',
  calves: 'back',
}

export const MUSCLE_GROUP = {
  chest: 'Upper Push',
  deltoids: 'Upper Push',
  triceps: 'Upper Push',
  serratus: 'Upper Push',
  'upper-back': 'Upper Pull',
  trapezius: 'Upper Pull',
  biceps: 'Upper Pull',
  forearm: 'Upper Pull',
  'lower-back': 'Core & Spine',
  abs: 'Core & Spine',
  obliques: 'Core & Spine',
  gluteal: 'Lower Body',
  quadriceps: 'Lower Body',
  hamstring: 'Lower Body',
  adductors: 'Lower Body',
  'hip-flexors': 'Lower Body',
  calves: 'Lower Body',
  tibialis: 'Lower Body',
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// ease-in-out-cubic curve matching cubic-bezier(0.645, 0.045, 0.355, 1)
export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

/**
 * Compute target `{ scale, tx, ty }` from a muscle's SVG bounding box so it fills
 * ~60% of the diagram area, clamped to [1x, 5x], and shifted upward by `sheetOffsetPx`
 * so the selected muscle stays visible above the detail bottom sheet.
 *
 * Coordinate convention: transform applied on inner SVG wrapper with `transform-origin: center center`
 * as `translate(tx px, ty px) scale(scale)`.
 */
export function computeMuscleZoom(bbox, viewBox, container, { fill = TARGET_FILL_RATIO, sheetOffsetPx = 0 } = {}) {
  const vw = Math.max(1, Number(viewBox?.width) || 1)
  const vh = Math.max(1, Number(viewBox?.height) || 1)
  const cw = Math.max(1, Number(container?.width) || vw)
  const ch = Math.max(1, Number(container?.height) || vh)

  const bw = Math.max(1, Number(bbox?.width) || 1)
  const bh = Math.max(1, Number(bbox?.height) || 1)
  const cx = Number(bbox?.x || 0) + bw / 2
  const cy = Number(bbox?.y || 0) + bh / 2

  // Normalized muscle bbox center in [-0.5, +0.5] relative to the viewBox center.
  const vx = Number(viewBox?.x) || 0
  const vy = Number(viewBox?.y) || 0
  const nx = (cx - (vx + vw / 2)) / vw
  const ny = (cy - (vy + vh / 2)) / vh

  // Rendered SVG size inside container (aspect-fit / meet).
  const fit = Math.min(cw / vw, ch / vh)
  const rw = vw * fit
  const rh = vh * fit

  // Target area accounts for the open bottom sheet so the muscle fills ~60% of visible height.
  const visibleH = Math.max(ch * 0.42, ch - Math.max(0, sheetOffsetPx))
  const scaleX = (cw * fill) / Math.max(1, bw * fit)
  const scaleY = (visibleH * fill) / Math.max(1, bh * fit)
  const scale = clamp(Math.min(scaleX, scaleY), MIN_ZOOM, MAX_ZOOM)

  // Translate muscle center to container center, then shift up by half the sheet height.
  const rawTx = -nx * rw * scale
  const rawTy = -ny * rh * scale - Math.max(0, sheetOffsetPx) * 0.42
  return clampPan(rawTx, rawTy, scale, cw, ch)
}

/**
 * Clamp pan translation so the body diagram can never drift completely off-screen.
 */
export function clampPan(tx, ty, scale, containerW, containerH) {
  const s = clamp(Number(scale) || 1, MIN_ZOOM, MAX_ZOOM)
  if (s <= 1.01) return { scale: 1, tx: 0, ty: 0 }
  const maxX = Math.max(0, (containerW * (s - 1)) / 2 + containerW * 0.14)
  const maxY = Math.max(0, (containerH * (s - 1)) / 2 + containerH * 0.22)
  return {
    scale: s,
    tx: clamp(tx, -maxX, maxX),
    ty: clamp(ty, -maxY, maxY),
  }
}

/**
 * Lightweight stateful controller object for interactive muscle diagram navigation.
 * Exposes `selectMuscle(id)`, `clearSelection()`, `flipView()`, and `getState()`.
 */
export function createMuscleZoomController(initialSide = 'front', onChange = () => {}) {
  let state = {
    side: initialSide === 'back' ? 'back' : 'front',
    selectedId: null,
    pendingZoomId: null,
    scale: 1,
    tx: 0,
    ty: 0,
    layers: false,
  }
  const emit = () => onChange({ ...state })

  return {
    getState: () => ({ ...state }),
    selectMuscle(id, { sideForMuscle } = {}) {
      if (!id) return this.clearSelection()
      const targetSide = sideForMuscle || MUSCLE_PRIMARY_SIDE[id] || state.side
      if (targetSide !== state.side) {
        // Flip first, then zoom once flip finishes.
        state = { ...state, side: targetSide, selectedId: id, pendingZoomId: id }
      } else {
        state = { ...state, selectedId: id, pendingZoomId: null }
      }
      emit()
      return { ...state }
    },
    clearSelection() {
      state = { ...state, selectedId: null, pendingZoomId: null, scale: 1, tx: 0, ty: 0 }
      emit()
      return { ...state }
    },
    flipView() {
      const nextSide = state.side === 'front' ? 'back' : 'front'
      state = { ...state, side: nextSide, pendingZoomId: null }
      emit()
      return { ...state }
    },
    setTransform(next) {
      state = { ...state, scale: next.scale, tx: next.tx, ty: next.ty, pendingZoomId: null }
      emit()
    },
    toggleLayers() {
      state = { ...state, layers: !state.layers }
      emit()
    },
  }
}

/**
 * Build the `MuscleInfo` map keyed by SVG muscle ID (`slug`) from workout history and fatigue model.
 */
export function buildMuscleInfoMap({ S, bodyKg = 75, now = Date.now(), unit = 'kg' }) {
  const workouts = S?.workouts || []
  const currentFatigue = fatigueOf(workouts, now, { bodyweightKg: bodyKg, unit })
  const catalog = allExercises(S || {})
  const weekAgo = now - 7 * 86400000

  // Compute last-trained date, weekly sets & volume, and per-day 7-day fatigue snapshots.
  const lastTrained = {}
  const weeklySets = {}
  const weeklyVol = {}
  for (const w of workouts) {
    const wt = workoutAt(w)
    for (const e of w.entries || []) {
      const ex = e.exercise || e
      const weights = musclesOf(ex)
      const workSets = (e.sets || []).filter(s => s?.done && !isWarmupRow(s))
      if (!workSets.length) continue
      const vol = workSets.reduce((sum, s) => sum + ((Number(s.w) || 0) * (Number(s.r) || 0)), 0)
      for (const [slug, weight] of Object.entries(weights)) {
        if (!lastTrained[slug] || wt > lastTrained[slug]) lastTrained[slug] = wt
        if (wt >= weekAgo) {
          weeklySets[slug] = (weeklySets[slug] || 0) + workSets.length * weight
          weeklyVol[slug] = (weeklyVol[slug] || 0) + vol * weight
        }
      }
    }
  }

  // 7-day fatigue bars (day -6 ... today).
  const dayFatigues = []
  for (let i = 6; i >= 0; i--) {
    const t = now - i * 86400000
    const d = new Date(t)
    dayFatigues.push({
      label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
      map: i === 0 ? currentFatigue : fatigueOf(workouts.filter(w => workoutAt(w) <= t), t, { bodyweightKg: bodyKg, unit }),
    })
  }

  const infoMap = {}
  for (const slug of MUSCLES) {
    const value = Number(currentFatigue[slug] || 0)
    const fatigueState = fatigueStateOf(value)
    const rec = fatigueRecoveryMs(value, slug)
    const recoveryLabel = fatigueState === 'ready'
      ? 'Ready now'
      : (fmtRecoveryIn(rec.toReadyMs) || 'Recovering')

    const topExercises = catalog
      .filter(ex => (musclesOf(ex)[slug] || 0) > 0)
      .sort((a, b) => (musclesOf(b)[slug] || 0) - (musclesOf(a)[slug] || 0))
      .slice(0, 4)
      .map(ex => ex.n || ex.name)
      .filter(Boolean)

    infoMap[slug] = {
      id: slug,
      name: MUSCLE_NAME[slug] || slug,
      group: MUSCLE_GROUP[slug] || 'Body',
      fatigueValue: value,
      fatiguePct: Math.round(value * 100),
      fatigueState,
      fatigueColor: fatigueState === 'fatigued' ? 'var(--red)' : fatigueState === 'recovering' ? 'var(--yellow)' : 'var(--label-3)',
      recoveryTime: recoveryLabel,
      lastTrainedDate: lastTrained[slug] ? new Date(lastTrained[slug]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'Not yet',
      weeklySets: Math.round((weeklySets[slug] || 0) * 10) / 10,
      weeklyVolume: Math.round(weeklyVol[slug] || 0),
      topExercises,
      sevenDayFatigue: dayFatigues.map(df => ({ label: df.label, value: Math.round((df.map[slug] || 0) * 100) })),
    }
  }
  return infoMap
}
