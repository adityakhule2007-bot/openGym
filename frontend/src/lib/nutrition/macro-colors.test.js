import { describe, it, expect } from 'vitest'
import { barPercents, resolveMacro, MACRO_DEFAULTS } from './macro-colors.js'

describe('meal bar percentages', () => {
  it('splits by calorie share and stays zero when everything is zero', () => {
    expect(barPercents(0, 0, 0)).toEqual([0, 0, 0])
    const [p, c, f] = barPercents(25, 50, 10)
    expect(p + c + f).toBeCloseTo(100, 5)
    expect(p).toBeCloseTo(10000 / 390, 5)
  })
})

describe('macro colour fallback', () => {
  it('keeps a valid hex and falls back on anything else', () => {
    expect(resolveMacro({ p: '#112233', c: 'red', f: '#zz' })).toEqual({
      p: '#112233', c: MACRO_DEFAULTS.c, f: MACRO_DEFAULTS.f,
    })
    expect(resolveMacro(null)).toEqual(MACRO_DEFAULTS)
  })
})
