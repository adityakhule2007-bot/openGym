import { useState } from 'react'
import { tap } from '../lib/nutrition/haptics.js'

// Coaching tips as a stack of glass cards: the top card is the one to read, tapping it sends it to the back.
// Depth is a CSS variable, so cycling is a pure transform/opacity transition (see nutrition.css, .ng-stack).
export default function NutritionTips({ tips }) {
  const [top, setTop] = useState(0)
  const [all, setAll] = useState(false)
  if (!tips.length) return null
  const n = tips.length, at = top % n
  const next = () => { tap(); setTop(at + 1) }
  if (all || n === 1) return <div className="ng-tips">
    {tips.map(t => <div key={t.id} className={'ng-tip ' + t.level}><i /><div><b>{t.title}</b><p>{t.text}</p></div></div>)}
    {n > 1 && <button className="ng-link" onClick={() => { tap(); setAll(false) }}>Stack the tips</button>}
  </div>
  return <div className="ng-tips">
    <div className="ng-stack" style={{ '--n': Math.min(n, 3) }}>
      {tips.map((t, i) => {
        const d = (i - at + n) % n
        return <div key={t.id} className={'ng-tip ' + t.level} style={{ '--d': Math.min(d, 3) }} onClick={d === 0 ? next : undefined} inert={d > 0} aria-hidden={d > 0}>
          <i /><div><b>{t.title}</b><p>{t.text}</p></div>
        </div>
      })}
    </div>
    <div className="ng-stackbar">
      <button className="ng-link" onClick={next}>Next tip · {at + 1} of {n}</button>
      <button className="ng-link" onClick={() => { tap(); setAll(true) }}>Show all</button>
    </div>
  </div>
}
