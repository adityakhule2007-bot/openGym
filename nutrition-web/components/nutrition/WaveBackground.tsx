import React from 'react'

/* Two full periods across a 2400-wide box, so translating the track by -50% loops seamlessly. */
function wavePath(amp: number, mid: number, closed: boolean): string {
  const line = `M0 ${mid} Q300 ${mid - amp} 600 ${mid} T1200 ${mid} T1800 ${mid} T2400 ${mid}`
  return closed ? `${line} V400 H0 Z` : line
}

interface Layer {
  id: string
  kind: 'ribbon' | 'fill'
  top?: string
  bottom?: string
  height: string
  amp: number
  seconds: number
  reverse?: boolean
  opacity: number
  bob: number
  accent2?: boolean
}

const LAYERS: Layer[] = [
  { id: 'r1', kind: 'ribbon', top: '6%', height: '170px', amp: 54, seconds: 46, opacity: 0.34, bob: 15 },
  { id: 'r2', kind: 'ribbon', top: '24%', height: '210px', amp: 78, seconds: 62, reverse: true, opacity: 0.26, bob: 19 },
  { id: 'r3', kind: 'ribbon', top: '43%', height: '180px', amp: 48, seconds: 52, opacity: 0.3, bob: 13 },
  { id: 'r4', kind: 'ribbon', top: '61%', height: '230px', amp: 84, seconds: 70, reverse: true, opacity: 0.22, bob: 21 },
  { id: 'f1', kind: 'fill', bottom: '-2%', height: '40vh', amp: 62, seconds: 34, opacity: 0.55, bob: 11 },
  { id: 'f2', kind: 'fill', bottom: '-4%', height: '29vh', amp: 42, seconds: 25, reverse: true, opacity: 0.7, bob: 9, accent2: true },
]

export function WaveBackground() {
  return (
    <div className="og-waves" aria-hidden="true">
      {LAYERS.map((l) => (
        <div
          key={l.id}
          className="og-wave"
          style={
            {
              top: l.top,
              bottom: l.bottom,
              height: l.height,
              opacity: l.opacity,
              '--bob': `${l.bob}px`,
              '--bob-s': `${Math.round(l.seconds / 3)}s`,
              color: l.accent2 ? 'var(--og-acc-2)' : 'var(--og-acc)',
            } as React.CSSProperties
          }
        >
          <div
            className="og-wave-track"
            style={
              {
                '--dur': `${l.seconds}s`,
                animationDirection: l.reverse ? 'reverse' : 'normal',
              } as React.CSSProperties
            }
          >
            <svg viewBox="0 0 2400 400" preserveAspectRatio="none" focusable="false">
              {l.kind === 'fill' && (
                <defs>
                  <linearGradient id={`og-wg-${l.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="currentColor" stopOpacity="0.5" />
                    <stop offset="0.7" stopColor="currentColor" stopOpacity="0.06" />
                    <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                  </linearGradient>
                </defs>
              )}
              {l.kind === 'fill' ? (
                <path d={wavePath(l.amp, 140, true)} fill={`url(#og-wg-${l.id})`} />
              ) : (
                <path
                  d={wavePath(l.amp, 200, false)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
          </div>
        </div>
      ))}
    </div>
  )
}
