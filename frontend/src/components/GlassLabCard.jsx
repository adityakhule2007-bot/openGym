import { useEffect, useRef } from 'react'
import { setLook, useLook } from '../lib/look.js'
import { registerGlassElement } from '../lib/webgl-glass.js'
import {
  AIRGLASS_DEFAULTS, AIRGLASS_PRESET_IDS, AIRGLASS_RANGES,
  TINT_SWATCHES, applyPreset, matchPreset, normalizeGlass,
} from '../lib/airglass.js'

const PRESET_LABEL = { clear: 'Clear', frosted: 'Frosted', deep: 'Deep', prism: 'Prism', solid: 'Solid' }

function Slider({ label, value, range, display, onChange }) {
  return <label className="og-lab-s">
    <span>{label} <b>{display}</b></span>
    <input type="range" min={range.min} max={range.max} step={range.step} value={value} onChange={e => onChange(e.target.value)} />
  </label>
}

// AirGlass controls: live preview, five presets, and the same sliders as AirGlass.
export default function GlassLabCard() {
  const cardRef = useRef(null)
  const look = useLook()
  const p = normalizeGlass(look.airglass || look.glassParams)
  const preset = matchPreset(p)

  useEffect(() => registerGlassElement(cardRef.current), [])

  const patch = next => setLook({ airglass: next })

  return <div className="og-glass-lab-wrap">
    <div className="og-ag-preview-stage" aria-hidden="true">
      <div className="og-ag-stripes" />
      <div ref={cardRef} className="card og-glass-lab-card" data-glass-lab="1">
        <div className="og-brief-kicker">AirGlass</div>
        <h3 style={{ margin: '4px 0 4px', fontSize: 18 }}>Liquid glass preview</h3>
        <p className="muted small" style={{ margin: 0 }}>Same refraction, dispersion, blur, tint and specular as AirGlass.</p>
      </div>
    </div>

    <div className="og-ag-presets" role="radiogroup" aria-label="Glass presets">
      {AIRGLASS_PRESET_IDS.map(id => (
        <button key={id} role="radio" aria-checked={preset === id} className={'ng-chip' + (preset === id ? ' on' : '')}
          onClick={() => patch(applyPreset(p, id))}>
          {PRESET_LABEL[id]}
        </button>
      ))}
    </div>

    <div className="og-lab-sliders">
      <Slider label="Blur" value={p.blurDp} range={AIRGLASS_RANGES.blurDp} display={`${Math.round(p.blurDp)} dp`} onChange={v => patch({ blurDp: Number(v) })} />
      <Slider label="Refraction" value={p.refraction} range={AIRGLASS_RANGES.refraction} display={p.refraction.toFixed(2)} onChange={v => patch({ refraction: Number(v) })} />
      <Slider label="Dispersion" value={p.dispersion} range={AIRGLASS_RANGES.dispersion} display={p.dispersion.toFixed(2)} onChange={v => patch({ dispersion: Number(v) })} />
      <Slider label="Opacity" value={p.opacity} range={AIRGLASS_RANGES.opacity} display={p.opacity.toFixed(2)} onChange={v => patch({ opacity: Number(v) })} />
      <Slider label="Corner radius" value={p.cornerDp} range={AIRGLASS_RANGES.cornerDp} display={`${Math.round(p.cornerDp)} dp`} onChange={v => patch({ cornerDp: Number(v) })} />
      <Slider label="Specular" value={p.specular} range={AIRGLASS_RANGES.specular} display={p.specular.toFixed(2)} onChange={v => patch({ specular: Number(v) })} />
    </div>

    <div className="og-ag-swatches" role="radiogroup" aria-label="Glass tint">
      {TINT_SWATCHES.map(hex => (
        <button key={hex} role="radio" aria-checked={p.tint.toUpperCase() === hex} aria-label={hex}
          className={'og-ag-swatch' + (p.tint.toUpperCase() === hex ? ' on' : '')}
          style={{ background: hex }} onClick={() => patch({ tint: hex })} />
      ))}
      <label className="og-ag-swatch og-ag-picker" aria-label="Custom tint">
        <input type="color" value={p.tint} onChange={e => patch({ tint: e.target.value })} />
      </label>
    </div>

    <div className="row between" style={{ marginTop: 8 }}>
      <button className="ng-chip ghost" onClick={() => patch({ ...AIRGLASS_DEFAULTS })}>Reset</button>
    </div>
  </div>
}
