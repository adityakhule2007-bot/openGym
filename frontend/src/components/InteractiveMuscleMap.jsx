import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MUSCLES, INERT, MUSCLE_NAME, levelsOf } from '../lib/muscles.js'
import { FATIGUE_LEVELS } from '../lib/nutrition/fuel.js'
import {
  FLIP_DURATION_MS,
  SMALL_MUSCLES,
  buildMuscleInfoMap,
  clamp,
  clampPan,
  computeMuscleZoom,
  createMuscleZoomController,
} from '../lib/muscle-zoom.js'
import { hapticSelectMuscle, hapticFlip, hapticTap } from '../lib/haptics-v2.js'
import { motionOn } from '../lib/nutrition/motion.js'
import Icon from './Icon.jsx'

// Reuse cached body-paths geometry chunk.
let CACHE = null
let PENDING = null
function useBodyPaths() {
  const [paths, setPaths] = useState(CACHE)
  useEffect(() => {
    if (CACHE) return
    let alive = true
    PENDING = PENDING || import('../lib/body-paths.js').then(m => (CACHE = m.default))
    PENDING.then(p => { if (alive) setPaths(p) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return paths
}

function reducedMotion() {
  if (!motionOn()) return true
  if (typeof document !== 'undefined' && document.documentElement.dataset.animMode === 'off') return true
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true
  return false
}

const STATE_LABEL = { fatigued: 'Fatigued', recovering: 'Recovering', ready: 'Ready' }

export default function InteractiveMuscleMap({ S, bodyKg = 75, body = 'male', onMuscleChange }) {
  const paths = useBodyPaths()
  const viewportRef = useRef(null)
  const svgRef = useRef(null)
  const flipTimerRef = useRef(null)
  const dragRef = useRef(null)
  const swipeRef = useRef(null)
  const sheetDragRef = useRef(null)
  const pointersRef = useRef(new Map())
  const [flipping, setFlipping] = useState(false)
  const [sheetOffsetY, setSheetOffsetY] = useState(0)

  const [viewState, setViewState] = useState({
    side: 'front',
    selectedId: null,
    pendingZoomId: null,
    scale: 1,
    tx: 0,
    ty: 0,
    layers: false,
  })

  const controllerRef = useRef(null)
  if (!controllerRef.current) {
    controllerRef.current = createMuscleZoomController('front', next => setViewState(next))
  }

  const infoMap = useMemo(
    () => buildMuscleInfoMap({ S, bodyKg, unit: S?.unit || 'kg' }),
    [S, bodyKg]
  )
  const fatigueLoad = useMemo(
    () => Object.fromEntries(MUSCLES.map(m => [m, infoMap[m]?.fatigueValue || 0])),
    [infoMap]
  )
  const levels = useMemo(() => levelsOf(fatigueLoad, FATIGUE_LEVELS), [fatigueLoad])

  const g = paths && (paths[body] || paths.male)
  const currentView = g ? (viewState.side === 'back' ? g.back : g.front) : null

  // Lock background scrolling whenever the muscle detail sheet is open (P0.2).
  useEffect(() => {
    if (!viewState.selectedId) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prevOverflow }
  }, [viewState.selectedId])

  const zoomToMuscle = useCallback(slug => {
    const svg = svgRef.current
    const vp = viewportRef.current
    if (!svg || !vp || !currentView) return
    const nodes = svg.querySelectorAll(`[data-muscle-id="${slug}"]`)
    if (!nodes.length) return
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    nodes.forEach(node => {
      try {
        const b = node.getBBox()
        if (b.width > 0 || b.height > 0) {
          minX = Math.min(minX, b.x)
          minY = Math.min(minY, b.y)
          maxX = Math.max(maxX, b.x + b.width)
          maxY = Math.max(maxY, b.y + b.height)
        }
      } catch { /* ignore */ }
    })
    if (!Number.isFinite(minX)) return
    const [vx, vy, vw, vh] = String(currentView.vb).split(/\s+/).map(Number)
    const rect = vp.getBoundingClientRect()
    // Keep muscle comfortably inside the diagram viewport (zero harsh cropping!).
    const target = computeMuscleZoom(
      { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
      { x: vx, y: vy, width: vw, height: vh },
      { width: rect.width || 320, height: rect.height || 360 },
      { fill: 0.56, sheetOffsetPx: 0 }
    )
    // Cap slightly gentler inside the inline card frame so surrounding anatomy stays visible & crisp.
    target.scale = clamp(target.scale, 1.35, 3.8)
    controllerRef.current.setTransform(target)
  }, [currentView])

  const hasMuscleOnSide = useCallback((slug, side) => {
    if (!g) return false
    const v = side === 'back' ? g.back : g.front
    return Array.isArray(v?.p?.[slug]) && v.p[slug].length > 0
  }, [g])

  const selectMuscle = useCallback(id => {
    hapticSelectMuscle()
    onMuscleChange?.(id)
    const curSide = controllerRef.current.getState().side
    const sideForMuscle = hasMuscleOnSide(id, curSide) ? curSide : (curSide === 'front' ? 'back' : 'front')
    const st = controllerRef.current.selectMuscle(id, { sideForMuscle })
    if (st.pendingZoomId) {
      setFlipping(true)
      clearTimeout(flipTimerRef.current)
      flipTimerRef.current = setTimeout(() => {
        setFlipping(false)
        zoomToMuscle(id)
      }, reducedMotion() ? 0 : FLIP_DURATION_MS)
    } else {
      requestAnimationFrame(() => zoomToMuscle(id))
    }
  }, [hasMuscleOnSide, onMuscleChange, zoomToMuscle])

  const clearSelection = useCallback(() => {
    hapticTap()
    setSheetOffsetY(0)
    onMuscleChange?.(null)
    controllerRef.current.clearSelection()
  }, [onMuscleChange])

  const flipView = useCallback(() => {
    hapticFlip()
    setFlipping(true)
    const st = controllerRef.current.flipView()
    clearTimeout(flipTimerRef.current)
    flipTimerRef.current = setTimeout(() => {
      setFlipping(false)
      if (st.selectedId && hasMuscleOnSide(st.selectedId, st.side)) {
        zoomToMuscle(st.selectedId)
      } else if (st.selectedId) {
        controllerRef.current.setTransform({ scale: 1, tx: 0, ty: 0 })
      }
    }, reducedMotion() ? 0 : FLIP_DURATION_MS)
  }, [hasMuscleOnSide, zoomToMuscle])

  useEffect(() => {
    if (!viewState.selectedId) return
    const onKey = e => { if (e.key === 'Escape') clearSelection() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewState.selectedId, clearSelection])

  useEffect(() => () => clearTimeout(flipTimerRef.current), [])

  // Horizontal swipe on diagram rotates Front ↔ Back and stops propagation so parent tab swipe does NOT trigger! (P1.8)
  const onTouchStartDiagram = e => {
    e.stopPropagation()
    if (e.touches.length === 1 && viewState.scale <= 1.02) {
      swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }
    } else {
      swipeRef.current = null
    }
  }
  const onTouchMoveDiagram = e => {
    if (swipeRef.current || viewState.scale > 1.02) e.stopPropagation()
  }
  const onTouchEndDiagram = e => {
    e.stopPropagation()
    if (!swipeRef.current) return
    const dx = e.changedTouches[0].clientX - swipeRef.current.x
    const dy = e.changedTouches[0].clientY - swipeRef.current.y
    const dt = Date.now() - swipeRef.current.t
    swipeRef.current = null
    if (dt < 600 && Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      flipView()
    }
  }

  // Pointer drag-to-pan and 2-finger pinch-to-zoom while zoomed.
  const onPointerDown = e => {
    if (viewState.scale <= 1.01) return
    e.stopPropagation()
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 1) {
      dragRef.current = { sx: e.clientX, sy: e.clientY, tx: viewState.tx, ty: viewState.ty, moved: false }
    } else if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()]
      dragRef.current = {
        pinchDist: Math.hypot(a.x - b.x, a.y - b.y),
        pinchScale: viewState.scale,
        tx: viewState.tx,
        ty: viewState.ty,
      }
    }
  }
  const onPointerMove = e => {
    if (!pointersRef.current.has(e.pointerId) || !dragRef.current) return
    e.stopPropagation()
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const vp = viewportRef.current
    if (!vp) return
    const rect = vp.getBoundingClientRect()
    if (pointersRef.current.size === 2 && dragRef.current.pinchDist) {
      const [a, b] = [...pointersRef.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const nextScale = clamp(dragRef.current.pinchScale * (dist / Math.max(1, dragRef.current.pinchDist)), 1, 5)
      const next = clampPan(dragRef.current.tx, dragRef.current.ty, nextScale, rect.width, rect.height)
      controllerRef.current.setTransform(next)
    } else if (pointersRef.current.size === 1 && dragRef.current.sx !== undefined) {
      const dx = e.clientX - dragRef.current.sx
      const dy = e.clientY - dragRef.current.sy
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragRef.current.moved = true
      const next = clampPan(dragRef.current.tx + dx, dragRef.current.ty + dy, viewState.scale, rect.width, rect.height)
      controllerRef.current.setTransform(next)
    }
  }
  const onPointerUp = e => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size === 0) dragRef.current = null
  }

  // Swipe-down gesture to dismiss bottom sheet.
  const onSheetTouchStart = e => { sheetDragRef.current = e.touches[0].clientY }
  const onSheetTouchMove = e => {
    if (sheetDragRef.current == null) return
    const dy = Math.max(0, e.touches[0].clientY - sheetDragRef.current)
    setSheetOffsetY(dy)
  }
  const onSheetTouchEnd = () => {
    if (sheetOffsetY > 75) clearSelection()
    else setSheetOffsetY(0)
    sheetDragRef.current = null
  }

  const info = viewState.selectedId ? infoMap[viewState.selectedId] : null
  const noMotion = reducedMotion()

  const sheetPortal = info && typeof document !== 'undefined' ? createPortal(
    <div
      className="og-msheet-scrim"
      onClick={clearSelection}
      onTouchMove={e => { if (e.target === e.currentTarget) e.preventDefault() }}
    >
      <div
        className="og-msheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${info.name} details`}
        style={{ transform: sheetOffsetY ? `translateY(${sheetOffsetY}px)` : undefined }}
        onClick={e => e.stopPropagation()}
        onTouchStart={onSheetTouchStart}
        onTouchMove={onSheetTouchMove}
        onTouchEnd={onSheetTouchEnd}
      >
        <div className="og-msheet-grab" aria-hidden="true" />
        <div className="og-msheet-hd">
          <div>
            <small className="muted">{info.group}</small>
            <h3>{info.name}</h3>
          </div>
          <div className="ng-row" style={{ gap: 8 }}>
            <span className={'og-fchip ' + info.fatigueState}>{STATE_LABEL[info.fatigueState]} · {info.fatiguePct}%</span>
            <button className="iconbtn" onClick={clearSelection} aria-label="Close muscle details"><Icon name="xmark" /></button>
          </div>
        </div>

        <div className="og-mgrid">
          <div><small>Recovery</small><b>{info.recoveryTime}</b></div>
          <div><small>Last trained</small><b>{info.lastTrainedDate}</b></div>
          <div><small>Weekly sets</small><b>{info.weeklySets}</b></div>
          <div><small>Weekly volume</small><b>{info.weeklyVolume.toLocaleString()} {S?.unit || 'kg'}</b></div>
        </div>

        <div className="og-mchart-wrap">
          <small className="muted">7-day fatigue</small>
          <div className="og-mchart" role="img" aria-label="7-day fatigue chart">
            {info.sevenDayFatigue.map((d, i) => (
              <div className="og-mbar-col" key={i}>
                <i style={{
                  height: Math.max(6, d.value) + '%',
                  background: d.value > 50 ? 'var(--red)' : d.value >= 25 ? 'var(--yellow)' : 'var(--label-3)',
                }} />
                <span>{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        {info.topExercises.length > 0 && (
          <div className="og-mtopex">
            <small className="muted">Top exercises</small>
            <div className="og-mchips">
              {info.topExercises.map(ex => <span className="og-mchip" key={ex}>{ex}</span>)}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  ) : null

  return <div className={'og-imap' + (viewState.selectedId ? ' has-sel' : '') + (noMotion ? ' no-motion' : '')} data-muscle-swipe="1">
    {/* Screen-reader-only flip control (gesture replaces visible Front/Flip button per P1.8). */}
    <button
      type="button"
      className="sr-only"
      onClick={flipView}
      aria-label={`Flip muscle diagram to ${viewState.side === 'front' ? 'back' : 'front'} view`}
    >
      Flip to {viewState.side === 'front' ? 'back' : 'front'}
    </button>

    <div className="og-imap-hint-row">
      <span className="og-imap-side">{viewState.side === 'front' ? 'Front view' : 'Back view'}</span>
      <span className="dim small">Swipe left/right to flip</span>
      <div className="ng-row" style={{ gap: 6, marginInlineStart: 'auto' }}>
        <button
          className={'ng-chip ghost' + (viewState.layers ? ' on' : '')}
          style={{ padding: '4px 10px', fontSize: 12 }}
          onClick={() => { hapticTap(); controllerRef.current.toggleLayers() }}
          aria-pressed={viewState.layers}
        >
          Layers
        </button>
        {viewState.selectedId && (
          <button className="ng-chip ghost" style={{ padding: '4px 10px', fontSize: 12 }} onClick={clearSelection} aria-label="Reset zoom">
            Reset
          </button>
        )}
      </div>
    </div>

    <div
      ref={viewportRef}
      className={'bodymap hm-fatigue og-imap-vp' + (flipping ? ' flipping' : '')}
      onTouchStart={onTouchStartDiagram}
      onTouchMove={onTouchMoveDiagram}
      onTouchEnd={onTouchEndDiagram}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={e => {
        if (dragRef.current?.moved) return
        if (e.target === e.currentTarget || e.target.tagName === 'svg') clearSelection()
      }}
      role="region"
      aria-label="Interactive muscle fatigue diagram. Swipe horizontally or use the flip button to switch between front and back."
    >
      {currentView ? (
        <div
          className="og-imap-stage"
          style={{
            transform: `translate3d(${viewState.tx}px, ${viewState.ty}px, 0) scale(${viewState.scale})`,
            transition: dragRef.current ? 'none' : (noMotion ? 'none' : 'transform 450ms cubic-bezier(0.645, 0.045, 0.355, 1)'),
          }}
        >
          <svg
            ref={svgRef}
            className={'bm-v hm-fatigue' + (viewState.layers ? ' show-layers' : '')}
            viewBox={currentView.vb}
            role="group"
            aria-label={`${viewState.side} body muscles`}
          >
            {INERT.map(slug => (currentView.p[slug] || []).map((d, i) => (
              <path key={slug + i} className="bm-sil" d={d} onClick={clearSelection} />
            )))}
            {MUSCLES.map(slug => {
              const pathsForSlug = currentView.p[slug] || []
              if (!pathsForSlug.length) return null
              const isSelected = viewState.selectedId === slug
              const isDimmed = Boolean(viewState.selectedId && !isSelected)
              const isSmall = SMALL_MUSCLES.has(slug)
              return <g key={slug} className={'og-mgroup' + (isSelected ? ' selected' : '') + (isDimmed ? ' dimmed' : '')}>
                {isSmall && pathsForSlug.map((d, i) => (
                  <path
                    key={`hit-${slug}-${i}`}
                    d={d}
                    className="og-mhit"
                    fill="transparent"
                    stroke="transparent"
                    strokeWidth="120"
                    onClick={ev => { ev.stopPropagation(); selectMuscle(slug) }}
                  />
                ))}
                {pathsForSlug.map((d, i) => (
                  <path
                    key={`${slug}-${i}`}
                    data-muscle-id={slug}
                    className={'bm-m l' + (levels[slug] || 0) + (isSelected ? ' sel og-mpulse' : '')}
                    d={d}
                    role="button"
                    tabIndex={0}
                    aria-label={`${MUSCLE_NAME[slug] || slug}, ${STATE_LABEL[infoMap[slug]?.fatigueState || 'ready']}`}
                    aria-pressed={isSelected}
                    onClick={ev => { ev.stopPropagation(); selectMuscle(slug) }}
                    onKeyDown={ev => {
                      if (ev.key === 'Enter' || ev.key === ' ') {
                        ev.preventDefault()
                        selectMuscle(slug)
                      }
                    }}
                  >
                    <title>{MUSCLE_NAME[slug] || slug}</title>
                  </path>
                ))}
              </g>
            })}
          </svg>
        </div>
      ) : (
        <div className="bm-ph" aria-hidden="true" />
      )}
    </div>

    <div className="ng-flegend" aria-hidden="true">
      <span><i className="f4" />Fatigued</span>
      <span><i className="f2" />Recovering</span>
      <span><i className="f0" />Ready</span>
    </div>

    {sheetPortal}
  </div>
}
