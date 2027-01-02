// WebGL 1 port of AirGlass liquid_glass.glsl (AGSL). Y grows downward in element space.

export const VERT_FULL = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

export const VERT_QUAD = `
attribute vec2 aPos;
uniform vec4 uRect; // x, y, w, h in device px, origin top-left
uniform vec2 uRes;
varying vec2 vP;
void main() {
  vec2 px = uRect.xy + aPos * uRect.zw;
  vP = aPos * uRect.zw;
  vec2 clip = vec2(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
}
`

export const FRAG_BLUR = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uDir;
uniform float uRadius;
varying vec2 vUv;
void main() {
  if (uRadius < 0.5) {
    gl_FragColor = texture2D(uTex, vUv);
    return;
  }
  vec2 texel = uDir / uRes;
  float sigma = max(uRadius * 0.5, 0.5);
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  for (int i = -8; i <= 8; i++) {
    float x = float(i);
    float w = exp(-0.5 * (x * x) / (sigma * sigma));
    vec2 uv = clamp(vUv + texel * x * (uRadius / 8.0), vec2(0.001), vec2(0.999));
    acc += texture2D(uTex, uv) * w;
    wsum += w;
  }
  gl_FragColor = acc / wsum;
}
`

export const FRAG_GLASS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uBackdrop;
uniform vec2 uResolution;
uniform vec2 uOrigin;
uniform vec2 uSize;
uniform float uRadius;
uniform float uBezel;
uniform float uPull;
uniform float uDispersion;
uniform vec2 uLightDir;
uniform float uShine;
uniform float uSheen;
uniform float uLightTheme;
uniform float uPx;
uniform vec4 uTint;
varying vec2 vP;

float sdRoundBox(vec2 p, vec2 b, float r) {
  float rr = min(r, min(b.x, b.y));
  vec2 q = abs(p) - b + vec2(rr);
  vec2 mq = max(q, vec2(0.0));
  return length(mq) + min(max(q.x, q.y), 0.0) - rr;
}

float lensProfile(float within, float band) {
  float t = clamp(within / max(band, 0.0001), 0.0, 1.0);
  return 1.0 - sqrt(t * (2.0 - t));
}

vec4 sampleBackdrop(vec2 elemP) {
  vec2 screen = uOrigin + elemP;
  vec2 uv = vec2(screen.x / uResolution.x, 1.0 - screen.y / uResolution.y);
  uv = clamp(uv, vec2(0.001), vec2(0.999));
  return texture2D(uBackdrop, uv);
}

void main() {
  vec2 p = vP;
  vec2 halfSize = uSize * 0.5;
  vec2 lp = p - halfSize;
  float d = sdRoundBox(lp, halfSize, uRadius);
  float e = 1.0;
  float gx = sdRoundBox(lp + vec2(e, 0.0), halfSize, uRadius) - d;
  float gy = sdRoundBox(lp + vec2(0.0, e), halfSize, uRadius) - d;
  float gln = length(vec2(gx, gy));
  vec2 n = gln > 0.0001 ? vec2(gx, gy) / gln : vec2(0.0, -1.0);

  float within = max(-d, 0.0);
  float halfMin = max(min(halfSize.x, halfSize.y), 1.0);
  float corner = max(min(uRadius, halfMin), 1.0);
  float band = clamp(uBezel, 1.0, corner);
  float rim = 0.0;
  float amount = 0.0;
  if (within < band) {
    rim = lensProfile(within, band);
    amount = corner * uPull * rim;
  }
  vec2 shift = -n * amount;
  float spread = uDispersion * rim;
  vec4 seen;
  if (spread > 0.001) {
    vec4 sr = sampleBackdrop(p + shift * (1.0 - spread));
    vec4 sg = sampleBackdrop(p + shift);
    vec4 sb = sampleBackdrop(p + shift * (1.0 + spread));
    seen = vec4(sr.r, sg.g, sb.b, sg.a);
  } else {
    seen = sampleBackdrop(p + shift);
  }

  float luma = dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722));
  seen.rgb = mix(vec3(luma), seen.rgb, 1.12);
  seen.rgb = mix(seen.rgb, uTint.rgb, uTint.a);

  float facing = dot(n, uLightDir);
  float alignment = abs(facing);
  float shinePow = alignment * alignment * alignment;
  float shadeDepth = 18.0 * uPx;
  if (within < shadeDepth) {
    float flank = 1.0 - alignment;
    float bump = within < 7.0 * uPx ? smoothstep(0.0, 7.0 * uPx, within) : (1.0 - smoothstep(7.0 * uPx, shadeDepth, within));
    float flankBand = within < 5.0 * uPx ? 1.0 : (within >= 17.0 * uPx ? 0.0 : 1.0 - smoothstep(5.0 * uPx, 17.0 * uPx, within));
    seen.rgb *= (1.0 - (0.019 * max(facing, 0.0) * bump + 0.019 * flank * flankBand));
  }
  float sheenDepth = 6.0 * uPx;
  if (within < sheenDepth) {
    float glow = uSheen * shinePow * (1.0 - within / sheenDepth);
    seen.rgb += (vec3(1.0) - seen.rgb) * glow;
  }
  float bevel = 1.0 - smoothstep(0.0, 1.4 * uPx, abs(d));
  seen.rgb = min(seen.rgb + vec3(uShine * shinePow * bevel), vec3(1.0));
  float hair = (1.0 - smoothstep(0.0, 1.1 * uPx, abs(d))) * (0.18 + 0.22 * (1.0 - alignment));
  seen.rgb *= (1.0 - hair * (uLightTheme > 0.5 ? 0.35 : 0.55));

  float aa = clamp(-d / (1.15 * uPx), 0.0, 1.0);
  gl_FragColor = vec4(seen.rgb * aa, aa);
}
`
