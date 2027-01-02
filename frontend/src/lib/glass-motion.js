// AirGlass press and drag springs. Stiffness = (2π / response)².
import { SPRINGS, stepSpring } from './airglass.js'

const PRESS_SEL = 'button, .btn, .chip, .ng-btn, .ng-chip, .seg button'

export function installGlassMotion() {
  if (typeof window === 'undefined' || window.__ogGlassMotion) return
  window.__ogGlassMotion = true

  const states = new WeakMap()
  let raf = 0
  const tick = now => {
    raf = 0
    let live = false
    document.querySelectorAll('.ag-spring').forEach(el => {
      const st = states.get(el)
      if (!st) return
      const dt = Math.min(0.032, (now - st.t) / 1000 || 0.016)
      st.t = now
      const spec = st.pressed ? SPRINGS.pressIn : SPRINGS.pressRelease
      const next = stepSpring({ x: st.scale, v: st.v }, st.pressed ? SPRINGS.pressIn.scale : 1, spec.damping, spec.response, dt)
      st.scale = next.x
      st.v = next.v
      el.style.transform = `scale(${st.scale})`
      if (Math.abs(st.scale - (st.pressed ? SPRINGS.pressIn.scale : 1)) > 0.001 || Math.abs(st.v) > 0.001) live = true
      else if (!st.pressed) {
        el.style.transform = ''
        el.classList.remove('ag-spring')
      }
    })
    if (live) raf = requestAnimationFrame(tick)
  }

  const press = (el, on) => {
    if (!el || el.disabled) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    el.classList.add('ag-spring')
    const st = states.get(el) || { scale: 1, v: 0, t: performance.now(), pressed: false }
    st.pressed = on
    st.t = performance.now()
    states.set(el, st)
    if (!raf) raf = requestAnimationFrame(tick)
  }

  document.addEventListener('pointerdown', e => {
    const el = e.target.closest?.(PRESS_SEL)
    if (el) press(el, true)
  }, true)
  const release = e => {
    const el = e.target.closest?.(PRESS_SEL)
    if (el) press(el, false)
    document.querySelectorAll('.ag-spring').forEach(node => press(node, false))
  }
  document.addEventListener('pointerup', release, true)
  document.addEventListener('pointercancel', release, true)
}
