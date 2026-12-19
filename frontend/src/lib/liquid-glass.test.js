import { describe, it, expect } from 'vitest'
import { smin, sdRoundBox, sdfNormal } from './liquid-glass.js'

describe('liquid-glass SDF math', () => {
  it('smin blends two values smoothly below their minimum', () => {
    expect(smin(1, 1, 0.5)).toBeLessThan(1)
    expect(smin(0, 5, 0.25)).toBe(0)
  })
  it('sdRoundBox is negative inside, ~0 on edge, positive outside', () => {
    expect(sdRoundBox(0, 0, 0.4, 0.4, 0.1)).toBeLessThan(0)
    expect(sdRoundBox(0.6, 0, 0.4, 0.4, 0.1)).toBeGreaterThan(0)
    expect(Math.abs(sdRoundBox(0.4, 0, 0.4, 0.4, 0.1))).toBeLessThan(0.01)
  })
  it('sdfNormal returns unit-length outward normal', () => {
    const [nx, ny] = sdfNormal(0.4, 0, 0.4, 0.4, 0.1)
    expect(nx).toBeGreaterThan(0.9)
    expect(Math.abs(Math.hypot(nx, ny) - 1)).toBeLessThan(0.02)
  })
})
