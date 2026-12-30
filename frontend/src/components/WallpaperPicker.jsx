import { useEffect, useRef, useState } from 'react'
import { useLook, setLook } from '../lib/look.js'
import { loadWallpaper, saveWallpaper, clearWallpaper, subscribeWallpaper } from '../lib/wallpaper.js'
import { fmtBytes } from '../lib/storage-usage.js'
import { tap, ok, warn } from '../lib/nutrition/haptics.js'
import { hapticTap, hapticGoalTick } from '../lib/haptics-v2.js'
import GlassLabCard from './GlassLabCard.jsx'

// Wide layered ribbons + smooth SDF droplets + 4 pure-black AMOLED options + custom wallpaper.
const WP_PRESETS = [
  { id: 'wave', label: 'Silk ribbons', bg: 'linear-gradient(135deg, #071633, #173a7a 52%, #091326)' },
  { id: 'droplets', label: 'Droplets', bg: 'radial-gradient(circle at 35% 40%, #1c3a6e, #000 68%)' },
  { id: 'aurora', label: 'Deep aurora', bg: 'linear-gradient(155deg, #000 20%, #0d4b61 55%, #3c1e6e 90%)' },
  { id: 'ember', label: 'Ember', bg: 'radial-gradient(circle at 30% 80%, #8a2c0b, #360c14 48%, #000 85%)' },
  { id: 'emerald', label: 'Emerald', bg: 'radial-gradient(circle at 70% 30%, #0b5d40, #052e3a 50%, #000 85%)' },
  { id: 'metal', label: 'Liquid metal', bg: 'linear-gradient(135deg, #000 10%, #2b3547 50%, #06080d 90%)' },
  { id: 'custom', label: 'Custom', bg: 'linear-gradient(135deg, #1e1e26, #2f3344)' },
  { id: 'none', label: 'Off', bg: '#000' },
]

const TIERS = [
  ['auto', 'Auto'],
  ['full', 'Full'],
  ['lite', 'Lite'],
  ['off', 'Off'],
]

export default function WallpaperPicker() {
  const look = useLook()
  const inputRef = useRef(null)
  const [wp, setWp] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    loadWallpaper().then(setWp).catch(() => {})
    return subscribeWallpaper(setWp)
  }, [])

  const onFile = async ev => {
    const file = ev.target.files?.[0]
    ev.target.value = ''
    if (!file) return
    setBusy(true); setErr(''); setNote('')
    try {
      const saved = await saveWallpaper(file)
      setWp(saved)
      setLook({ wallpaper: 'custom', wave: true, glass: true })
      const savedStr = saved.origSize > saved.size
        ? `Compressed ${fmtBytes(saved.origSize)} → ${fmtBytes(saved.size)}.`
        : `Saved (${fmtBytes(saved.size)}).`
      setNote(savedStr)
      ok()
    } catch (e) {
      setErr(e?.message || 'Could not load wallpaper.')
      warn()
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    tap()
    await clearWallpaper()
    setWp(null)
    setLook({ wallpaper: 'wave', wave: true })
    setErr('')
    setNote('Reset to default silk ribbons.')
  }

  return <div className="og-wp-picker">
    <div className="ng-sec first">Live background & AMOLED scenes</div>
    <div className="og-wp-grid" role="radiogroup" aria-label="Background preset">
      {WP_PRESETS.map(pr => (
        <button
          key={pr.id}
          role="radio"
          aria-checked={look.wallpaper === pr.id}
          className={'og-wp-tile' + (look.wallpaper === pr.id ? ' on' : '')}
          onClick={() => { tap(); setLook({ wallpaper: pr.id, wave: pr.id !== 'none' }) }}
        >
          <span className="og-wp-swatch" style={{ background: pr.bg }} />
          <small>{pr.label}</small>
        </button>
      ))}
    </div>

    {look.wallpaper === 'custom' && (
      <div className="og-wp-preview-box">
        {wp?.url ? (
          wp.kind === 'video'
            ? <video src={wp.url} autoPlay loop muted playsInline className="og-wp-preview" />
            : <img src={wp.url} alt="Wallpaper preview" className="og-wp-preview" />
        ) : (
          <div className="og-wp-empty muted small">No custom wallpaper selected yet. Pick a picture, GIF, or short video.</div>
        )}
        <div className="ng-row" style={{ marginTop: 8 }}>
          <button className="ng-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? 'Compressing…' : (wp ? 'Replace wallpaper' : 'Choose photo / GIF / video')}
          </button>
          {wp && <button className="ng-btn ghost" onClick={reset}>Reset</button>}
        </div>
        <input ref={inputRef} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" hidden onChange={onFile} />
        <p className="ng-muted">Images are downscaled and compressed automatically. Videos pause when the app is hidden.</p>
      </div>
    )}

    {look.wallpaper !== 'custom' && (
      <div className="ng-row" style={{ marginTop: 6 }}>
        <button className="ng-btn ghost" disabled={busy} onClick={() => inputRef.current?.click()}>
          Upload custom wallpaper
        </button>
        {wp && <button className="ng-btn ghost" onClick={reset}>Clear saved</button>}
        <input ref={inputRef} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" hidden onChange={onFile} />
      </div>
    )}

    <div className="ng-sec" style={{ marginTop: 14 }}>Liquid Glass refraction tier</div>
    <div className="ng-seg" role="radiogroup" aria-label="Glass refraction tier">
      {TIERS.map(([id, label]) => (
        <button
          key={id}
          role="radio"
          aria-checked={look.tier === id}
          className={look.tier === id ? 'on' : ''}
          onClick={() => { tap(); setLook({ tier: id }) }}
        >
          {label}
        </button>
      ))}
    </div>

    {look.glass && look.tier !== 'off' && <GlassLabCard />}

    <div className="ng-sec" style={{ marginTop: 14 }}>Animations</div>
    <div className="ng-seg" role="radiogroup" aria-label="Animations">
      {[['full', 'Full'], ['reduced', 'Reduced'], ['off', 'Off']].map(([id, label]) => (
        <button key={id} role="radio" aria-checked={look.animMode === id} className={look.animMode === id ? 'on' : ''}
          onClick={() => { hapticTap(); setLook({ animMode: id }) }}>
          {label}
        </button>
      ))}
    </div>
    <div key={look.animMode} className={'og-anim-preview mode-' + look.animMode} aria-hidden="true">
      <i /><i /><i />
    </div>

    <div className="ng-sec" style={{ marginTop: 14 }}>Haptics</div>
    <div className="ng-seg" role="radiogroup" aria-label="Haptics strength">
      {[['off', 'Off'], ['light', 'Light'], ['medium', 'Medium'], ['strong', 'Strong']].map(([id, label]) => (
        <button key={id} role="radio" aria-checked={look.hapticStrength === id} className={look.hapticStrength === id ? 'on' : ''}
          onClick={() => { setLook({ hapticStrength: id }); if (id !== 'off') hapticGoalTick() }}>
          {label}
        </button>
      ))}
    </div>

    {err && <p className="ng-err" style={{ margin: '6px 0 0' }}>{err}</p>}
    {note && <p className="small" style={{ color: 'var(--teal, var(--green))', margin: '6px 0 0' }}>{note}</p>}
  </div>
}
