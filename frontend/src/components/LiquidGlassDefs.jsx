import { useMemo } from 'react'
import { useLook } from '../lib/look.js'
import { buildSdfDisplacementMap, detectGlassTier } from '../lib/liquid-glass.js'

// Global invisible SVG filter definitions providing real SDF refraction displacement
// (with optional RGB chromatic aberration) — ZERO feGaussianBlur, ZERO CSS backdrop-filter.
function RefractFilter({ id, mapUrl, scale, chromatic, caDelta }) {
  if (!mapUrl) return null
  return <filter id={id} x="-4%" y="-4%" width="108%" height="108%" colorInterpolationFilters="sRGB">
    <feImage href={mapUrl} result="dispMap" preserveAspectRatio="none" />
    {chromatic ? <>
      <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={scale + caDelta} xChannelSelector="R" yChannelSelector="G" result="dispR" />
      <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={scale} xChannelSelector="R" yChannelSelector="G" result="dispG" />
      <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={Math.max(1, scale - caDelta)} xChannelSelector="R" yChannelSelector="G" result="dispB" />
      <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="rOnly" />
      <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="gOnly" />
      <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="bOnly" />
      <feBlend in="rOnly" in2="gOnly" mode="screen" result="rg" />
      <feBlend in="rg" in2="bOnly" mode="screen" />
    </> : (
      <feDisplacementMap in="SourceGraphic" in2="dispMap" scale={scale} xChannelSelector="R" yChannelSelector="G" />
    )}
  </filter>
}

export default function LiquidGlassDefs() {
  const look = useLook()
  const tier = detectGlassTier(look.tier)
  const active = look.glass && tier !== 'off'

  const maps = useMemo(() => {
    if (!active) return null
    return {
      card: buildSdfDisplacementMap({ size: 96, radius: 0.22, bezel: 0.16, strength: 1 }),
      pill: buildSdfDisplacementMap({ size: 64, radius: 0.44, bezel: 0.24, strength: 1 }),
      sheet: buildSdfDisplacementMap({ size: 96, radius: 0.18, bezel: 0.14, strength: 1 }),
    }
  }, [active])

  if (!active || !maps) return null
  const chromatic = Boolean(look.chromatic && tier === 'full')
  const mult = tier === 'lite' ? 0.55 : 1

  return <svg className="lg-defs" aria-hidden="true" width="0" height="0" style={{ position: 'fixed', pointerEvents: 'none' }}>
    <defs>
      <RefractFilter id="lg-refract-card" mapUrl={maps.card} scale={Math.round(14 * mult)} chromatic={chromatic} caDelta={3} />
      <RefractFilter id="lg-refract-pill" mapUrl={maps.pill} scale={Math.round(10 * mult)} chromatic={chromatic} caDelta={2} />
      <RefractFilter id="lg-refract-sheet" mapUrl={maps.sheet} scale={Math.round(18 * mult)} chromatic={chromatic} caDelta={3} />
    </defs>
  </svg>
}
