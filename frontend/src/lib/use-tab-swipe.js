// Horizontal swipe-between-tabs hook (P1.8).
// Respects:
//  - vertical scrolling (locks out if |dy| > |dx|)
//  - touches starting inside muscle diagram ([data-muscle-swipe="1"])
//  - touches starting on charts/sliders/inputs/horizontal rails
//  - left-edge Android back gesture (startX < 24px)
// Exposes live `dragOffset` (px) so the tab indicator can follow the finger smoothly.
import { useRef, useState } from 'react'

export function useTabSwipe(tabs, activeTab, onSwitch) {
  const startRef = useRef(null)
  const [dragOffset, setDragOffset] = useState(0)
  const [direction, setDirection] = useState(0) // -1 left (prev), +1 right (next)

  const shouldIgnore = target => {
    if (!target || typeof target.closest !== 'function') return false
    return Boolean(
      target.closest('[data-muscle-swipe="1"]') ||
      target.closest('svg.ng-chart, .ng-rail, .og-imap, input, select, textarea, .chart, .leaflet-container')
    )
  }

  const onTouchStart = e => {
    if (!e.touches || e.touches.length !== 1) return
    const t = e.touches[0]
    if (t.clientX < 24 || t.clientX > window.innerWidth - 16) return
    if (shouldIgnore(e.target)) return
    startRef.current = { x: t.clientX, y: t.clientY, decided: null }
  }

  const onTouchMove = e => {
    const st = startRef.current
    if (!st || !e.touches || e.touches.length !== 1) return
    const dx = e.touches[0].clientX - st.x
    const dy = e.touches[0].clientY - st.y
    if (!st.decided) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        st.decided = 'v'
        return
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        st.decided = 'h'
      }
    }
    if (st.decided === 'h') {
      setDragOffset(Math.max(-90, Math.min(90, dx * 0.45)))
    }
  }

  const onTouchEnd = e => {
    const st = startRef.current
    startRef.current = null
    if (!st || st.decided !== 'h') {
      setDragOffset(0)
      return
    }
    const dx = (e.changedTouches?.[0]?.clientX ?? st.x) - st.x
    setDragOffset(0)
    const idx = tabs.indexOf(activeTab)
    if (dx < -55 && idx < tabs.length - 1) {
      setDirection(1)
      onSwitch(tabs[idx + 1], 1)
    } else if (dx > 55 && idx > 0) {
      setDirection(-1)
      onSwitch(tabs[idx - 1], -1)
    }
  }

  return {
    handlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: () => { startRef.current = null; setDragOffset(0) } },
    dragOffset,
    direction,
    setDirection,
  }
}
