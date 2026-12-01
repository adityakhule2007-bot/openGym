// The live background: one <canvas> with two drifting sine layers behind every screen. Shown only while
// html[data-wave="1"] (lib/look.js); tuned by lib/ui.js CSS variables. pointer-events:none, styled in glass.css.
import { useEffect, useRef } from 'react'

const rgb = (s, d) => (String(s).trim() || d)

export default function LiveWave() {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas.getContext?.('2d')
    if (!ctx) return undefined
    const root = document.documentElement
    const reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)')
    let w = 0, h = 0, dpr = 1, raf = 0, last = 0, t = 0, bgApp = false, lowPower = false
    let cfg = { speed: 0.8, amp: 16, count: 2, c1: '10,132,255', c2: '255,55,95', still: false, off: false }

    const readCfg = () => {
      const cs = getComputedStyle(root)
      const v = n => cs.getPropertyValue(n)
      const num = (n, d) => { const x = parseFloat(v(n)); return Number.isFinite(x) ? x : d }
      const motion = root.dataset.motion || 'full'
      cfg = {
        speed: num('--wave-speed', 0.8), amp: num('--wave-amp', 16), count: Math.round(num('--wave-count', 2)),
        c1: rgb(v('--wave-c1'), rgb(v('--g1'), '10,132,255')), c2: rgb(v('--wave-c2'), rgb(v('--g3'), '255,55,95')),
        off: motion === 'off' || root.dataset.wave !== '1',
        still: motion === 'reduced' || reduceMq.matches || root.dataset.ngMotion === '0' || lowPower || (navigator.hardwareConcurrency || 8) <= 4,
      }
    }

    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      w = window.innerWidth; h = window.innerHeight
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      if (cfg.off) return
      const layers = [
        { base: 0.8, amp: cfg.amp, k: 1.5, speed: 1, rgb: cfg.c1, a: 0.28 },
        { base: 0.86, amp: cfg.amp * 0.7, k: 2.4, speed: -1.3, rgb: cfg.c2, a: 0.34 },
      ].slice(0, cfg.count)
      for (const L of layers) {
        const y0 = h * L.base
        const g = ctx.createLinearGradient(0, y0 - L.amp, 0, h)
        g.addColorStop(0, `rgba(${L.rgb},${L.a})`); g.addColorStop(1, `rgba(${L.rgb},0)`)
        ctx.beginPath(); ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y0 + L.amp * Math.sin((x / w) * Math.PI * 2 * L.k + t * L.speed))
        ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = g; ctx.fill()
      }
    }

    const frame = now => {
      raf = 0
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0
      last = now; t += dt * cfg.speed
      draw()
      schedule()
    }
    const canRun = () => !cfg.off && !cfg.still && !document.hidden && !bgApp
    const schedule = () => { if (!raf && canRun()) raf = requestAnimationFrame(frame) }
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0 }
    const refresh = () => { readCfg(); draw(); canRun() ? schedule() : stop() }

    const onVis = () => { last = 0; document.hidden ? stop() : refresh() }
    const mo = new MutationObserver(refresh)
    mo.observe(root, { attributes: true, attributeFilter: ['style', 'data-wave', 'data-motion', 'data-glass-tint', 'data-theme', 'data-ng-motion'] })
    window.addEventListener('resize', () => { size(); refresh() })
    document.addEventListener('visibilitychange', onVis)
    reduceMq.addEventListener?.('change', refresh)

    let appHandle
    import('@capacitor/app').then(({ App }) => App.addListener('appStateChange', s => { bgApp = !s.isActive; bgApp ? stop() : refresh() }))
      .then(hd => { appHandle = hd }).catch(() => {})
    let battery
    const onBattery = () => { lowPower = battery.level < 0.2 && !battery.charging; refresh() }
    navigator.getBattery?.().then(b => { battery = b; b.addEventListener('levelchange', onBattery); b.addEventListener('chargingchange', onBattery); onBattery() }).catch(() => {})

    size(); refresh()
    return () => {
      stop(); mo.disconnect(); document.removeEventListener('visibilitychange', onVis)
      appHandle?.remove?.()
      if (battery) { battery.removeEventListener('levelchange', onBattery); battery.removeEventListener('chargingchange', onBattery) }
    }
  }, [])

  return <div className="live-wave" aria-hidden="true"><canvas ref={ref} /></div>
}
