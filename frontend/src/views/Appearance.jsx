import { useState } from 'react'
import { useUi, setUi, resetUi, PRESETS, ACCENTS } from '../lib/ui.js'

const Slider = ({ label, k, min, max, step, ui, unit = '' }) => <label className="ap-row">
  <span>{label}<b>{ui[k]}{unit}</b></span>
  <input type="range" min={min} max={max} step={step} value={ui[k]} onChange={e => setUi({ [k]: Number(e.target.value) })} />
</label>

export default function Appearance() {
  const ui = useUi()
  const [open, setOpen] = useState(false)
  return <div className="card ng-form ap">
    <button type="button" className="ap-head" aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <span className="ng-sec first">Wallpaper &amp; glass</span><span aria-hidden="true">{open ? '−' : '+'}</span>
    </button>
    {open && <div className="ap-body">
      <div className="ng-seg" role="radiogroup" aria-label="Wave preset">{Object.entries(PRESETS).map(([k, p]) =>
        <button key={k} type="button" role="radio" aria-checked={ui.preset === k} className={ui.preset === k ? 'on' : ''} onClick={() => setUi({ preset: k })}>{p.label}</button>)}</div>
      <div className="ap-acc" role="radiogroup" aria-label="Accent">{ACCENTS.map(c =>
        <button key={c || 'default'} type="button" role="radio" aria-checked={ui.accent === c} aria-label={c ? 'Accent ' + c : 'Default accent'}
          className={ui.accent === c ? 'on' : ''} style={{ background: c || 'var(--surface-3)' }} onClick={() => setUi({ accent: c })}>{c ? '' : 'A'}</button>)}</div>
      <Slider label="Wave speed" k="speed" min={0.4} max={1.6} step={0.1} ui={ui} unit="x" />
      <Slider label="Wave height" k="amp" min={8} max={32} step={2} ui={ui} unit="px" />
      <Slider label="Wave layers" k="count" min={1} max={2} step={1} ui={ui} />
      <Slider label="Glass opacity" k="glassA" min={0.55} max={0.85} step={0.05} ui={ui} />
      <Slider label="Glass saturation" k="sat" min={1} max={1.4} step={0.05} ui={ui} />
      <div className="ng-seg" role="radiogroup" aria-label="Motion">{['full', 'reduced', 'off'].map(m =>
        <button key={m} type="button" role="radio" aria-checked={ui.motion === m} className={ui.motion === m ? 'on' : ''} onClick={() => setUi({ motion: m })}>{m[0].toUpperCase() + m.slice(1)}</button>)}</div>
      <button type="button" className="ap-reset" onClick={resetUi}>Reset</button>
    </div>}
  </div>
}
