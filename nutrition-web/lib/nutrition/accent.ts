export const DEFAULT_ACCENT = '#e2b963'

export const ACCENT_PRESETS: Array<{ id: string; label: string; color: string }> = [
  { id: 'champagne', label: 'Champagne', color: '#e2b963' },
  { id: 'rose', label: 'Rose gold', color: '#eaa795' },
  { id: 'platinum', label: 'Platinum', color: '#d6dae1' },
  { id: 'emerald', label: 'Emerald', color: '#3ddc97' },
  { id: 'sapphire', label: 'Sapphire', color: '#5b8cff' },
  { id: 'amethyst', label: 'Amethyst', color: '#b794f6' },
  { id: 'crimson', label: 'Crimson', color: '#ff4d6d' },
  { id: 'volt', label: 'Volt', color: '#c6f135' },
]

const HEX = /^#([0-9a-f]{6})$/i

export function isHex(value: string): boolean {
  return HEX.test(value)
}

type RGB = [number, number, number]

function toRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function css([r, g, b]: RGB, alpha = 1): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`
}

function luminance([r, g, b]: RGB): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

const WHITE: RGB = [255, 255, 255]
const BLACK: RGB = [0, 0, 0]

/** Derives every accent-dependent CSS variable from one user-picked colour. */
export function accentVars(hex: string, mode: 'dark' | 'light'): Record<string, string> {
  const safe = isHex(hex) ? hex : DEFAULT_ACCENT
  const light = mode === 'light'
  // On a light surface the raw accent loses contrast, so deepen it.
  const base = light ? mix(toRgb(safe), BLACK, 0.4) : toRgb(safe)
  const highlight = light ? mix(base, BLACK, 0.25) : mix(base, WHITE, 0.55)
  const onAccent = luminance(base) > 0.35 ? '#120d03' : '#ffffff'

  return {
    '--og-acc': css(base),
    '--og-acc-2': css(highlight),
    '--og-acc-soft': css(base, light ? 0.14 : 0.16),
    '--og-acc-line': css(base, 0.45),
    '--og-on-acc': onAccent,
    '--og-surface-3': css(base, 0.1),
    '--og-rim-3': css(base, light ? 0.5 : 0.42),
  }
}
