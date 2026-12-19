// The app's look: one module for liquid glass, refraction tier, chromatic aberration, glass tint,
// AMOLED black, live backgrounds, and wallpaper mode.
// Persisted per key, applied as data attributes on <html> (styled by glass.css).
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
export const WALLPAPER_MODES = ['wave', 'droplets', 'custom', 'none']

const read = k => { try { return localStorage.getItem(KEYS[k]) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(KEYS[k], v) } catch { /* ignore */ } }

const load = () => {
  const tint = read('tint')
  const tier = read('tier')
  const wp = read('wallpaper')
  return {
    glass: read('glass') !== '0',
    amoled: read('amoled') !== '0',
    wave: read('wave') !== '0',
    chromatic: read('chromatic') !== '0',
    tier: GLASS_TIERS.includes(tier) ? tier : 'auto',
    wallpaper: WALLPAPER_MODES.includes(wp) ? wp : (read('wave') === '0' ? 'none' : 'wave'),
    tint: TINTS.some(x => x.id === tint) ? tint : 'noir',
  }
}
let look = load()
const listeners = new Set()

function apply(l) {
  const d = document.documentElement.dataset
  const flag = (name, on) => { if (on) d[name] = '1'; else delete d[name] }
  const resolvedTier = detectGlassTier(l.tier)
  flag('glass', l.glass && resolvedTier !== 'off')
  flag('amoled', l.amoled)
  flag('wave', l.wave && l.glass && l.wallpaper !== 'none')
  flag('glassCa', l.chromatic && resolvedTier === 'full')
  d.glassTint = l.tint
  d.glassTier = resolvedTier
  d.wallpaper = l.wallpaper
}

export const getLook = () => look
export const initLook = () => apply(look)
export function setLook(patch) {
  const next = { ...look, ...patch }
  if (!TINTS.some(x => x.id === next.tint)) next.tint = 'noir'
  if (!GLASS_TIERS.includes(next.tier)) next.tier = 'auto'
  if (!WALLPAPER_MODES.includes(next.wallpaper)) next.wallpaper = 'wave'
  if ('wave' in patch && !('wallpaper' in patch)) {
    next.wallpaper = patch.wave ? (next.wallpaper === 'none' ? 'wave' : next.wallpaper) : 'none'
  }
  for (const k of Object.keys(patch)) write(k, typeof next[k] === 'boolean' ? (next[k] ? '1' : '0') : next[k])
  if ('wallpaper' in next) write('wallpaper', next.wallpaper)
  look = next
  apply(look)
  listeners.forEach(f => f())
}
const subscribe = f => { listeners.add(f); return () => listeners.delete(f) }
export const useLook = () => useSyncExternalStore(subscribe, getLook)
