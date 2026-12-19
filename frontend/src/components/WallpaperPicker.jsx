import { useEffect, useRef, useState } from 'react'
import { useLook, setLook } from '../lib/look.js'
import { loadWallpaper, saveWallpaper, clearWallpaper, subscribeWallpaper } from '../lib/wallpaper.js'
import { fmtBytes } from '../lib/storage-usage.js'
import { tap, ok, warn } from '../lib/nutrition/haptics.js'

const WP_MODES = [
  ['wave', 'Silk wave'],
  ['droplets', 'SDF droplets'],
  ['custom', 'Custom'],
  ['none', 'Off'],
]

const TIERS = [
  ['auto', 'Auto'],
  ['full', 'Full'],
  ['lite', 'Lite'],
  ['off', 'Off'],
]

// Settings picker for live backgrounds, custom wallpapers (picture/GIF/video with preview & reset),
// Liquid Glass performance tier, and optional chromatic aberration.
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
    setNote('Reset to default silk wave background.')
  }

  return <div className="og-wp-picker">
    <div className="ng-sec first">Live background & wallpaper</div>
    <div className="ng-seg" role="radiogroup" aria-label="Background mode">
      {WP_MODES.map(([id, label]) => (
        <button
          key={id}
          role="radio"
          aria-checked={look.wallpaper === id}
          className={look.wallpaper === id ? 'on' : ''}
          onClick={() => { tap(); setLook({ wallpaper: id, wave: id !== 'none' }) }}
        >
          {label}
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
        <p className="ng-muted">Images are downscaled and compressed automatically. Videos pause when the app is backgrounded.</p>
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

    <label className="ng-toggle">
      <input
        type="checkbox"
        checked={look.chromatic}
        disabled={look.tier === 'off' || !look.glass}
        onChange={e => { setLook({ chromatic: e.target.checked }); tap() }}
      />
      Chromatic aberration on glass edges
    </label>

    {err && <p className="ng-err" style={{ margin: '6px 0 0' }}>{err}</p>}
    {note && <p className="small" style={{ color: 'var(--teal, var(--green))', margin: '6px 0 0' }}>{note}</p>}
  </div>
}
