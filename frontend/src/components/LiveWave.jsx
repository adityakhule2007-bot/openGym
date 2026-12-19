import { useEffect, useRef, useState } from 'react'
import { useLook } from '../lib/look.js'
import { loadWallpaper, subscribeWallpaper } from '../lib/wallpaper.js'
import { detectGlassTier } from '../lib/liquid-glass.js'

// Live background host rendered behind every screen (z-index: -1).
// Supports:
//  - 'wave': crisp multi-layer drifting silk ribbons tuned for SDF glass refraction
//  - 'droplets': WebGL SDF metaball/smin liquid droplets with Fresnel caustics (pauses when backgrounded!)
//  - 'custom': user-uploaded video, GIF, or compressed image (pauses video when backgrounded!)
//  - 'none': clean solid background

const wavePath = (amp, mid, closed) => {
  const line = `M0 ${mid} Q300 ${mid - amp} 600 ${mid} T1200 ${mid} T1800 ${mid} T2400 ${mid}`
  return closed ? `${line} V400 H0 Z` : line
}

const LAYERS = [
  { id: 'r1', kind: 'ribbon', top: '6%', height: '170px', amp: 58, s: 46, o: 0.42, bob: 15 },
  { id: 'r2', kind: 'ribbon', top: '23%', height: '215px', amp: 82, s: 62, rev: true, o: 0.34, bob: 19 },
  { id: 'r3', kind: 'ribbon', top: '42%', height: '185px', amp: 52, s: 52, o: 0.38, bob: 13 },
  { id: 'r4', kind: 'ribbon', top: '60%', height: '235px', amp: 86, s: 70, rev: true, o: 0.28, bob: 21 },
  { id: 'f1', kind: 'fill', bottom: '-2%', height: '42vh', amp: 66, s: 34, o: 0.62, bob: 11 },
  { id: 'f2', kind: 'fill', bottom: '-4%', height: '31vh', amp: 46, s: 25, rev: true, o: 0.78, bob: 9, c2: true },
]

function parseRgbCss(name, fallback) {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    const parts = raw.split(',').map(s => Number(s.trim()) / 255)
    if (parts.length === 3 && parts.every(Number.isFinite)) return parts
  } catch { /* ignore */ }
  return fallback
}

// WebGL SDF droplet shader inspired by liquid-glass-studio (smin blending + specular rim lighting, NO blur).
function DropletsCanvas({ tint }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const gl = canvas.getContext('webgl', { antialias: false, alpha: true, powerPreference: 'low-power' })
    if (!gl) return

    const vsSrc = `
      attribute vec2 aPos;
      void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
    `
    const fsSrc = `
      precision mediump float;
      uniform vec2 uRes;
      uniform float uTime;
      uniform vec3 uC1;
      uniform vec3 uC2;
      uniform vec3 uC3;
      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }
      float map(vec2 p, float t) {
        vec2 c1 = vec2(sin(t * 0.27) * 0.34, cos(t * 0.22) * 0.30);
        vec2 c2 = vec2(cos(t * 0.19 + 1.2) * 0.38, sin(t * 0.31) * 0.28);
        vec2 c3 = vec2(sin(t * 0.15 + 2.4) * 0.26, cos(t * 0.25 + 1.8) * 0.38);
        float d1 = length(p - c1) - 0.26;
        float d2 = length(p - c2) - 0.22;
        float d3 = length(p - c3) - 0.19;
        return smin(smin(d1, d2, 0.32), d3, 0.28);
      }
      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
        float t = uTime;
        float d = map(uv, t);
        float eps = 0.008;
        vec2 n = normalize(vec2(map(uv + vec2(eps, 0.0), t) - d, map(uv + vec2(0.0, eps), t) - d));
        float fill = smoothstep(0.03, -0.02, d);
        float rim = smoothstep(0.04, 0.0, abs(d)) * 0.85;
        vec3 base = mix(uC1, uC2, clamp(uv.y + 0.5, 0.0, 1.0));
        base = mix(base, uC3, clamp(uv.x * 0.7 + 0.4, 0.0, 1.0));
        float spec = pow(max(dot(n, normalize(vec2(-0.5, 0.7))), 0.0), 6.0);
        vec3 col = base * (0.28 * fill + 0.65 * rim) + vec3(1.0) * (spec * rim * 0.55);
        float alpha = clamp(fill * 0.34 + rim * 0.52, 0.0, 0.85);
        gl_FragColor = vec4(col, alpha);
      }
    `
    const compile = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null
      return s
    }
    const vs = compile(gl.VERTEX_SHADER, vsSrc)
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc)
    if (!vs || !fs) return
    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    const uRes = gl.getUniformLocation(prog, 'uRes')
    const uTime = gl.getUniformLocation(prog, 'uTime')
    const uC1 = gl.getUniformLocation(prog, 'uC1')
    const uC2 = gl.getUniformLocation(prog, 'uC2')
    const uC3 = gl.getUniformLocation(prog, 'uC3')

    let raf = 0
    let paused = document.visibilityState === 'hidden'
    const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.ngMotion === '0'
    const resize = () => {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1)
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr * 0.65))
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr * 0.65))
      gl.viewport(0, 0, canvas.width, canvas.height)
    }
    resize()
    window.addEventListener('resize', resize)

    const start = performance.now()
    const render = now => {
      const c1 = parseRgbCss('--g1', [0.04, 0.52, 1.0])
      const c2 = parseRgbCss('--g2', [0.75, 0.35, 0.95])
      const c3 = parseRgbCss('--g3', [1.0, 0.22, 0.37])
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, reduceMotion() ? 2.5 : (now - start) / 1000)
      gl.uniform3f(uC1, c1[0], c1[1], c1[2])
      gl.uniform3f(uC2, c2[0], c2[1], c2[2])
      gl.uniform3f(uC3, c3[0], c3[1], c3[2])
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      if (!paused && !reduceMotion()) raf = requestAnimationFrame(render)
    }
    raf = requestAnimationFrame(render)

    const onVis = () => {
      paused = document.visibilityState === 'hidden'
      if (paused) cancelAnimationFrame(raf)
      else raf = requestAnimationFrame(render)
    }
    document.addEventListener('visibilitychange', onVis)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVis)
      gl.deleteProgram(prog)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      gl.deleteBuffer(buf)
    }
  }, [tint])

  return <canvas ref={canvasRef} className="lw-webgl" aria-hidden="true" />
}

export default function LiveWave() {
  const look = useLook()
  const videoRef = useRef(null)
  const [wp, setWp] = useState(null)

  useEffect(() => {
    loadWallpaper().then(setWp).catch(() => {})
    return subscribeWallpaper(setWp)
  }, [])

  // Pause custom video playback whenever the app is backgrounded to keep battery & CPU light.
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
  if (!look.glass || look.wallpaper === 'none') return null

  if (look.wallpaper === 'custom' && wp?.url) {
    return <div className="og-wallpaper" aria-hidden="true">
      {wp.kind === 'video'
        ? <video ref={videoRef} src={wp.url} autoPlay loop muted playsInline className="og-wp-media" />
        : <img src={wp.url} alt="" className="og-wp-media" />}
      <div className="og-wp-scrim" />
    </div>
  }

  if (look.wallpaper === 'droplets' && tier === 'full') {
    return <div className="live-wave" aria-hidden="true"><DropletsCanvas tint={look.tint} /></div>
  }

  return <div className="live-wave" aria-hidden="true">
    {LAYERS.map(l => <div key={l.id} className={'lw ' + (l.c2 ? 'c2' : 'c1')}
      style={{ top: l.top, bottom: l.bottom, height: l.height, opacity: l.o, '--bob': l.bob + 'px', '--bob-s': Math.round(l.s / 3) + 's' }}>
      <div className="lw-track" style={{ '--dur': l.s + 's', animationDirection: l.rev ? 'reverse' : 'normal' }}>
        <svg viewBox="0 0 2400 400" preserveAspectRatio="none" focusable="false">
          {l.kind === 'fill' && <defs>
            <linearGradient id={'lw-g-' + l.id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.54" />
              <stop offset="0.7" stopColor="currentColor" stopOpacity="0.08" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>}
          {l.kind === 'fill'
            ? <path d={wavePath(l.amp, 140, true)} fill={`url(#lw-g-${l.id})`} />
            : <path d={wavePath(l.amp, 200, false)} fill="none" stroke="currentColor" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
    </div>)}
  </div>
}
