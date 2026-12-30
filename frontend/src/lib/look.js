// The app's look: one module for liquid glass, refraction tier, chromatic aberration (OFF by default),
// glass tuning parameters, tint, AMOLED black, live backgrounds, and wallpaper mode.
import { useSyncExternalStore } from 'react'
import { detectGlassTier } from './liquid-glass.js'

const KEYS = {
  glass: 'opengym:glass',
  amoled: 'opengym:amoled',
  tint: 'opengym:glass-tint',
  wave: 'opengym:wave',
  chromatic: 'opengym:glass-ca',
  tier: 'opengym:glass-tier',
  wallpaper: 'opengym:wallpaper-mode',
  glassScope: 'opengym:glass-scope',
  glassParams: 'opengym:glass-params',
  animMode: 'opengym:anim-mode',
  hapticStrength: 'opengym:haptic-strength',
}

export const TINTS = [
  { id: 'noir', label: 'Noir', sw: ['#0a2a6e', '#050d24', '#3a6dff'] },
  { id: 'steel', label: 'Steel', sw: ['#d5dce8', '#8e99ab', '#f1f4fa'] },
  { id: 'aurora', label: 'Aurora', sw: ['#0a84ff', '#bf5af2', '#ff375f'] },
  { id: 'sunset', label: 'Sunset', sw: ['#ff9f0a', '#ff375f', '#bf5af2'] },
  { id: 'ocean', label: 'Ocean', sw: ['#0a84ff', '#40c8e0', '#5e5ce6'] },
  { id: 'forest', label: 'Forest', sw: ['#30d158', '#40c8e0', '#ffd60a'] },
  { id: 'rose', label: 'Rose', sw: ['#ff375f', '#bf5af2', '#ff9f0a'] },
  { id: 'graphite', label: 'Graphite', sw: ['#8e8e93', '#636366', '#aeaeb2'] },
]

export const GLASS_TIERS = ['auto', 'full', 'lite', 'off']
export const WALLPAPER_MODES = ['wave', 'droplets', 'aurora', 'ember', 'emerald', 'metal', 'custom', 'none']
export const ANIM_MODES = ['full', 'reduced', 'off']
export const DEFAULT_GLASS_PARAMS = { thickness: 0.65, bevel: 22, refraction: 0.45, highlight: 0.42 }

const read = k => { try { return localStorage.getItem(KEYS[k]) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(KEYS[k], v) } catch { /* ignore */ } }

function loadGlassParams() {
  try {
    const raw = read('glassParams')
    if (raw) {
      const p = JSON.parse(raw)
      return {
        thickness: Number.isFinite(p.thickness) ? p.thickness : DEFAULT_GLASS_PARAMS.thickness,
        bevel: Number.isFinite(p.bevel) ? p.bevel : DEFAULT_GLASS_PARAMS.bevel,
        refraction: Number.isFinite(p.refraction) ? p.refraction : DEFAULT_GLASS_PARAMS.refraction,
        highlight: Number.isFinite(p.highlight) ? p.highlight : DEFAULT_GLASS_PARAMS.highlight,
      }
    }
  } catch { /* ignore */ }
  return { ...DEFAULT_GLASS_PARAMS }
}

const load = () => {
  const tint = read('tint')
  const tier = read('tier')
  const wp = read('wallpaper')
  const scope = read('glassScope')
  const anim = read('animMode')
  const hap = read('hapticStrength')
  return {
    glass: read('glass') !== '0',
    amoled: read('amoled') !== '0',
    wave: read('wave') !== '0',
    // Chromatic aberration is subtle, rim-only, and OFF by default.
    chromatic: read('chromatic') === '1',
    tier: GLASS_TIERS.includes(tier) ? tier : 'auto',
    glassScope: scope === 'preview' ? 'preview' : 'all',
    glassParams: loadGlassParams(),
    wallpaper: WALLPAPER_MODES.includes(wp) ? wp : (read('wave') === '0' ? 'none' : 'wave'),
    tint: TINTS.some(x => x.id === tint) ? tint : 'noir',
    animMode: ANIM_MODES.includes(anim) ? anim : 'full',
    hapticStrength: hap === 'off' || hap === 'light' || hap === 'medium' || hap === 'strong' ? hap : 'light',
  }
}

let look = load()
const listeners = new Set()

function apply(l) {
  if (typeof document === 'undefined') return
  const d = document.documentElement.dataset
  const flag = (name, on) => { if (on) d[name] = '1'; else delete d[name] }
  const resolvedTier = detectGlassTier(l.tier)
  flag('glass', l.glass && resolvedTier !== 'off')
  flag('amoled', l.amoled)
  flag('wave', l.wave && l.glass && l.wallpaper !== 'none')
  flag('glassCa', l.chromatic && resolvedTier === 'full')
  d.glassTint = l.tint
  d.glassTier = resolvedTier
  d.glassScope = l.glassScope
  d.wallpaper = l.wallpaper
  d.animMode = l.animMode
  if (l.animMode === 'off') d.ngMotion = '0'
  else if (l.animMode === 'reduced') d.ngMotion = 'reduced'
  else delete d.ngMotion
}

export const getLook = () => look
export const initLook = () => apply(look)
export function setLook(patch) {
  const next = { ...look, ...patch }
  if (!TINTS.some(x => x.id === next.tint)) next.tint = 'noir'
  if (!GLASS_TIERS.includes(next.tier)) next.tier = 'auto'
  if (!WALLPAPER_MODES.includes(next.wallpaper)) next.wallpaper = 'wave'
  if (!ANIM_MODES.includes(next.animMode)) next.animMode = 'full'
  if (patch.glassParams) {
    next.glassParams = { ...look.glassParams, ...patch.glassParams }
    write('glassParams', JSON.stringify(next.glassParams))
  }
  if ('wave' in patch && !('wallpaper' in patch)) {
    next.wallpaper = patch.wave ? (next.wallpaper === 'none' ? 'wave' : next.wallpaper) : 'none'
  }
  for (const k of Object.keys(patch)) {
    if (k === 'glassParams') continue
    write(k, typeof next[k] === 'boolean' ? (next[k] ? '1' : '0') : next[k])
  }
  if ('wallpaper' in patch || 'wave' in patch) write('wallpaper', next.wallpaper)
  look = next
  apply(look)
  listeners.forEach(f => f())
}
const subscribe = f => { listeners.add(f); return () => listeners.delete(f) }
export const useLook = () => useSyncExternalStore(subscribe, getLook)
