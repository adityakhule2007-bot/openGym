import { useEffect, useRef } from 'react'
import { useLook, setLook } from '../lib/look.js'
import { detectGlassTier } from '../lib/liquid-glass.js'
import { loadWallpaper, subscribeWallpaper } from '../lib/wallpaper.js'
import { BG_MODE_ID, FRAG_SRC, VERT_SRC, getRegisteredGlassElements } from '../lib/webgl-glass.js'
import { FRAG_BLUR, FRAG_GLASS, VERT_FULL, VERT_QUAD } from '../lib/airglass-shaders.js'
import { derivedUniforms, normalizeGlass } from '../lib/airglass.js'

function parseRgbCss(name, fallback) {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    const parts = raw.split(',').map(s => Number(s.trim()) / 255)
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts
  } catch { /* ignore */ }
  return fallback
}

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn(gl.getShaderInfoLog(s))
    return null
  }
  return s
}

function link(gl, vsSrc, fsSrc) {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc)
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc)
  if (!vs || !fs) return null
  const prog = gl.createProgram()
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null
  return { prog, vs, fs }
}

function makeTex(gl, w, h) {
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  return tex
}

function makeFbo(gl, tex) {
  const fbo = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  return fbo
}

const GLASS_SEL = '.card, #tabbar, .excard, .ex-card, .wcard, .ng-tip, .btn, .chip, .ng-btn, .ng-chip, .og-glass-lab-card'

export default function LiquidGlassCanvas() {
  const canvasRef = useRef(null)
  const look = useLook()
  const lookRef = useRef(look)
  useEffect(() => { lookRef.current = look }, [look])

  const wpRef = useRef(null)
  const wpMediaRef = useRef(null)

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
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, premultipliedAlpha: false, powerPreference: 'low-power' })
    if (!gl) {
      document.documentElement.dataset.glassTier = 'lite'
      return
    }

    const onContextLost = e => {
      e.preventDefault()
      document.documentElement.dataset.glassTier = 'lite'
      setLook({ tier: 'lite' })
    }
    canvas.addEventListener('webglcontextlost', onContextLost)

    const bg = link(gl, VERT_SRC, FRAG_SRC)
    const blur = link(gl, VERT_FULL, FRAG_BLUR)
    const glass = link(gl, VERT_QUAD, FRAG_GLASS)
    if (!bg || !blur || !glass) {
      document.documentElement.dataset.glassTier = 'lite'
      return
    }

    const quad = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    const full = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, full)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    const wpTex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, wpTex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    let wpUploadedSrc = null

    let dpr = Math.min(window.devicePixelRatio || 1, 3)
    let bgTex, blurTex, tmpTex, bgFbo, blurFbo, tmpFbo
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 3)
      const w = Math.max(1, Math.floor(window.innerWidth * dpr))
      const h = Math.max(1, Math.floor(window.innerHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        if (bgTex) gl.deleteTexture(bgTex)
        if (blurTex) gl.deleteTexture(blurTex)
        if (tmpTex) gl.deleteTexture(tmpTex)
        if (bgFbo) gl.deleteFramebuffer(bgFbo)
        if (blurFbo) gl.deleteFramebuffer(blurFbo)
        if (tmpFbo) gl.deleteFramebuffer(tmpFbo)
        bgTex = makeTex(gl, w, h)
        blurTex = makeTex(gl, w, h)
        tmpTex = makeTex(gl, w, h)
        bgFbo = makeFbo(gl, bgTex)
        blurFbo = makeFbo(gl, blurTex)
        tmpFbo = makeFbo(gl, tmpTex)
      }
      gl.viewport(0, 0, canvas.width, canvas.height)
    }
    resize()
    window.addEventListener('resize', resize)

    let tiltX = 0, tiltY = 0
    const onOrient = e => {
      if (typeof e.gamma === 'number') tiltX = Math.max(-1, Math.min(1, e.gamma / 30))
      if (typeof e.beta === 'number') tiltY = Math.max(-1, Math.min(1, (e.beta - 45) / 30))
    }
    window.addEventListener('deviceorientation', onOrient, { passive: true })

    let touch = null
    const onTouch = e => {
      const t = e.touches?.[0] || e
      if (typeof t.clientX === 'number') touch = { x: t.clientX, y: t.clientY }
    }
    const onTouchEnd = () => { touch = null }
    window.addEventListener('pointermove', onTouch, { passive: true })
    window.addEventListener('pointerup', onTouchEnd, { passive: true })

    let raf = 0
    let paused = document.visibilityState === 'hidden'
    const start = performance.now()

    const bindAttrib = (prog, buf, name, size) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      const loc = gl.getAttribLocation(prog, name)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
    }

    const drawBg = (L, now) => {
      gl.useProgram(bg.prog)
      bindAttrib(bg.prog, full, 'aPos', 2)
      const u = name => gl.getUniformLocation(bg.prog, name)
      const rootData = document.documentElement.dataset
      const light = rootData.theme === 'light' ? 1 : 0
      const amoled = rootData.amoled === '1' && !light ? 1 : 0
      const motionOff = rootData.ngMotion === '0' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      const timeSec = motionOff ? 2.0 : (now - start) / 1000
      const bgId = BG_MODE_ID[L.wallpaper] ?? BG_MODE_ID.wave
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
            gl.uniform2f(u('uWpSize'), (isVideo ? media.videoWidth : media.naturalWidth) || 1, (isVideo ? media.videoHeight : media.naturalHeight) || 1)
            gl.uniform1i(u('uWpTex'), 0)
            hasWp = 1
          } catch { hasWp = 0 }
        }
      }
      const c1 = parseRgbCss('--g1', [0.04, 0.52, 1.0])
      const c2 = parseRgbCss('--g2', [0.75, 0.35, 0.95])
      const c3 = parseRgbCss('--g3', [1.0, 0.22, 0.37])
      gl.uniform2f(u('uRes'), canvas.width, canvas.height)
      gl.uniform1f(u('uDpr'), dpr)
      gl.uniform1f(u('uTime'), timeSec)
      gl.uniform1f(u('uScroll'), window.scrollY || 0)
      gl.uniform2f(u('uTilt'), tiltX, tiltY)
      gl.uniform1i(u('uBgMode'), bgId)
      gl.uniform1i(u('uLightTheme'), light)
      gl.uniform1i(u('uAmoled'), amoled)
      gl.uniform3f(u('uC1'), c1[0], c1[1], c1[2])
      gl.uniform3f(u('uC2'), c2[0], c2[1], c2[2])
      gl.uniform3f(u('uC3'), c3[0], c3[1], c3[2])
      gl.uniform1i(u('uHasWp'), hasWp)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    const blurPass = (srcTex, dstFbo, dirX, dirY, radius) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dstFbo)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(blur.prog)
      bindAttrib(blur.prog, full, 'aPos', 2)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, srcTex)
      gl.uniform1i(gl.getUniformLocation(blur.prog, 'uTex'), 0)
      gl.uniform2f(gl.getUniformLocation(blur.prog, 'uRes'), canvas.width, canvas.height)
      gl.uniform2f(gl.getUniformLocation(blur.prog, 'uDir'), dirX, dirY)
      gl.uniform1f(gl.getUniformLocation(blur.prog, 'uRadius'), radius)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    const collectRects = L => {
      const vh = window.innerHeight
      const vw = window.innerWidth
      const candidates = L.glassScope === 'preview'
        ? [...getRegisteredGlassElements()]
        : [...getRegisteredGlassElements(), ...document.querySelectorAll(GLASS_SEL)]
      const seen = new Set()
      const out = []
      for (const el of candidates) {
        if (!el || seen.has(el) || !el.isConnected) continue
        seen.add(el)
        const r = el.getBoundingClientRect()
        if (r.width < 12 || r.height < 12 || r.bottom < -30 || r.top > vh + 30 || r.right < 0 || r.left > vw) continue
        const cs = getComputedStyle(el)
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) continue
        out.push({ el, r, capsule: el.id === 'tabbar' || el.classList.contains('chip') || el.classList.contains('ng-chip') || el.classList.contains('btn') || el.classList.contains('ng-btn') })
        if (out.length >= 48) break
      }
      return out
    }

    const render = now => {
      const L = lookRef.current
      const settings = normalizeGlass(L.airglass)
      resize()

      gl.bindFramebuffer(gl.FRAMEBUFFER, bgFbo)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.disable(gl.BLEND)
      drawBg(L, now)

      const blurPx = settings.blurDp * dpr
      let sampleTex = bgTex
      if (settings.blurDp >= 0.5) {
        blurPass(bgTex, tmpFbo, 1, 0, blurPx)
        blurPass(tmpTex, blurFbo, 0, 1, blurPx)
        sampleTex = blurTex
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(blur.prog)
      bindAttrib(blur.prog, full, 'aPos', 2)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, bgTex)
      gl.uniform1i(gl.getUniformLocation(blur.prog, 'uTex'), 0)
      gl.uniform2f(gl.getUniformLocation(blur.prog, 'uRes'), canvas.width, canvas.height)
      gl.uniform2f(gl.getUniformLocation(blur.prog, 'uDir'), 1, 0)
      gl.uniform1f(gl.getUniformLocation(blur.prog, 'uRadius'), 0)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      const lightTheme = document.documentElement.dataset.theme === 'light' ? 1 : 0
      const scroll = window.scrollY || 0
      gl.useProgram(glass.prog)
      bindAttrib(glass.prog, quad, 'aPos', 2)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, sampleTex)
      const g = name => gl.getUniformLocation(glass.prog, name)
      gl.uniform1i(g('uBackdrop'), 0)
      gl.uniform2f(g('uResolution'), canvas.width, canvas.height)
      gl.uniform1f(g('uLightTheme'), lightTheme)
      gl.uniform1f(g('uPx'), dpr)

      for (const item of collectRects(L)) {
        const { r, capsule } = item
        const w = r.width * dpr
        const h = r.height * dpr
        const u = derivedUniforms(settings, w, h, dpr)
        const radius = capsule ? Math.min(w, h) * 0.5 : u.radius
        let lightX, lightY
        if (touch) {
          const dx = (touch.x - r.left) / r.width - 0.5
          const dy = (touch.y - r.top) / r.height - 0.5
          const len = Math.hypot(dx, dy) || 0.001
          lightX = dx / len
          lightY = dy / len
        } else {
          lightX = tiltX * 0.35
          lightY = -1 + tiltY * 0.25 + Math.max(-0.2, Math.min(0.2, scroll * 0.0005))
        }
        const llen = Math.hypot(lightX, lightY) || 0.001
        gl.uniform4f(g('uRect'), r.left * dpr, r.top * dpr, w, h)
        gl.uniform2f(g('uRes'), canvas.width, canvas.height)
        gl.uniform2f(g('uOrigin'), r.left * dpr, r.top * dpr)
        gl.uniform2f(g('uSize'), w, h)
        gl.uniform1f(g('uRadius'), radius)
        gl.uniform1f(g('uBezel'), Math.min(20, 0.36 * Math.min(r.width, r.height)) * dpr)
        gl.uniform1f(g('uPull'), u.pull)
        gl.uniform1f(g('uDispersion'), settings.dispersion)
        gl.uniform2f(g('uLightDir'), lightX / llen, lightY / llen)
        gl.uniform1f(g('uShine'), settings.specular)
        gl.uniform1f(g('uSheen'), settings.specular * 0.375)
        gl.uniform4f(g('uTint'), u.tint[0], u.tint[1], u.tint[2], u.tint[3])
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      gl.disable(gl.BLEND)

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
      window.removeEventListener('pointermove', onTouch)
      window.removeEventListener('pointerup', onTouchEnd)
      document.removeEventListener('visibilitychange', onVis)
      gl.deleteTexture(wpTex)
    }
  }, [active])

  if (!active) return null
  return <canvas ref={canvasRef} className="lg-webgl-canvas" aria-hidden="true" />
}
