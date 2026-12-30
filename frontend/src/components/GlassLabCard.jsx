import { useEffect, useRef } from 'react'
import { DEFAULT_GLASS_PARAMS, setLook, useLook } from '../lib/look.js'
import { registerGlassElement } from '../lib/webgl-glass.js'

// Single-card interactive Liquid Glass Lab (P0.1):
// Lets the user inspect the rebuilt per-pixel WebGL SDF glass on ONE card with live controls
// for thickness, bevel width, refraction, highlight, chromatic aberration (off by default),
// and scope ("Preview card only" vs "All cards").
export default function GlassLabCard() {
  const cardRef = useRef(null)
  const look = useLook()
  const p = look.glassParams || DEFAULT_GLASS_PARAMS

  useEffect(() => registerGlassElement(cardRef.current), [])

  const setParam = (key, val) => setLook({ glassParams: { [key]: Number(val) } })

  return <div className="og-glass-lab-wrap">
    <div ref={cardRef} className="card og-glass-lab-card" data-glass-lab="1">
      <div className="og-brief-kicker">Liquid Glass Lab (Full WebGL SDF)</div>
      <h3 style={{ margin: '4px 0 4px', fontSize: 18 }}>Single-card shader preview</h3>
      <p className="muted small" style={{ margin: 0 }}>
        Per-pixel rounded-rect SDF computed at device pixel ratio with a C¹ convex bevel (zero inset edge lines, zero CSS blur).
      </p>
      <div className="og-lab-sliders">
        <label className="og-lab-s">
          <span>Thickness <b>{p.thickness.toFixed(2)}</b></span>
          <input type="range" min="0.1" max="1.2" step="0.05" value={p.thickness} onChange={e => setParam('thickness', e.target.value)} />
        </label>
        <label className="og-lab-s">
          <span>Bevel width <b>{Math.round(p.bevel)} px</b></span>
          <input type="range" min="6" max="42" step="1" value={p.bevel} onChange={e => setParam('bevel', e.target.value)} />
        </label>
        <label className="og-lab-s">
          <span>Refraction <b>{p.refraction.toFixed(2)}</b></span>
          <input type="range" min="0" max="1" step="0.05" value={p.refraction} onChange={e => setParam('refraction', e.target.value)} />
        </label>
        <label className="og-lab-s">
          <span>Highlight <b>{p.highlight.toFixed(2)}</b></span>
          <input type="range" min="0" max="1" step="0.05" value={p.highlight} onChange={e => setParam('highlight', e.target.value)} />
        </label>
      </div>
      <div className="ng-seg" style={{ marginTop: 10, marginBottom: 6 }} role="radiogroup" aria-label="Shader scope">
        <button role="radio" aria-checked={look.glassScope === 'preview'} className={look.glassScope === 'preview' ? 'on' : ''} onClick={() => setLook({ glassScope: 'preview' })}>
          This card only
        </button>
        <button role="radio" aria-checked={look.glassScope === 'all'} className={look.glassScope === 'all' ? 'on' : ''} onClick={() => setLook({ glassScope: 'all' })}>
          All cards
        </button>
      </div>
      <div className="row between" style={{ marginTop: 6 }}>
        <label className="ng-toggle" style={{ fontSize: 13.5 }}>
          <input type="checkbox" checked={look.chromatic} onChange={e => setLook({ chromatic: e.target.checked })} />
          Rim chromatic aberration (subtle)
        </label>
        <button className="ng-chip ghost" onClick={() => setLook({ glassParams: { ...DEFAULT_GLASS_PARAMS }, chromatic: false })}>
          Reset
        </button>
      </div>
    </div>
  </div>
}
