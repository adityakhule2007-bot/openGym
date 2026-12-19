import { useCallback, useEffect, useState } from 'react'
import { getStorageUsage, clearSafeCaches, fmtBytes } from '../lib/storage-usage.js'
import { tap, ok } from '../lib/nutrition/haptics.js'

// Compact storage readout for Settings → Data & backup and Nutrition → Goals.
// Never deletes custom foods, favourites, workouts, or diary entries.
export default function StorageReadout({ compact = false, onCleared }) {
  const [usage, setUsage] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const refresh = useCallback(async () => {
    const u = await getStorageUsage()
    setUsage(u)
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const onClear = async () => {
    setBusy(true); setMsg(''); tap()
    await clearSafeCaches()
    await refresh()
    setBusy(false)
    setMsg('Cached food results cleared. Custom foods & favourites were kept.')
    ok()
    onCleared?.()
  }

  const rows = usage ? [
    ['Workouts & plan', usage.localStorage.groups.workouts, 'var(--acc)'],
    ['Nutrition diary & foods', usage.localStorage.groups.nutrition, '#30d158'],
    ['Meal photos', usage.photos.bytes, '#ff9f0a'],
    ['Custom wallpaper', usage.wallpaperBytes, '#bf5af2'],
    ['Food cache (2-day TTL)', usage.cache.bytes, '#64d2ff'],
    ['Theme & brief', usage.localStorage.groups.theme + usage.localStorage.groups.brief, 'var(--label-3)'],
  ].filter(([, b]) => b > 0) : []

  const total = usage ? Math.max(usage.totalBytes, 1) : 1

  return <div className={compact ? 'og-storage compact' : 'card og-storage'}>
    <div className="og-storage-hd">
      <div>
        <div className="og-storage-kicker">Storage on device</div>
        <b>{usage ? fmtBytes(usage.totalBytes) : 'Calculating…'}</b>
      </div>
      {usage?.quota ? <small className="muted">{((usage.estimateUsage ?? usage.totalBytes) / usage.quota * 100).toFixed(1)}% of quota</small> : null}
    </div>

    {rows.length > 0 && <>
      <div className="og-storage-bar" aria-hidden="true">
        {rows.map(([label, bytes, color]) => <i key={label} style={{ width: Math.max(1.5, bytes / total * 100) + '%', background: color }} title={`${label}: ${fmtBytes(bytes)}`} />)}
      </div>
      <div className="og-storage-list">
        {rows.map(([label, bytes, color]) => <div key={label} className="og-storage-row">
          <span><em style={{ background: color }} />{label}</span>
          <b>{fmtBytes(bytes)}</b>
        </div>)}
      </div>
    </>}

    {usage && <p className="muted small" style={{ margin: '8px 0 10px' }}>
      {usage.cache.searches} cached search{usage.cache.searches === 1 ? '' : 'es'} and {usage.cache.products} scanned product{usage.cache.products === 1 ? '' : 's'} (auto-cleared after 2 days). Custom foods and favourites are never auto-cleared.
    </p>}

    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <button className="ng-btn ghost" disabled={busy} onClick={onClear}>{busy ? 'Clearing…' : 'Clear cache'}</button>
    </div>
    {msg && <p className="small" style={{ color: 'var(--teal, var(--green))', margin: '8px 0 0' }}>{msg}</p>}
  </div>
}
