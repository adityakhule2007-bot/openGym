import { useEffect, useRef, useState } from 'react'
import { useLook } from '../lib/look.js'
import { loadWallpaper, subscribeWallpaper } from '../lib/wallpaper.js'
import { detectGlassTier } from '../lib/liquid-glass.js'

// Fallback live background layer used ONLY when the shared WebGL LiquidGlassCanvas is inactive
// (Lite tier, Off tier, or non-WebGL browsers). In Full tier, LiquidGlassCanvas draws BOTH
// the background/wallpaper and the glass refraction inside one unified WebGL scene!

const wavePath = (amp, mid, closed) => {
  const line = `M0 ${mid} Q300 ${mid - amp} 600 ${mid} T1200 ${mid} T1800 ${mid} T2400 ${mid}`
  return closed ? `${line} V400 H0 Z` : line
}

const LAYERS = [
  { id: 'r1', kind: 'fill', top: '4%', height: '38vh', amp: 70, s: 58, o: 0.28, bob: 14 },
  { id: 'r2', kind: 'fill', top: '28%', height: '42vh', amp: 84, s: 74, rev: true, o: 0.22, bob: 18, c2: true },
  { id: 'f1', kind: 'fill', bottom: '-2%', height: '44vh', amp: 66, s: 46, o: 0.34, bob: 12 },
]

export default function LiveWave() {
  const look = useLook()
  const videoRef = useRef(null)
  const [wp, setWp] = useState(null)

  useEffect(() => {
    loadWallpaper().then(setWp).catch(() => {})
    return subscribeWallpaper(setWp)
  }, [])

  useEffect(() => {
    const onVis = () => {
      const v = videoRef.current
      if (!v) return
      if (document.visibilityState === 'hidden') {
        try { v.pause() } catch { /* ignore */ }
      } else {
        try { v.play() } catch { /* ignore */ }
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const tier = detectGlassTier(look.tier)
  // Full tier renders the background directly in LiquidGlassCanvas (same scene as glass refraction).
  if (look.glass && tier === 'full') return null
  if (!look.glass || look.wallpaper === 'none') return null

  if (look.wallpaper === 'custom' && wp?.url) {
    return <div className="og-wallpaper" aria-hidden="true">
      {wp.kind === 'video'
        ? <video ref={videoRef} src={wp.url} autoPlay loop muted playsInline className="og-wp-media" />
        : <img src={wp.url} alt="" className="og-wp-media" />}
      <div className="og-wp-scrim" />
    </div>
  }

  // Soft wide layered ribbons / AMOLED fallback for Lite tier
  return <div className={'live-wave bg-' + look.wallpaper} aria-hidden="true">
    {LAYERS.map(l => <div key={l.id} className={'lw ' + (l.c2 ? 'c2' : 'c1')}
      style={{ top: l.top, bottom: l.bottom, height: l.height, opacity: l.o, '--bob': l.bob + 'px', '--bob-s': Math.round(l.s / 2) + 's' }}>
      <div className="lw-track" style={{ '--dur': l.s + 's', animationDirection: l.rev ? 'reverse' : 'normal' }}>
        <svg viewBox="0 0 2400 400" preserveAspectRatio="none" focusable="false">
          <defs>
            <linearGradient id={'lw-g-' + l.id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.45" />
              <stop offset="0.55" stopColor="currentColor" stopOpacity="0.16" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={wavePath(l.amp, 150, true)} fill={`url(#lw-g-${l.id})`} />
        </svg>
      </div>
    </div>)}
  </div>
}
