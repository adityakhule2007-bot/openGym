// AirGlass liquid-glass parameters, presets, derived shader uniforms, and springs.
// Lengths are CSS px (dp). Multiply by devicePixelRatio before the shader.

export const AIRGLASS_KEY = 'opengym:airglass'

export const AIRGLASS_DEFAULTS = {
  blurDp: 2,
  refraction: 0.70,
  dispersion: 0.22,
  tint: '#9FC8C0',
  opacity: 0.10,
  cornerDp: 28,
  specular: 0.30,
}

export const AIRGLASS_RANGES = {
  blurDp: { min: 0, max: 30, step: 1 },
  refraction: { min: 0, max: 1.5, step: 0.01 },
  dispersion: { min: 0, max: 0.60, step: 0.01 },
  opacity: { min: 0, max: 0.60, step: 0.01 },
  cornerDp: { min: 12, max: 40, step: 1 },
  specular: { min: 0, max: 1, step: 0.01 },
}

export const AIRGLASS_PRESETS = {
  clear: { blurDp: 2, refraction: 0.70, dispersion: 0.22, tint: '#9FC8C0', opacity: 0.10, specular: 0.30 },
  frosted: { blurDp: 16, refraction: 0.45, dispersion: 0.00, tint: '#DDE7E8', opacity: 0.16, specular: 0.24 },
  deep: { blurDp: 8, refraction: 0.90, dispersion: 0.12, tint: '#0A1214', opacity: 0.42, specular: 0.36 },
  prism: { blurDp: 0, refraction: 1.20, dispersion: 0.50, tint: '#8CE6D0', opacity: 0.06, specular: 0.55 },
  solid: { blurDp: 24, refraction: 0.00, dispersion: 0.00, tint: '#151A1B', opacity: 0.60, specular: 0.12 },
}

export const AIRGLASS_PRESET_IDS = ['clear', 'frosted', 'deep', 'prism', 'solid']

export const TINT_SWATCHES = ['#9FC8C0', '#8CE6D0', '#7FB4FF', '#B9A2FF', '#FF9EB5', '#FFC98A', '#DDE7E8', '#0A1214']

export const SPRINGS = {
  pressIn: { damping: 0.625, response: 0.28, scale: 0.945 },
  pressRelease: { damping: 0.5, response: 0.38 },
  dragStretch: { damping: 0.56, response: 0.444, maxScaleX: 1.08 },
  dragRelease: { damping: 0.5, response: 0.38, clampPx: [48, 32], follow: [0.18, 0.12] },
}

const clamp = (n, a, b) => Math.min(b, Math.max(a, n))

export function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '')
  const full = h.length === 3 ? [...h].map(c => c + c).join('') : h
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [0.624, 0.784, 0.753]
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255)
}

export function normalizeGlass(raw = {}) {
  const src = { ...AIRGLASS_DEFAULTS, ...raw }
  const tint = /^#[0-9a-fA-F]{6}$/.test(src.tint) ? src.tint.toUpperCase() : AIRGLASS_DEFAULTS.tint
  return {
    blurDp: clamp(Number(src.blurDp), 0, 30),
    refraction: clamp(Number(src.refraction), 0, 1.5),
    dispersion: clamp(Number(src.dispersion), 0, 0.60),
    tint,
    opacity: clamp(Number(src.opacity), 0, 0.60),
    cornerDp: clamp(Number(src.cornerDp), 12, 40),
    specular: clamp(Number(src.specular), 0, 1),
  }
}

export function loadAirGlass() {
  try {
    const raw = localStorage.getItem(AIRGLASS_KEY)
    if (raw) return normalizeGlass(JSON.parse(raw))
  } catch { /* ignore */ }
  return { ...AIRGLASS_DEFAULTS }
}

export function saveAirGlass(settings) {
  try { localStorage.setItem(AIRGLASS_KEY, JSON.stringify(normalizeGlass(settings))) } catch { /* ignore */ }
}

export function matchPreset(settings) {
  const s = normalizeGlass(settings)
  for (const id of AIRGLASS_PRESET_IDS) {
    const p = AIRGLASS_PRESETS[id]
    if (s.blurDp === p.blurDp && s.refraction === p.refraction && s.dispersion === p.dispersion
      && s.tint.toUpperCase() === p.tint.toUpperCase() && s.opacity === p.opacity && s.specular === p.specular) {
      return id
    }
  }
  return null
}

export function applyPreset(settings, id) {
  const p = AIRGLASS_PRESETS[id]
  if (!p) return normalizeGlass(settings)
  return normalizeGlass({ ...settings, ...p })
}

export function derivedUniforms(settings, widthPx, heightPx, dpr) {
  const s = normalizeGlass(settings)
  const shorterDp = Math.min(widthPx, heightPx) / Math.max(dpr, 0.001)
  const bezelDp = Math.min(20, 0.36 * shorterDp)
  const pull = Math.min(1.3, 120 / Math.max(shorterDp, 1)) * s.refraction
  return {
    radius: Math.min(s.cornerDp, shorterDp * 0.5) * dpr,
    bezel: bezelDp * dpr,
    pull,
    dispersion: s.dispersion,
    shine: s.specular,
    sheen: s.specular * 0.375,
    tint: [...hexToRgb(s.tint), s.opacity],
    blurPx: s.blurDp * dpr,
    skipBlur: s.blurDp < 0.5,
  }
}

export function needsContrastScrim(settings) {
  const s = normalizeGlass(settings)
  return s.opacity < 0.2 && s.blurDp < 6
}

export function springStiffness(response) {
  const w = (2 * Math.PI) / response
  return w * w
}

export function stepSpring(state, target, damping, response, dt) {
  const stiffness = springStiffness(response)
  const x = state.x - target
  const v = state.v
  const a = -stiffness * x - 2 * damping * Math.sqrt(stiffness) * v
  const nv = v + a * dt
  const nx = state.x + nv * dt
  return { x: nx, v: nv }
}
