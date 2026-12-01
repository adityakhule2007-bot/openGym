// Appearance settings for the nutrition screens and live wallpaper. Own storage key; never touches S.*.
// Applied as data attributes and CSS variables on <html> (styled by glass.css / nutrition.css).
import { useSyncExternalStore } from 'react'

const KEY = 'opengym:ui:v1'

export const PRESETS = {
  calm: { label: 'Calm', c1: '', c2: '' }, // follows the glass tint
  tide: { label: 'Tide', c1: '20,184,166', c2: '56,189,248' },
  night: { label: 'Night', c1: '99,102,241', c2: '30,41,100' },
}
export const ACCENTS = ['', '#0a84ff', '#30d158', '#ff9f0a', '#ff375f', '#bf5af2']
export const DEFAULTS = { accent: '', preset: 'calm', speed: 0.8, amp: 16, count: 2, glassA: 0.7, sat: 1.2, motion: 'full' }

const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d }

const sanitize = o => ({
  accent: ACCENTS.includes(o.accent) ? o.accent : '',
  preset: PRESETS[o.preset] ? o.preset : DEFAULTS.preset,
  speed: clamp(o.speed, 0.4, 1.6, DEFAULTS.speed),
  amp: clamp(o.amp, 8, 32, DEFAULTS.amp),
  count: Math.round(clamp(o.count, 1, 2, DEFAULTS.count)),
  glassA: clamp(o.glassA, 0.55, 0.85, DEFAULTS.glassA),
  sat: clamp(o.sat, 1, 1.4, DEFAULTS.sat),
  motion: ['full', 'reduced', 'off'].includes(o.motion) ? o.motion : DEFAULTS.motion,
})

const load = () => {
  try { return sanitize({ ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }) } catch { return { ...DEFAULTS } }
}
let ui = load()
const listeners = new Set()

function apply(u) {
  const root = document.documentElement
  const set = (k, v) => (v === '' ? root.style.removeProperty(k) : root.style.setProperty(k, v))
  root.dataset.motion = u.motion
  if (u.motion === 'off') root.dataset.wave = '0'
  else if (root.dataset.wave === '0') root.dataset.wave = '1'
  set('--acc', u.accent)
  set('--wave-speed', String(u.speed))
  set('--wave-amp', u.amp + 'px')
  set('--wave-count', String(u.count))
  set('--glass-a', String(u.glassA))
  set('--glass-sat', String(u.sat))
  set('--wave-c1', PRESETS[u.preset].c1)
  set('--wave-c2', PRESETS[u.preset].c2)
}

export const getUi = () => ui
export const initUi = () => apply(ui)
export function setUi(patch) {
  ui = sanitize({ ...ui, ...patch })
  try { localStorage.setItem(KEY, JSON.stringify(ui)) } catch { /* ignore */ }
  apply(ui)
  listeners.forEach(f => f())
}
export const resetUi = () => setUi(DEFAULTS)
const subscribe = f => { listeners.add(f); return () => listeners.delete(f) }
export const useUi = () => useSyncExternalStore(subscribe, getUi)
