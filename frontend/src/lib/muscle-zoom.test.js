import { describe, it, expect } from 'vitest'
import { computeMuscleZoom, clampPan, easeInOutCubic, createMuscleZoomController, MIN_ZOOM, MAX_ZOOM } from './muscle-zoom.js'

describe('muscle-zoom math & controller', () => {
  it('clamps zoom scale between 1x and 5x and shifts up for bottom sheet', () => {
    const viewBox = { x: 0, y: 0, width: 200, height: 400 }
    const container = { width: 320, height: 400 }
    const bbox = { x: 60, y: 80, width: 80, height: 60 }
    const zNoSheet = computeMuscleZoom(bbox, viewBox, container, { fill: 0.6, sheetOffsetPx: 0 })
    const zWithSheet = computeMuscleZoom(bbox, viewBox, container, { fill: 0.6, sheetOffsetPx: 200 })
    expect(zWithSheet.scale).toBeGreaterThanOrEqual(MIN_ZOOM)
    expect(zWithSheet.scale).toBeLessThanOrEqual(MAX_ZOOM)
    expect(zWithSheet.ty).toBeLessThan(zNoSheet.ty) // shifts upward relative to no-sheet centering
  })
  it('clamps pan inside container bounds so body never leaves screen', () => {
    const p = clampPan(9999, -9999, 3, 300, 400)
    expect(Math.abs(p.tx)).toBeLessThan(9999)
    expect(Math.abs(p.ty)).toBeLessThan(9999)
    expect(clampPan(50, 50, 1, 300, 400)).toEqual({ scale: 1, tx: 0, ty: 0 })
  })
  it('evaluates ease-in-out-cubic endpoints and midpoint', () => {
    expect(easeInOutCubic(0)).toBe(0)
    expect(easeInOutCubic(0.5)).toBe(0.5)
    expect(easeInOutCubic(1)).toBe(1)
  })
  it('controller exposes selectMuscle, clearSelection, and flipView with flip-first behavior', () => {
    const ctrl = createMuscleZoomController('front')
    expect(ctrl.getState().side).toBe('front')
    // Hamstrings live on the back side -> flips first and marks pendingZoomId
    const s1 = ctrl.selectMuscle('hamstring')
    expect(s1.side).toBe('back')
    expect(s1.selectedId).toBe('hamstring')
    expect(s1.pendingZoomId).toBe('hamstring')
    // Flip back
    expect(ctrl.flipView().side).toBe('front')
    // Clear resets selection & zoom
    const cleared = ctrl.clearSelection()
    expect(cleared.selectedId).toBeNull()
    expect(cleared.scale).toBe(1)
  })
})
