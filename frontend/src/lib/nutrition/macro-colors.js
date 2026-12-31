// Shared macro colour tokens and the meal-bar split. One place so rings, bars, dots and charts agree.
const KEY = 'opengym:macro-colors'

export const MACRO_DEFAULTS = { p: '#FF6B6B', c: '#38BDF8', f: '#FBBF24' }

export const isHex = s => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s)

export const resolveMacro = saved => ({
  p: isHex(saved?.p) ? saved.p : MACRO_DEFAULTS.p,
  c: isHex(saved?.c) ? saved.c : MACRO_DEFAULTS.c,
  f: isHex(saved?.f) ? saved.f : MACRO_DEFAULTS.f,
})

// Protein, carbs, fat as a share of calories (4, 4 and 9 kcal/g). Zero of everything stays zero, never NaN.
export const barPercents = (p, c, f) => {
  const k = [(+p || 0) * 4, (+c || 0) * 4, (+f || 0) * 9]
  const s = k[0] + k[1] + k[2]
  return s > 0 ? k.map(x => x / s * 100) : [0, 0, 0]
}

export const loadMacroColors = () => {
  try { return resolveMacro(JSON.parse(localStorage.getItem(KEY) || '{}')) } catch { return { ...MACRO_DEFAULTS } }
}

export const saveMacroColors = next => {
  const clean = resolveMacro(next)
  try { localStorage.setItem(KEY, JSON.stringify(clean)) } catch { /* ignore */ }
  applyMacroColors(clean)
  return clean
}

export const applyMacroColors = colors => {
  const c = resolveMacro(colors)
  const root = document.documentElement
  root.style.setProperty('--macro-p', c.p)
  root.style.setProperty('--macro-c', c.c)
  root.style.setProperty('--macro-f', c.f)
  root.style.setProperty('--ng-p1', c.p)
  root.style.setProperty('--ng-c1', c.c)
  root.style.setProperty('--ng-f1', c.f)
  return c
}
