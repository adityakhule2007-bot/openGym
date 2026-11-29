// The app's look: one module for liquid glass, glass tint, AMOLED black and the live wave background.
// Persisted per key, applied as data attributes on <html> (styled by glass.css). Light/Dark/System itself is openGym's own setting.
import { useSyncExternalStore } from 'react'

const KEYS = { glass: 'opengym:glass', amoled: 'opengym:amoled', tint: 'opengym:glass-tint', wave: 'opengym:wave' }

// Glass tint: the colours of the soft light behind the glass. rgb triplets live in glass.css per data-glass-tint.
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

const read = k => { try { return localStorage.getItem(KEYS[k]) } catch { return null } }
const write = (k, v) => { try { localStorage.setItem(KEYS[k], v) } catch { /* ignore */ } }

// Defaults are the black-luxury look: glass on, noir tint, AMOLED black (dark theme only), live wave.
const load = () => {
  const tint = read('tint')
  return { glass: read('glass') !== '0', amoled: read('amoled') !== '0', wave: read('wave') !== '0', tint: TINTS.some(x => x.id === tint) ? tint : 'noir' }
}
let look = load()
const listeners = new Set()

function apply(l) {
  const d = document.documentElement.dataset
  const flag = (name, on) => { if (on) d[name] = '1'; else delete d[name] }
  flag('glass', l.glass); flag('amoled', l.amoled); flag('wave', l.wave && l.glass)
  d.glassTint = l.tint
}

export const getLook = () => look
export const initLook = () => apply(look)
export function setLook(patch) {
  const next = { ...look, ...patch }
  if (!TINTS.some(x => x.id === next.tint)) next.tint = 'noir'
  for (const k of Object.keys(patch)) write(k, typeof next[k] === 'boolean' ? (next[k] ? '1' : '0') : next[k])
  look = next
  apply(look)
  listeners.forEach(f => f())
}
const subscribe = f => { listeners.add(f); return () => listeners.delete(f) }
export const useLook = () => useSyncExternalStore(subscribe, getLook)
