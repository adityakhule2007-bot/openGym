// Shared full-screen WebGL SDF Liquid Glass engine (P0.1 + P0.4 + P3.15).
// One single WebGL context renders:
//   1. The live background / AMOLED ambient / custom wallpaper texture
//   2. Per-pixel rounded-rectangle SDF glass panes for every visible card/bar/preview rect
//      with a C1-continuous convex bevel (slope & value hit 0 cleanly where bevel meets flat center),
//      Fresnel edge glow, directional specular highlight reacting to scroll/tilt, faint tint,
//      soft outer shadow, and optional subtle outermost-rim chromatic aberration (OFF by default).
// Zero CSS blur, zero stretched SVG displacement maps, zero NaN normals.

export const MAX_GLASS_RECTS = 16

const _registry = new Set()
export function registerGlassElement(el) {
  if (!el) return () => {}
  _registry.add(el)
  return () => { _registry.delete(el) }
}
export function getRegisteredGlassElements() {
  return _registry
}

// Wallpaper mode int IDs passed to GLSL
export const BG_MODE_ID = {
  none: 0,
  wave: 1,
  droplets: 2,
  aurora: 3,
  ember: 4,
  emerald: 5,
  metal: 6,
  custom: 7,
}

export const VERT_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

// High-precision fragment shader with smooth anti-aliased SDFs, zero NaN normals,
// premultiplied alpha safety, and clean C1 bevel falloff.
export const FRAG_SRC = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;        // canvas pixel dimensions
uniform float uDpr;       // device pixel ratio
uniform float uTime;
uniform float uScroll;    // scroll progress offset
uniform vec2 uTilt;       // subtle tilt/pointer shift (-1..1)
uniform int uBgMode;      // 0..7
uniform int uLightTheme;  // 0 dark, 1 light
uniform int uAmoled;      // 0 off, 1 pure black
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform int uHasWp;       // 1 if custom wallpaper texture bound
uniform sampler2D uWpTex;
uniform vec2 uWpSize;     // source image/video aspect

// Glass tuning parameters
uniform float uThickness;
uniform float uBevel;       // bevel width in CSS px
uniform float uRefraction;
uniform float uHighlight;
uniform float uCa;          // 0 = off, >0 = subtle rim-only chromatic aberration
uniform int uRectCount;
uniform vec4 uRects[${MAX_GLASS_RECTS}];  // x, y (CSS px from top-left), w, h
uniform float uRadii[${MAX_GLASS_RECTS}]; // corner radius in CSS px

// Safe polynomial smooth minimum for merging droplets
float smin(float a, float b, float k) {
  float kk = max(k, 0.001);
  float h = clamp(0.5 + 0.5 * (b - a) / kk, 0.0, 1.0);
  return mix(b, a, h) - kk * h * (1.0 - h);
}

// Per-pixel rounded rectangle SDF in CSS pixels (centered at origin)
float sdRoundBox(vec2 p, vec2 b, float r) {
  float rr = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + vec2(rr);
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - rr;
}

// Smooth convex bevel height: 0 on flat center, rises smoothly toward edge with ZERO jump in slope at t=0.
float bevelHeight(float dist, float bevelPx) {
  float b = max(bevelPx, 2.0);
  // t = 0 at bevel inner boundary (dist = -b), t = 1 at outer edge (dist = 0)
  float t = clamp(1.0 + dist / b, 0.0, 1.0);
  // C1 smoothstep squared: derivative is 0 at BOTH t=0 (flat center) and gently slopes into rim.
  float s = t * t * (3.0 - 2.0 * t);
  return 1.0 - s * s;
}

// Cover-fit texture sampling for custom wallpaper
vec3 sampleWallpaper(vec2 cssUv) {
  float viewAspect = uRes.x / max(uRes.y, 1.0);
  float texAspect = uWpSize.x / max(uWpSize.y, 1.0);
  vec2 uv = cssUv;
  if (viewAspect > texAspect) {
    float scale = texAspect / max(viewAspect, 0.001);
    uv.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = viewAspect / max(texAspect, 0.001);
    uv.x = (uv.x - 0.5) * scale + 0.5;
  }
  uv = clamp(uv, vec2(0.001), vec2(0.999));
  return texture2D(uWpTex, uv).rgb;
}

// Soft layered silk ribbons (replaces thin lines, P3.15)
vec3 bgWave(vec2 uv, float t, vec3 baseCol) {
  vec3 col = baseCol;
  float y = uv.y;
  float scrollOff = uScroll * 0.00035;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float speed = 0.07 + fi * 0.02;
    float center = 0.18 + fi * 0.21 + 0.06 * sin(uv.x * (2.6 + fi * 0.5) + t * speed + fi * 1.9 + scrollOff * 6.0);
    float width = 0.11 + 0.025 * sin(uv.x * 1.4 - t * 0.04 + fi);
    float d = abs(y - center);
    float band = smoothstep(width, 0.0, d);
    band = band * band * (0.28 - fi * 0.035);
    vec3 rc = i == 0 ? uC1 : (i == 1 ? uC2 : (i == 2 ? uC3 : mix(uC1, uC2, 0.5)));
    col += rc * band;
  }
  return col;
}

// Soft, slow, merging SDF droplets with smooth anti-aliased edges and low brightness on pure black (P0.4)
float dropletField(vec2 p, float t) {
  vec2 c1 = vec2(sin(t * 0.16) * 0.30, cos(t * 0.13) * 0.28 + 0.06);
  vec2 c2 = vec2(cos(t * 0.11 + 1.4) * 0.34, sin(t * 0.18 + 0.7) * 0.26 - 0.08);
  vec2 c3 = vec2(sin(t * 0.10 + 2.8) * 0.24, cos(t * 0.14 + 2.1) * 0.34);
  vec2 c4 = vec2(cos(t * 0.09 + 4.1) * 0.28, sin(t * 0.12 + 3.6) * 0.22 - 0.24);
  float d1 = length(p - c1) - 0.22;
  float d2 = length(p - c2) - 0.19;
  float d3 = length(p - c3) - 0.16;
  float d4 = length(p - c4) - 0.14;
  return smin(smin(d1, d2, 0.26), smin(d3, d4, 0.24), 0.22);
}

vec3 bgDroplets(vec2 uv, float t, vec3 baseCol) {
  vec2 p = (uv - 0.5) * vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  float d = dropletField(p, t);
  float eps = 0.005;
  float dx = dropletField(p + vec2(eps, 0.0), t) - d;
  float dy = dropletField(p + vec2(0.0, eps), t) - d;
  vec2 grad = vec2(dx, dy);
  float gl = length(grad);
  // Safe normal guard prevents NaN white blowout at saddle points/centers!
  vec2 n = gl > 0.0001 ? grad / gl : vec2(0.0, 1.0);

  float aa = 0.012;
  float body = smoothstep(aa, -aa, d);
  float edge = smoothstep(0.045, 0.0, abs(d)) * 0.42;
  float spec = pow(max(dot(n, normalize(vec2(-0.45, 0.72))), 0.0), 8.0);

  vec3 tint = mix(uC1, uC2, clamp(uv.y, 0.0, 1.0));
  tint = mix(tint, uC3, clamp(uv.x * 0.5 + 0.25, 0.0, 1.0));
  // Low, subtle brightness over true black base so text & glass remain crystal clear.
  vec3 lit = tint * (body * 0.14 + edge * 0.22) + vec3(0.85, 0.92, 1.0) * (spec * edge * 0.22);
  return clamp(baseCol + lit, vec3(0.0), vec3(0.42));
}

// Deep Aurora (pure black AMOLED option)
vec3 bgAurora(vec2 uv, float t) {
  vec3 col = vec3(0.0);
  float w1 = sin(uv.x * 3.1 + t * 0.12) * 0.12 + 0.24;
  float w2 = cos(uv.x * 2.4 - t * 0.09 + 1.2) * 0.14 + 0.58;
  float b1 = exp(-pow((uv.y - w1) / 0.18, 2.0));
  float b2 = exp(-pow((uv.y - w2) / 0.22, 2.0));
  col += vec3(0.06, 0.58, 0.72) * b1 * 0.28;
  col += vec3(0.42, 0.16, 0.78) * b2 * 0.26;
  return clamp(col, vec3(0.0), vec3(0.55));
}

// Ember (pure black AMOLED option)
vec3 bgEmber(vec2 uv, float t) {
  vec3 col = vec3(0.0);
  float g1 = exp(-length((uv - vec2(0.28 + sin(t * 0.09) * 0.08, 0.85 - cos(t * 0.07) * 0.05)) * vec2(1.1, 1.4)) * 2.6);
  float g2 = exp(-length((uv - vec2(0.76 + cos(t * 0.08) * 0.07, 0.26 + sin(t * 0.11) * 0.06)) * vec2(1.3, 1.1)) * 2.9);
  col += vec3(0.95, 0.34, 0.08) * g1 * 0.30;
  col += vec3(0.78, 0.12, 0.18) * g2 * 0.24;
  return clamp(col, vec3(0.0), vec3(0.5));
}

// Emerald Nebula (pure black AMOLED option)
vec3 bgEmerald(vec2 uv, float t) {
  vec3 col = vec3(0.0);
  float g1 = exp(-length((uv - vec2(0.22 + sin(t * 0.08) * 0.09, 0.34 + cos(t * 0.10) * 0.07)) * vec2(1.2, 1.1)) * 2.7);
  float g2 = exp(-length((uv - vec2(0.74 - sin(t * 0.07) * 0.08, 0.72 + cos(t * 0.09) * 0.06)) * vec2(1.1, 1.3)) * 2.8);
  col += vec3(0.06, 0.72, 0.45) * g1 * 0.28;
  col += vec3(0.04, 0.56, 0.68) * g2 * 0.22;
  return clamp(col, vec3(0.0), vec3(0.5));
}

// Midnight Liquid Metal (pure black AMOLED option)
vec3 bgMetal(vec2 uv, float t) {
  vec2 p = (uv - 0.5) * vec2(uRes.x / max(uRes.y, 1.0), 1.0);
  float ripple = sin(p.x * 4.5 + t * 0.22) * cos(p.y * 3.8 - t * 0.17);
  float sheen = smoothstep(-0.3, 0.9, ripple) * 0.16;
  float diag = exp(-pow((uv.x * 0.75 + uv.y * 0.65 - (0.65 + 0.15 * sin(t * 0.11))) / 0.18, 2.0)) * 0.18;
  vec3 base = vec3(0.26, 0.32, 0.44) * sheen + vec3(0.68, 0.76, 0.92) * diag;
  return clamp(base, vec3(0.0), vec3(0.45));
}

vec3 sampleBackground(vec2 cssPx) {
  vec2 uv = clamp(cssPx / max(uRes / uDpr, vec2(1.0)), vec2(0.0), vec2(1.0));
  float t = uTime;
  vec3 baseCol = uLightTheme == 1 ? vec3(0.95, 0.96, 0.98) : (uAmoled == 1 ? vec3(0.0) : vec3(0.03, 0.035, 0.05));

  if (uBgMode == 0) return baseCol;
  if (uBgMode == 7 && uHasWp == 1) {
    vec3 img = sampleWallpaper(vec2(uv.x, 1.0 - uv.y));
    // Dim gently so glass cards remain readable over bright photos/videos.
    return uLightTheme == 1 ? mix(img, vec3(1.0), 0.24) : img * 0.68;
  }
  if (uBgMode == 2) return bgDroplets(uv, t, baseCol);
  if (uBgMode == 3) return bgAurora(uv, t);
  if (uBgMode == 4) return bgEmber(uv, t);
  if (uBgMode == 5) return bgEmerald(uv, t);
  if (uBgMode == 6) return bgMetal(uv, t);
  return bgWave(uv, t, baseCol);
}

void main() {
  // CSS pixels from top-left (matches getBoundingClientRect() exactly)
  vec2 cssSize = uRes / uDpr;
  vec2 p = vec2(gl_FragCoord.x / uDpr, cssSize.y - gl_FragCoord.y / uDpr);

  vec3 col = sampleBackground(p);

  // Subtle ambient shadow pass + per-pixel SDF Liquid Glass refraction pass
  vec2 lightDir = normalize(vec2(-0.55 + uTilt.x * 0.35, -0.78 + uTilt.y * 0.25 + clamp(uScroll * 0.0005, -0.2, 0.2)));

  for (int i = 0; i < ${MAX_GLASS_RECTS}; i++) {
    if (i >= uRectCount) break;
    vec4 rc = uRects[i];
    vec2 halfSize = rc.zw * 0.5;
    vec2 center = rc.xy + halfSize;
    vec2 lp = p - center;
    float d = sdRoundBox(lp, halfSize, uRadii[i]);

    // Soft outer drop shadow (outside the glass pane)
    if (d > 0.0 && d < 28.0) {
      float shadow = exp(-d * 0.14) * (uLightTheme == 1 ? 0.10 : 0.32);
      col *= (1.0 - shadow);
    }

    // Inside the glass pane: C1 convex bevel refraction + Fresnel + directional specular highlight
    if (d <= 0.0) {
      float bev = max(uBevel, 4.0);
      // Approximate SDF outward normal analytically (finite differences in CSS px)
      float e = 1.0;
      float gx = sdRoundBox(lp + vec2(e, 0.0), halfSize, uRadii[i]) - d;
      float gy = sdRoundBox(lp + vec2(0.0, e), halfSize, uRadii[i]) - d;
      float gl = length(vec2(gx, gy));
      vec2 n2 = gl > 0.0001 ? vec2(gx, gy) / gl : vec2(0.0, -1.0);

      // t = 0 where bevel meets flat center, 1 at outer rim edge
      float t = clamp(1.0 + d / bev, 0.0, 1.0);
      // Smooth derivative mask: value AND slope smoothly vanish at t = 0!
      float slope = t * t * (3.0 - 2.0 * t);
      float rimBand = smoothstep(0.0, 1.0, t);

      // Surface bending displacement in CSS pixels (fades cleanly to 0 in flat center)
      float strength = uRefraction * uThickness * 22.0 * slope;
      vec2 refractOffset = -n2 * strength;

      vec3 refr;
      if (uCa > 0.001) {
        // Subtle chromatic aberration limited strictly to the outermost rim.
        float caAmt = uCa * smoothstep(0.55, 1.0, t) * 3.5;
        vec2 offR = refractOffset - n2 * caAmt;
        vec2 offB = refractOffset + n2 * caAmt;
        refr = vec3(
          sampleBackground(p + offR).r,
          sampleBackground(p + refractOffset).g,
          sampleBackground(p + offB).b
        );
      } else {
        refr = sampleBackground(p + refractOffset);
      }

      // Faint glass body tint (high contrast behind text)
      vec3 bodyTint = uLightTheme == 1 ? vec3(1.0) : vec3(0.08, 0.09, 0.12);
      float tintAlpha = uLightTheme == 1 ? 0.56 : 0.42;
      vec3 glassCol = mix(refr, bodyTint, tintAlpha);

      // Soft Fresnel edge glow (outer rim catches light)
      float fresnel = pow(rimBand, 3.0) * (uLightTheme == 1 ? 0.38 : 0.24) * uThickness;
      glassCol += vec3(1.0) * fresnel;

      // One directional specular highlight reacting gently to scroll & tilt
      float specAlign = max(dot(n2, lightDir), 0.0);
      float spec = pow(specAlign, 5.0) * smoothstep(0.35, 1.0, t) * uHighlight * 0.42;
      glassCol += vec3(1.0) * spec;

      // Smooth anti-aliased inner edge blend (1.5 px AA, zero hard inset line!)
      float aa = clamp(-d / 1.25, 0.0, 1.0);
      col = mix(col, glassCol, aa);
    }
  }

  gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
}
`
