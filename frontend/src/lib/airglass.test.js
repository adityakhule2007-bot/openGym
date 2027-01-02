import { describe, expect, it } from 'vitest'
import {
  AIRGLASS_DEFAULTS, AIRGLASS_PRESETS, applyPreset, derivedUniforms, matchPreset,
  needsContrastScrim, normalizeGlass, springStiffness,
} from './airglass.js'

describe('AirGlass parameters', () => {
  it('defaults match the Clear preset', () => {
    expect(normalizeGlass()).toEqual(AIRGLASS_DEFAULTS)
    expect(matchPreset(AIRGLASS_DEFAULTS)).toBe('clear')
  })
  it('presets change only the six glass values', () => {
    const next = applyPreset({ ...AIRGLASS_DEFAULTS, cornerDp: 32 }, 'prism')
    expect(next.cornerDp).toBe(32)
    expect(next.refraction).toBe(AIRGLASS_PRESETS.prism.refraction)
    expect(next.dispersion).toBe(0.5)
    expect(matchPreset(next)).toBe('prism')
  })
  it('derives bezel and pull from size and refraction', () => {
    const u = derivedUniforms(AIRGLASS_DEFAULTS, 300, 120, 3)
    expect(u.bezel).toBeCloseTo(Math.min(20, 0.36 * 40) * 3)
    expect(u.pull).toBeCloseTo(Math.min(1.3, 120 / 40) * 0.7)
    expect(u.skipBlur).toBe(false)
  })
  it('uses the contrast scrim on clear glass', () => {
    expect(needsContrastScrim(AIRGLASS_DEFAULTS)).toBe(true)
    expect(needsContrastScrim(AIRGLASS_PRESETS.solid)).toBe(false)
  })
  it('converts spring response to stiffness', () => {
    expect(springStiffness(0.28)).toBeCloseTo((2 * Math.PI / 0.28) ** 2)
  })
})
