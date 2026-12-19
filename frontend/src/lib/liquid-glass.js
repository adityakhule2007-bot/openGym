// Pure Liquid Glass SDF lens-map generator & performance tier detector.
// Draws from:
//  - Liquid Glass Studio (smin smooth-min blending of SDF shapes)
//  - hyalite (SDF rounded-rect displacement lens map for SVG feDisplacementMap)
//  - liquidGL / ybouane/liquidglass (edge refraction, Fresnel rim highlights, optional chromatic aberration)
// Zero CSS blur, zero feGaussianBlur.

// Polynomial smooth minimum for blending two SDF shapes like droplets.
export function smin(a, b, k = 0.25) {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * k * 0.25
}

// Signed distance to a rounded rectangle centered at origin with half-extents (hx, hy) and corner radius r.
export function sdRoundBox(px, py, hx, hy, r) {
  const qx = Math.abs(px) - hx + r
  const qy = Math.abs(py) - hy + r
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
  const inside = Math.min(Math.max(qx, qy), 0)
  return out + inside - r
}

// Surface normal of sdRoundBox at (px, py) via central finite differences.
export function sdfNormal(px, py, hx, hy, r, eps = 0.002) {
  const dx = sdRoundBox(px + eps, py, hx, hy, r) - sdRoundBox(px - eps, py, hx, hy, r)
  const dy = sdRoundBox(px, py + eps, hx, hy, r) - sdRoundBox(px, py - eps, hx, hy, r)
  const len = Math.hypot(dx, dy) || 1
  return [dx / len, dy / len]
}

/**
 * Detect hardware tier for automatic performance fallback on low-end phones.
 * Returns 'full' | 'lite' | 'off'.
 */
export function detectGlassTier(preferred = 'auto') {
  if (preferred === 'full' || preferred === 'lite' || preferred === 'off') return preferred
  if (typeof window === 'undefined') return 'lite'
  try {
    if (window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches) return 'off'
    const cores = Number(navigator.hardwareConcurrency) || 4
    const mem = Number(navigator.deviceMemory) || 4
    if (cores <= 2 || mem <= 2) return 'lite'
    // Check WebGL availability as a rough GPU proxy.
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return 'lite'
    return 'full'
  } catch {
    return 'lite'
  }
}

/**
 * Generate an RGBA data URL displacement map encoding SDF bevel refraction vectors in R (X) and G (Y).
 * Neutral = 128; deflected toward edge normal along the outer bezel band (`bezel`).
 * Cached per (w, h, radius, bezel).
 */
const MAP_CACHE = new Map()
export function buildSdfDisplacementMap({ size = 128, radius = 0.24, bezel = 0.16, strength = 1 } = {}) {
  const key = `${size}:${radius}:${bezel}:${strength}`
  if (MAP_CACHE.has(key)) return MAP_CACHE.get(key)
  if (typeof document === 'undefined') return ''
  try {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    const img = ctx.createImageData(size, size)
    const d = img.data
    const hx = 0.48
    const hy = 0.48
    const r = Math.min(radius, hx, hy)

    for (let y = 0; y < size; y++) {
      const py = (y + 0.5) / size - 0.5
      for (let x = 0; x < size; x++) {
        const px = (x + 0.5) / size - 0.5
        const dist = sdRoundBox(px, py, hx, hy, r)
        let rx = 0, ry = 0
        if (dist <= 0 && dist >= -bezel) {
          // Smooth convex glass rim falloff (0 inside -> 1 at rim edge).
          const t = 1 - Math.abs(dist) / bezel
          const curve = t * t * (3 - 2 * t)
          const [nx, ny] = sdfNormal(px, py, hx, hy, r)
          rx = nx * curve * strength
          ry = ny * curve * strength
        }
        const i = (y * size + x) * 4
        d[i] = Math.max(0, Math.min(255, Math.round(128 + rx * 127)))
        d[i + 1] = Math.max(0, Math.min(255, Math.round(128 + ry * 127)))
        d[i + 2] = 128
        d[i + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    const url = canvas.toDataURL('image/png')
    MAP_CACHE.set(key, url)
    return url
  } catch {
    return ''
  }
}
