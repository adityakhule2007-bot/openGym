import { useEffect, useRef } from 'react'
import { useLook, setLook } from '../lib/look.js'
import { detectGlassTier } from '../lib/liquid-glass.js'
import { loadWallpaper, subscribeWallpaper } from '../lib/wallpaper.js'
import { BG_MODE_ID, FRAG_SRC, MAX_GLASS_RECTS, VERT_SRC, getRegisteredGlassElements } from '../lib/webgl-glass.js'

function parseRgbCss(name, fallback) {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    const parts = raw.split(',').map(s => Number(s.trim()) / 255)
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts
  } catch { /* ignore */ }
  return fallback
}

// Single shared full-screen WebGL canvas rendering BOTH the live background/wallpaper
// AND per-pixel rounded-rectangle SDF glass panes for visible registered DOM elements.
// Automatically falls back to Lite CSS glass if WebGL is unavailable or context is lost.
export default function LiquidGlassCanvas() {
  const canvasRef = useRef(null)
  const look = useLook()
  const lookRef = useRef(look)
  useEffect(() => { lookRef.current = look }, [look])

  const wpRef = useRef(null)
  const wpMediaRef = useRef(null) // HTMLImageElement or HTMLVideoElement for texture upload

  useEffect(() => {
    const applyWp = wp => {
      wpRef.current = wp
      if (!wp?.url) {
        if (wpMediaRef.current?.tagName === 'VIDEO') {
          try { wpMediaRef.current.pause() } catch { /* ignore */ }
        }
        wpMediaRef.current = null
        return
      }
      if (wp.kind === 'video') {
        const v = document.createElement('video')
        v.src = wp.url
        v.loop = true
        v.muted = true
        v.playsInline = true
        v.crossOrigin = 'anonymous'
        v.play().catch(() => {})
        wpMediaRef.current = v
      } else {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.src = wp.url
        wpMediaRef.current = img
      }
    }
    loadWallpaper().then(applyWp).catch(() => {})
    return subscribeWallpaper(applyWp)
  }, [])

  const resolvedTier = detectGlassTier(look.tier)
  const active = look.glass && resolvedTier === 'full'

  useEffect(() => {
    if (!active) return
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'low-power' })
    if (!gl) {
      // Fall back gracefully to Lite if WebGL fails to initialize.
      document.documentElement.dataset.glassTier = 'lite'
      return
    }

    const onContextLost = e => {
      e.preventDefault()
      document.documentElement.dataset.glassTier = 'lite'
      setLook({ tier: 'lite' })
    }
    canvas.addEventListener('webglcontextlost', onContextLost)

    const compile = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null
      return s
    }
    const vs = compile(gl.VERTEX_SHADER, VERT_SRC)
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC)
    if (!vs || !fs) {
      document.documentElement.dataset.glassTier = 'lite'
      return
    }
    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      document.documentElement.dataset.glassTier = 'lite'
      return
    }
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    const u = name => gl.getUniformLocation(prog, name)
    const locs = {
      res: u('uRes'), dpr: u('uDpr'), time: u('uTime'), scroll: u('uScroll'), tilt: u('uTilt'),
      bgMode: u('uBgMode'), lightTheme: u('uLightTheme'), amoled: u('uAmoled'),
      c1: u('uC1'), c2: u('uC2'), c3: u('uC3'),
      hasWp: u('uHasWp'), wpTex: u('uWpTex'), wpSize: u('uWpSize'),
      thickness: u('uThickness'), bevel: u('uBevel'), refraction: u('uRefraction'),
      highlight: u('uHighlight'), ca: u('uCa'),
      rectCount: u('uRectCount'), rects: u('uRects'), radii: u('uRadii'),
    }

    const wpTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, wpTex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    let wpUploadedSrc = null

    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.floor(window.innerWidth * dpr))
      const h = Math.max(1, Math.floor(window.innerHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
    }
    resize()
    window.addEventListener('resize', resize)

    // Subtle specular response to scroll & device orientation
    let tiltX = 0, tiltY = 0
    const onOrient = e => {
      if (typeof e.gamma === 'number') tiltX = Math.max(-1, Math.min(1, e.gamma / 30))
      if (typeof e.beta === 'number') tiltY = Math.max(-1, Math.min(1, (e.beta - 45) / 30))
    }
    window.addEventListener('deviceorientation', onOrient, { passive: true })

    const rectData = new Float32Array(MAX_GLASS_RECTS * 4)
    const radiiData = new Float32Array(MAX_GLASS_RECTS)
    let raf = 0
    let paused = document.visibilityState === 'hidden'
    const start = performance.now()

    const render = now => {
      const L = lookRef.current
      const rootData = document.documentElement.dataset
      const light = rootData.theme === 'light' ? 1 : 0
      const amoled = rootData.amoled === '1' && !light ? 1 : 0
      const motionOff = rootData.ngMotion === '0' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      const timeSec = motionOff ? 2.0 : (now - start) / 1000
      const bgId = BG_MODE_ID[L.wallpaper] ?? BG_MODE_ID.wave

      // Upload custom wallpaper texture when active
      let hasWp = 0
      const media = wpMediaRef.current
      if (bgId === BG_MODE_ID.custom && media) {
        const isVideo = media.tagName === 'VIDEO'
        const ready = isVideo ? media.readyState >= 2 : (media.complete && media.naturalWidth > 0)
        if (ready) {
          gl.activeTexture(gl.TEXTURE0)
          gl.bindTexture(gl.TEXTURE_2D, wpTex)
          try {
            if (isVideo || wpUploadedSrc !== media.src) {
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, media)
              wpUploadedSrc = media.src
            }
            const mw = isVideo ? media.videoWidth : media.naturalWidth
            const mh = isVideo ? media.videoHeight : media.naturalHeight
            gl.uniform2f(locs.wpSize, mw || 1, mh || 1)
            gl.uniform1i(locs.wpTex, 0)
            hasWp = 1
          } catch { hasWp = 0 }
        }
      }

      // Collect visible glass element rects (preview card only, or all registered + visible cards)
      const vh = window.innerHeight
      const vw = window.innerWidth
      let count = 0
      const candidates = L.glassScope === 'preview'
        ? [...getRegisteredGlassElements()]
        : [...getRegisteredGlassElements(), ...document.querySelectorAll('.card, #tabbar, .excard, .ng-tip')]
      const seen = new Set()
      for (const el of candidates) {
        if (count >= MAX_GLASS_RECTS) break
        if (!el || seen.has(el) || !el.isConnected) continue
        seen.add(el)
        const r = el.getBoundingClientRect()
        if (r.width < 12 || r.height < 12 || r.bottom < -30 || r.top > vh + 30 || r.right < 0 || r.left > vw) continue
        const cs = getComputedStyle(el)
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) continue
        const rad = parseFloat(cs.borderRadius) || 24
        rectData[count * 4 + 0] = r.left
        rectData[count * 4 + 1] = r.top
        rectData[count * 4 + 2] = r.width
        rectData[count * 4 + 3] = r.height
        radiiData[count] = Math.min(rad, r.width * 0.5, r.height * 0.5)
        count++
      }

      const c1 = parseRgbCss('--g1', [0.04, 0.52, 1.0])
      const c2 = parseRgbCss('--g2', [0.75, 0.35, 0.95])
      const c3 = parseRgbCss('--g3', [1.0, 0.22, 0.37])
      const params = L.glassParams || { thickness: 0.65, bevel: 22, refraction: 0.45, highlight: 0.42 }

      gl.uniform2f(locs.res, canvas.width, canvas.height)
      gl.uniform1f(locs.dpr, dpr)
      gl.uniform1f(locs.time, timeSec)
      gl.uniform1f(locs.scroll, window.scrollY || 0)
      gl.uniform2f(locs.tilt, tiltX, tiltY)
      gl.uniform1i(locs.bgMode, bgId)
      gl.uniform1i(locs.lightTheme, light)
      gl.uniform1i(locs.amoled, amoled)
      gl.uniform3f(locs.c1, c1[0], c1[1], c1[2])
      gl.uniform3f(locs.c2, c2[0], c2[1], c2[2])
      gl.uniform3f(locs.c3, c3[0], c3[1], c3[2])
      gl.uniform1i(locs.hasWp, hasWp)
      gl.uniform1f(locs.thickness, params.thickness)
      gl.uniform1f(locs.bevel, params.bevel)
      gl.uniform1f(locs.refraction, params.refraction)
      gl.uniform1f(locs.highlight, params.highlight)
      gl.uniform1f(locs.ca, L.chromatic ? 0.45 : 0.0)
      gl.uniform1i(locs.rectCount, count)
      gl.uniform4fv(locs.rects, rectData)
      gl.uniform1fv(locs.radii, radiiData)

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      if (!paused) raf = requestAnimationFrame(render)
    }
    raf = requestAnimationFrame(render)

    const onVis = () => {
      paused = document.visibilityState === 'hidden'
      const media = wpMediaRef.current
      if (paused) {
        cancelAnimationFrame(raf)
        if (media?.tagName === 'VIDEO') try { media.pause() } catch { /* ignore */ }
      } else {
        if (media?.tagName === 'VIDEO') try { media.play() } catch { /* ignore */ }
        raf = requestAnimationFrame(render)
      }
    }
    document.addEventListener('visibilitychange', onVis)

    return () => {
      cancelAnimationFrame(raf)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      window.removeEventListener('resize', resize)
      window.removeEventListener('deviceorientation', onOrient)
      document.removeEventListener('visibilitychange', onVis)
      gl.deleteTexture(wpTex)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteBuffer(buf)
    }
  }, [active])

  if (!active) return null
  return <canvas ref={canvasRef} className="lg-webgl-canvas" aria-hidden="true" />
}
