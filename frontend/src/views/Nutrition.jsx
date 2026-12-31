import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { todayISO } from '../lib/format.js'
import Icon from '../components/Icon.jsx'
import { useNutrition, uid } from '../lib/nutrition/store.js'
import { setLook, useLook, TINTS } from '../lib/look.js'
import { useDay } from '../lib/nutrition/day.js'
import { META, ORDER, GNAME, IDX, dayKey, hhmm, atOf, dayTotals, mealLabel } from '../lib/nutrition/engine.js'
import { copyEntries, missingMeals, makeTemplate, suggestTemplate, entriesFromTemplate } from '../lib/nutrition/templates.js'
import { orphanShots, dropPhoto } from '../lib/nutrition/photos.js'
import StorageReadout from '../components/StorageReadout.jsx'
import WallpaperPicker from '../components/WallpaperPicker.jsx'
import { hapticTab, hapticStack, hapticSave, hapticTap } from '../lib/haptics-v2.js'
import { useTabSwipe } from '../lib/use-tab-swipe.js'
import { tap, ok, done, hapticsOn, setHaptics } from '../lib/nutrition/haptics.js'
import { useNewIds, motionOn, applyMotion } from '../lib/nutrition/motion.js'
import { applyMacroColors, loadMacroColors, saveMacroColors, MACRO_DEFAULTS, barPercents } from '../lib/nutrition/macro-colors.js'
import NutritionRings from './NutritionRings.jsx'
import FoodSheet from './NutritionFoodSheet.jsx'
import NutritionFuel from './NutritionFuel.jsx'
import NutritionCharts from './NutritionCharts.jsx'
import NeuroFuel from './NeuroFuel.jsx'
import NutritionBackup from './NutritionBackup.jsx'
import { MeetCard, MeetSheet, MeetSettings } from './NutritionMeet.jsx'
import { SaveMealSheet, EditMealSheet, CopySheet } from './NutritionMeals.jsx'
import { PhotoStrip, AddPhoto, Lightbox } from './NutritionPhotos.jsx'
import './nutrition.css'

const r0 = n => Math.round(n)
const fmt = x => (x >= 10 ? String(Math.round(x)) : x >= 1 ? String(Math.round(x * 10) / 10) : String(Math.round(x * 100) / 100))
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n).getTime()) }
const THEMES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]
const SWATCHES = ['#FF6B6B', '#FF9F0A', '#FBBF24', '#30D158', '#38BDF8', '#5E5CE6', '#BF5AF2', '#FF375F']

function FoodRow({ e, fresh, onRemove, onDuplicate }) {
  const [dx, setDx] = useState(0)
  const start = useRef(null)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const onDown = ev => { start.current = { x: ev.clientX, y: ev.clientY, dx } }
  const onMove = ev => {
    if (!start.current) return
    const nx = start.current.dx + ev.clientX - start.current.x
    if (Math.abs(ev.clientY - start.current.y) > Math.abs(ev.clientX - start.current.x)) return
    setDx(Math.max(-120, Math.min(120, nx)))
  }
  const onUp = () => {
    if (!start.current) return
    if (dx <= -72) onRemove()
    else if (dx >= 72) onDuplicate()
    setDx(0); start.current = null
  }
  return <div className={'ng-entry' + (fresh ? ' new' : '')}>
    <div className="ng-swipe" style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: reduced ? 'none' : undefined }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <time>{hhmm(e.at)}</time>
      <div><span>{e.name}</span><small>{e.desc} · <b className="mp">P {r0(e.v[1])}</b> <b className="mc">C {r0(e.v[2])}</b> <b className="mf">F {r0(e.v[3])}</b></small></div>
      <b>{r0(e.v[0])}</b>
    </div>
    <div className="ng-swipe-acts" aria-hidden={dx === 0}>
      <button style={{ background: 'var(--acc)' }} onClick={onDuplicate}>Duplicate</button>
      <button style={{ background: 'var(--red)' }} onClick={onRemove}>Delete</button>
    </div>
    <div className="ng-row" style={{ gap: 0 }}>
      <button className="iconbtn" onClick={onDuplicate} aria-label={'Duplicate ' + e.name}><Icon name="copy" /></button>
      <button className="iconbtn" onClick={onRemove} aria-label={'Remove ' + e.name}><Icon name="xmark" /></button>
    </div>
  </div>
}

const TABS = [['today', 'Diary'], ['trends', 'Trends'], ['neuro', 'NeuroFuel'], ['fuel', 'Fuel'], ['micros', 'Nutrients'], ['meet', 'Fuel Meet']]
const TAB_KEYS = TABS.map(([k]) => k)

// One row of tabs that scrolls sideways on narrow phones; active pill tracks finger swipe offset.
function TabRail({ tab, onPick, dragOffset = 0 }) {
  const rail = useRef(null)
  useEffect(() => { rail.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: motionOn() ? 'smooth' : 'auto' }) }, [tab])
  return <div className="ng-seg ng-rail" ref={rail} role="tablist" aria-label="Nutrition sections" style={dragOffset ? { '--swipe-x': `${dragOffset * -0.25}px` } : undefined}>
    {TABS.map(([k, l]) => (
      <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => onPick(k)}
        style={tab === k && dragOffset ? { transform: `translate3d(${dragOffset * -0.3}px, 0, 0)` } : undefined}>{l}</button>
    ))}
  </div>
}

export default function Nutrition() {
  const nav = useNavigate()
  const update = useStore(s => s.update)
  const entries = useNutrition(s => s.entries)
  const goals = useNutrition(s => s.goals)
  const goalHistory = useNutrition(s => s.goalHistory)
  const templates = useNutrition(s => s.templates)
  const shots = useNutrition(s => s.shots)
  const sleepLog = useNutrition(s => s.sleep)
  const water = useNutrition(s => s.water)
  const dayType = useNutrition(s => s.dayType)
  const { removeEntry, addEntries, editMealGroup, touchTemplate, addWater, undoWater, setGoals, setDayType, saveTemplate, addShot, removeShot, setShots } = useNutrition.getState()
  const [tab, setTab] = useState('today')
  const [day, setDay] = useState(todayISO())
  const [sheet, setSheet] = useState(null)          // null | { tab }
  const look = useLook()
  const [haptics, setHap] = useState(hapticsOn())
  const [motion, setMotion] = useState(motionOn())
  const [copy, setCopy] = useState(null)             // { items }
  const [save, setSave] = useState(null)             // { items, title, name, tag }
  const [editGroup, setEditGroup] = useState(null)   // { ids, name, time }
  const [expandedMeals, setExpandedMeals] = useState({})
  const [light, setLight] = useState(null)           // a photo record
  const [meetOpen, setMeetOpen] = useState(false)
  const [macros, setMacros] = useState(loadMacroColors)
  const [mini, setMini] = useState(false)
  const [fabOn, setFabOn] = useState(true)
  const heroRef = useRef(null)
  const lastY = useRef(0)
  const { S, isToday, dayEntries, dayWater, tot, bodyKg, plannedToday, trainingDay, plan, using, eg, tips } = useDay(day)
  const switchTab = (next, dir) => {
    const curI = TAB_KEYS.indexOf(tab), nxtI = TAB_KEYS.indexOf(next)
    if (dir !== undefined) swipe.setDirection(dir)
    else if (curI >= 0 && nxtI >= 0) swipe.setDirection(nxtI >= curI ? 1 : -1)
    hapticTab()
    setTab(next)
  }
  const swipe = useTabSwipe(TAB_KEYS, tab, (next, dir) => { hapticTab(); setTab(next); swipe.setDirection(dir) })

  // Quick log: yesterday's meals that are not logged yet today, and a saved meal for this kind of day.
  const yesterday = addDays(day, -1)
  const missing = useMemo(() => missingMeals(entries.filter(e => dayKey(e.at) === yesterday), dayEntries), [entries, yesterday, dayEntries])
  const suggested = dayEntries.length ? null : suggestTemplate(templates, trainingDay)

  const groups = []
  for (const e of dayEntries) {
    const l = e.mealName || mealLabel(e.at)
    const g = groups.find(x => x.l === l)
    g ? g.items.push(e) : groups.push({ l, items: [e] })
  }
  const toggleMeal = l => { hapticStack(); setExpandedMeals(prev => ({ ...prev, [l]: !prev[l] })) }
  const dayShots = shots.filter(s => dayKey(s.at) === day)
  const fresh = useNewIds(dayEntries.map(e => e.id))
  const dayRange = () => { const [y, m, d] = day.split('-').map(Number); return { from: new Date(y, m - 1, d).getTime(), to: new Date(y, m - 1, d + 1).getTime() } }
  const label = isToday ? 'Today' : new Date(atOf(day, '12:00')).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  const waterAt = () => (isToday ? Date.now() : atOf(day, '12:00'))

  useEffect(() => { applyMacroColors(macros) }, [macros])
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      if (y > lastY.current + 12) setFabOn(false)
      else if (y < lastY.current - 12) setFabOn(true)
      lastY.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    const el = heroRef.current
    if (!el || tab !== 'today') { setMini(false); return }
    const io = new IntersectionObserver(([e]) => setMini(!e.isIntersecting), { rootMargin: '-64px 0px 0px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [tab])
  const closed = useRef(null)
  useEffect(() => {
    const now = { p: tot[IDX.p] >= eg.p, c: tot[IDX.c] >= eg.c, f: tot[IDX.f] >= eg.f }
    if (closed.current && closed.current.day === day && ['p', 'c', 'f'].some(k => now[k] && !closed.current[k])) done()
    closed.current = { day, ...now }
  }, [tot, day, eg])

  // Photos whose meal was deleted are dropped from the phone.
  useEffect(() => {
    const dead = orphanShots(shots, entries)
    if (dead.length) { dead.forEach(s => dropPhoto(s.id)); setShots(shots.filter(s => !dead.includes(s))) }
  }, [entries, shots, setShots])

  const doSame = () => { addEntries(copyEntries(missing, day, uid)); ok() }
  const doRemove = e => {
    const snapshot = { ...e }
    removeEntry(e.id)
    useUI.getState().toast('Removed ' + e.name, { action: 'Undo', onAction: () => addEntries([snapshot]) })
  }
  const doDuplicate = e => { addEntries([{ ...e, id: uid(), at: e.at + 1 }]); hapticTap() }
  const doCopy = toDay => { addEntries(copyEntries(copy.items, toDay, uid)); ok(); setCopy(null); if (toDay !== day) pickDay(toDay) }
  const pickDay = d => { setDay(d); tap() }
  const doSave = (name, tag) => { saveTemplate(makeTemplate({ id: 't' + uid(), name, tag, entries: save.items })); setSave(null) }
  const removePhoto = s => { dropPhoto(s.id); removeShot(s.id); setLight(null); tap() }

  return <div className="narrow ng" {...swipe.handlers}>
    <div className="hdr">
      <div><h1>Nutrition</h1><div className="sub">{new Date(atOf(day, '12:00')).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div></div>
      <div className="ng-row">
        <button className={'iconbtn' + (tab === 'goals' ? ' on' : '')} onClick={() => { hapticTab(); setTab(tab === 'goals' ? 'today' : 'goals') }} aria-label="Goals and theme"><Icon name="gear" /></button>
        <button className="iconbtn" onClick={() => nav('/home')} aria-label="Home"><Icon name="house" /></button>
      </div>
    </div>

    <TabRail tab={tab} onPick={k => switchTab(k)} dragOffset={swipe.dragOffset} />
    {mini && tab === 'today' && <div className="ng-mini" role="status">
      <b>{r0(tot[0])} kcal</b>
      <span className="mp">P {r0(tot[IDX.p])}</span>
      <span className="mc">C {r0(tot[IDX.c])}</span>
      <span className="mf">F {r0(tot[IDX.f])}</span>
    </div>}

    <div key={tab} className={swipe.direction > 0 ? 'og-tab-panel dir-right' : swipe.direction < 0 ? 'og-tab-panel dir-left' : 'og-tab-panel'}>
    {tab === 'today' && <>
      <div className="ng-daynav">
        <button className="iconbtn" onClick={() => pickDay(addDays(day, -1))} aria-label="Previous day"><Icon name="chevronLeft" /></button>
        <span>{label}</span>
        <button className="iconbtn" disabled={isToday} onClick={() => pickDay(addDays(day, 1))} aria-label="Next day"><Icon name="chevronRight" /></button>
      </div>

      {/* 1. Single clear calorie & macro summary (duplicate P/C/F line removed per P2.10) */}
      <div className="card ng-hero" ref={heroRef}>
        <NutritionRings kcal={tot[0]} kcalGoal={eg.kcal}
          macros={[{ key: 'p', value: tot[IDX.p], goal: eg.p }, { key: 'c', value: tot[IDX.c], goal: eg.c }, { key: 'f', value: tot[IDX.f], goal: eg.f }]} />
        <div className="ng-heroft">
          <span><b>{r0(tot[0])}</b> eaten</span>
          <span><b>{r0(eg.kcal)}</b> {using ? 'meet-week ' : ''}goal</span>
        </div>
      </div>

      <div className="card ng-water">
        <div className="ng-wtop"><div><small>Water</small><b>{(dayWater / 1000).toFixed(2)}<i> / {(goals.water / 1000).toFixed(1)} L</i></b></div>
          <div className="ng-row"><button className="ng-chip" onClick={() => { hapticTap(); addWater(250, waterAt()) }}>+250</button><button className="ng-chip" onClick={() => { hapticTap(); addWater(500, waterAt()) }}>+500</button><button className="ng-chip ghost" onClick={() => { hapticTap(); undoWater(dayRange()) }} aria-label="Undo last water">Undo</button></div></div>
        <div className="ng-track"><i className="w" style={{ width: Math.min(100, dayWater / goals.water * 100) + '%' }} /></div>
      </div>

      {plan && <MeetCard plan={plan} using={using} onOpen={() => setMeetOpen(true)} />}

      {suggested && <div className="card ng-suggest">
        <div><small>{trainingDay ? 'Training day' : 'Rest day'} meal</small><b>{suggested.name}</b></div>
        <button className="ng-chip" onClick={() => { addEntries(entriesFromTemplate(suggested, day, uid)); touchTemplate(suggested.id); hapticSave() }}>Add</button>
      </div>}

      <div className="ng-quick">
        {missing.length > 0 && <button className="ng-chip" onClick={doSame}>↻ Same as yesterday · {missing.length}</button>}
        <button className="ng-chip" onClick={() => { hapticTap(); setSheet({ tab: 'meals' }) }}>Saved meals</button>
        {dayEntries.length > 0 && <button className="ng-chip ghost" onClick={() => { hapticTap(); setSave({ items: dayEntries, title: 'Save this day', name: trainingDay ? 'Training day' : 'Rest day', tag: trainingDay ? 'training' : 'rest' }) }}>Save day</button>}
      </div>

      {/* 2. Meals (refined layered glass card per P2.11) */}
      {groups.map((g, gi) => {
        const t = dayTotals(g.items), sh = barPercents(t[IDX.p], t[IDX.c], t[IDX.f]), gs = dayShots.filter(s => mealLabel(s.at) === g.l)
        const isOpen = !!expandedMeals[g.l]
        const firstTime = hhmm(g.items[0].at)
        return <div className={'card ng-meal og-meal-stack' + (isOpen ? ' open' : ' collapsed')} key={g.l} style={{ '--i': gi }}>
          <div className="ng-mealhd">
            <button className="ng-mealtoggle" onClick={() => toggleMeal(g.l)} aria-expanded={isOpen}>
              <b>{g.l}</b>
              <small className="og-meal-time">{firstTime}</small>
              <Icon name={isOpen ? 'chevronUp' : 'chevronDown'} style={{ fontSize: 13 }} />
            </button>
            <div className="ng-row" style={{ gap: 6 }}>
              <span className="og-meal-kcal">{r0(t[0])} kcal</span>
              <button className="iconbtn" style={{ width: 28, height: 28 }} onClick={() => { hapticTap(); setEditGroup({ ids: g.items.map(x => x.id), name: g.l, time: firstTime }) }} aria-label={'Edit meal ' + g.l}><Icon name="pencil" /></button>
            </div>
          </div>
          {/* Single-line macro summary in P/C/F colours (P2.11) */}
          <div className="og-meal-line" aria-label={`${g.l} macros`}>
            <span className="mp">P {r0(t[IDX.p])} g</span>
            <span className="dot">·</span>
            <span className="mc">C {r0(t[IDX.c])} g</span>
            <span className="dot">·</span>
            <span className="mf">F {r0(t[IDX.f])} g</span>
          </div>
          <div className="ng-mbar" aria-hidden="true"><i className="p" style={{ width: sh[0] + '%' }} /><i className="c" style={{ width: sh[1] + '%' }} /><i className="f" style={{ width: sh[2] + '%' }} /></div>
          <div className={'og-meal-expand' + (isOpen ? ' show' : '')}>
            <div className="og-meal-expand-in">
              <PhotoStrip shots={gs} onOpen={setLight} />
              {g.items.map(e => <FoodRow key={e.id} e={e} fresh={fresh.has(e.id)} onRemove={() => doRemove(e)} onDuplicate={() => doDuplicate(e)} />)}
            </div>
          </div>
          <div className="ng-acts">
            <AddPhoto at={g.items[0].at} onAdded={addShot} />
            <button className="ng-act" onClick={() => { hapticTap(); setCopy({ items: g.items }) }}><Icon name="copy" /><span>Copy</span></button>
            <button className="ng-act" onClick={() => toggleMeal(g.l)}><Icon name={isOpen ? 'minimize' : 'layers'} /><span>{isOpen ? 'Stack ingredients' : `Ingredients (${g.items.length})`}</span></button>
            <button className="ng-act" onClick={() => { hapticTap(); setSave({ items: g.items, title: 'Save meal', name: g.l, tag: 'any' }) }}><Icon name="star" /><span>Save meal</span></button>
          </div>
        </div>
      })}
      {!groups.length && <div className="card ng-empty">Nothing logged for this day yet.<small>Tap + to add a meal{templates.length ? ', or use a saved meal above' : ''}.</small></div>}

      <button className={'ng-fab' + (fabOn ? '' : ' hide')} onClick={() => { hapticTap(); setSheet({ tab: 'search' }) }} aria-label="Add food"><Icon name="plus" /></button>
    </>}

    {tab === 'neuro' && <NeuroFuel S={S} entries={entries} goals={eg} bodyKg={bodyKg} plannedToday={plannedToday} />}
    {tab === 'fuel' && <NutritionFuel S={S} bodyKg={bodyKg} carbsToday={tot[IDX.c]} carbGoal={eg.c} onAdd={() => setSheet({ tab: 'search' })} />}
    {tab === 'trends' && <NutritionCharts entries={entries} water={water} sleep={sleepLog} endDay={todayISO()} goals={goals} goalHistory={goalHistory} />}
    {tab === 'meet' && <>{plan ? <MeetCard plan={plan} using={using} onOpen={() => setMeetOpen(true)} /> : <div className="card ng-empty">No meet date set.<small>Set one below and the plan for the final days appears here.</small></div>}<MeetSettings /></>}

    {tab === 'micros' && <>{Object.keys(ORDER).map(g => <div className="card" key={g}>
      <div className="ng-sec first">{GNAME[g]}</div>
      {ORDER[g].map(k => { const m = META[k], v = tot[IDX[k]] || 0
        return <div className="ng-nut" key={k}>
          <div className="ng-bar-top"><span>{m.l}{m.lim ? ' (limit)' : ''}</span><b>{fmt(v)} <i>/ {m.t} {m.u}</i></b></div>
          <div className="ng-track"><i className={m.lim && v > m.t ? 'over' : 'n'} style={{ width: Math.min(100, v / m.t * 100) + '%' }} /></div>
        </div> })}
    </div>)}
      <p className="ng-muted">Targets are general adult values. Packaged foods list only some nutrients, and sodium counts only what is in logged foods (not table salt).</p></>}

    {tab === 'goals' && <>
      <div className="card ng-form">
        <div className="ng-seg" role="radiogroup" aria-label="Goal profile">{[['training', 'Training day goals'], ['rest', 'Rest day goals']].map(([k, l]) =>
          <button key={k} role="radio" aria-checked={dayType === k} className={dayType === k ? 'on' : ''} onClick={() => { tap(); setDayType(k) }}>{l}</button>)}</div>
        {[['kcal', 'Calories'], ['p', 'Protein (g)'], ['c', 'Carbs (g)'], ['f', 'Fat (g)'], ['water', 'Water (ml)']].map(([k, l]) =>
          <label className="ng-f" key={dayType + k}><span>{l}</span><input className="ng-in" inputMode="numeric" defaultValue={goals[k]} onBlur={e => { const n = parseFloat(e.target.value); if (n > 0) setGoals({ [k]: n }) }} /></label>)}
        <p className="ng-muted">The profile you pick here is the one the Diary, rings and tips use.</p>
      </div>

      <div className="card ng-form">
        <div className="ng-sec first">Macro colours</div>
        {[['p', 'Protein'], ['c', 'Carbs'], ['f', 'Fat']].map(([k, l]) => <div key={k} className="ng-f">
          <span><b className={'m' + k}>{k.toUpperCase()}</b> {l}</span>
          <div className="ng-swatches">
            {SWATCHES.map(hex => <button key={hex} className={macros[k] === hex ? 'on' : ''} style={{ background: hex }} aria-label={l + ' ' + hex} onClick={() => setMacros(saveMacroColors({ ...macros, [k]: hex }))} />)}
            <label className="ng-picker" aria-label={'Custom ' + l}><input type="color" value={macros[k]} onChange={e => setMacros(saveMacroColors({ ...macros, [k]: e.target.value }))} /></label>
          </div>
        </div>)}
        <button className="ng-link" onClick={() => setMacros(saveMacroColors(MACRO_DEFAULTS))}>Reset to default</button>
      </div>

      <MeetSettings />

      <div className="card ng-form">
        <div className="ng-sec first">Appearance</div>
        <div className="ng-seg" role="radiogroup" aria-label="Theme">{THEMES.map(([k, l]) =>
          <button key={k} role="radio" aria-checked={(S.theme || 'dark') === k} className={(S.theme || 'dark') === k ? 'on' : ''} onClick={() => { tap(); update(s => { s.theme = k }) }}>{l}</button>)}</div>
        <label className="ng-toggle"><input type="checkbox" checked={look.amoled} onChange={e => { setLook({ amoled: e.target.checked }); tap() }} /> AMOLED black (dark theme)</label>
        <label className="ng-toggle"><input type="checkbox" checked={look.glass} onChange={e => { setLook({ glass: e.target.checked }); tap() }} /> Liquid glass theme for the whole app</label>
        <WallpaperPicker />
        <div className="ng-tints" role="radiogroup" aria-label="Glass tint">{TINTS.map(t => <button key={t.id} role="radio" aria-checked={look.tint === t.id} className={look.tint === t.id ? 'on' : ''}
          onClick={() => { setLook({ tint: t.id }); tap() }} aria-label={t.label}>
          <span style={{ background: `conic-gradient(from 200deg, ${t.sw[0]}, ${t.sw[1]}, ${t.sw[2]}, ${t.sw[0]})` }} /><small>{t.label}</small></button>)}</div>
        <p className="ng-muted">AMOLED black switches the background and cards to true black in the dark theme, so the screen pixels turn off. Glass tint sets the light behind the glass, and the live wave follows it. Button and highlight colour follow the accent chosen in openGym Settings.</p>
        <label className="ng-toggle"><input type="checkbox" checked={haptics} onChange={e => { setHap(e.target.checked); setHaptics(e.target.checked); if (e.target.checked) tap() }} /> Haptic taps</label>
        <label className="ng-toggle"><input type="checkbox" checked={motion} onChange={e => { setMotion(e.target.checked); applyMotion(e.target.checked) }} /> Small animations</label>
        <p className="ng-muted">Haptics follow openGym Settings → Vibrate as well. Animations also stop when the phone’s “Remove animations” is on.</p>
      </div>

      <StorageReadout />

      <NutritionBackup />
      <p className="ng-muted">Your nutrition diary, saved meals, meet date and foods stay on this phone. They are not part of openGym sync or its own backup, so use Diet backup above to keep a copy (meal photos are not included). Searching Open Food Facts or looking up a barcode sends only that search or barcode to openfoodfacts.org, and only when you ask.</p>
      <p className="ng-muted">Food data: Indian Food Composition Tables 2017 (ICMR-NIN); <a href="https://www.opennutrition.app" target="_blank" rel="noopener noreferrer">OpenNutrition</a>; © <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">Open Food Facts</a> contributors (ODbL).</p>
    </>}
    </div>

    {sheet && <FoodSheet day={day} startTab={sheet.tab} onClose={() => setSheet(null)} />}
    {copy && <CopySheet day={day} count={copy.items.length} onPick={doCopy} onClose={() => setCopy(null)} />}
    {save && <SaveMealSheet title={save.title} defaultName={save.name} defaultTag={save.tag} onSave={doSave} onClose={() => setSave(null)} />}
    {editGroup && <EditMealSheet
      title="Edit meal"
      defaultName={editGroup.name}
      defaultTime={editGroup.time}
      count={editGroup.ids.length}
      onClose={() => setEditGroup(null)}
      onSave={({ name, time }) => { editMealGroup(editGroup.ids, { name, time, day }); setEditGroup(null) }}
    />}
    {light && <Lightbox shot={light} onClose={() => setLight(null)} onDelete={removePhoto} />}
    {meetOpen && plan && <MeetSheet plan={plan} onClose={() => setMeetOpen(false)} />}
  </div>
}
