// The live background: ribbons and swells drifting behind every screen. Shown only while
// html[data-wave="1"] (lib/look.js: glass on and "Live wave background" on); styled in glass.css.

// Two full periods across a 2400-wide box, so shifting the track by -50% loops without a seam.
const wavePath = (amp, mid, closed) => {
  const line = `M0 ${mid} Q300 ${mid - amp} 600 ${mid} T1200 ${mid} T1800 ${mid} T2400 ${mid}`
  return closed ? `${line} V400 H0 Z` : line
}

const LAYERS = [
  { id: 'r1', kind: 'ribbon', top: '6%', height: '170px', amp: 54, s: 46, o: 0.34, bob: 15 },
  { id: 'r2', kind: 'ribbon', top: '24%', height: '210px', amp: 78, s: 62, rev: true, o: 0.26, bob: 19 },
  { id: 'r3', kind: 'ribbon', top: '43%', height: '180px', amp: 48, s: 52, o: 0.3, bob: 13 },
  { id: 'r4', kind: 'ribbon', top: '61%', height: '230px', amp: 84, s: 70, rev: true, o: 0.22, bob: 21 },
  { id: 'f1', kind: 'fill', bottom: '-2%', height: '40vh', amp: 62, s: 34, o: 0.55, bob: 11 },
  { id: 'f2', kind: 'fill', bottom: '-4%', height: '29vh', amp: 42, s: 25, rev: true, o: 0.7, bob: 9, c2: true },
]

export default function LiveWave() {
  return <div className="live-wave" aria-hidden="true">
    {LAYERS.map(l => <div key={l.id} className={'lw ' + (l.c2 ? 'c2' : 'c1')}
      style={{ top: l.top, bottom: l.bottom, height: l.height, opacity: l.o, '--bob': l.bob + 'px', '--bob-s': Math.round(l.s / 3) + 's' }}>
      <div className="lw-track" style={{ '--dur': l.s + 's', animationDirection: l.rev ? 'reverse' : 'normal' }}>
        <svg viewBox="0 0 2400 400" preserveAspectRatio="none" focusable="false">
          {l.kind === 'fill' && <defs>
            <linearGradient id={'lw-g-' + l.id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.5" />
              <stop offset="0.7" stopColor="currentColor" stopOpacity="0.06" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>}
          {l.kind === 'fill'
            ? <path d={wavePath(l.amp, 140, true)} fill={`url(#lw-g-${l.id})`} />
            : <path d={wavePath(l.amp, 200, false)} fill="none" stroke="currentColor" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
    </div>)}
  </div>
}
