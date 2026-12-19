// Storage footprint readout & safe cache cleanup.
// Breaks down localStorage + IndexedDB (cache, meal photos, wallpaper) and exposes clearSafeCaches(),
// which NEVER removes workouts, diary entries, custom foods, or favourites.
import { cacheStats, clearCache, pruneCache } from './nutrition/cache.js'
import { idb } from './nutrition/idb.js'

export function fmtBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0)
  if (n < 1024) return `${Math.round(n)} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

function measureLocalStorage() {
  const groups = { workouts: 0, nutrition: 0, theme: 0, brief: 0, other: 0 }
  let total = 0
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      const v = localStorage.getItem(k) || ''
      const b = (k.length + v.length) * 2
      total += b
      if (k === 'opengym:nutrition:v1') groups.nutrition += b
      else if (k.startsWith('opengym:daily-brief')) groups.brief += b
      else if (k.startsWith('opengym:glass') || k.startsWith('opengym:amoled') || k.startsWith('opengym:wave') || k.startsWith('opengym:wallpaper')) groups.theme += b
      else if (k.startsWith('opengym') || k.startsWith('og_')) groups.workouts += b
      else groups.other += b
    }
  } catch { /* private mode */ }
  return { total, groups }
}

async function measureIdbStoreBytes(store) {
  let bytes = 0, count = 0
  try {
    const keys = await idb.keys(store)
    count = keys.length
    for (const k of keys) {
      const v = await idb.get(store, k)
      if (!v) continue
      if (typeof Blob !== 'undefined' && v instanceof Blob) bytes += v.size
      else if (typeof v === 'string') bytes += v.length * 2
      else bytes += JSON.stringify(v).length * 2
    }
  } catch { /* no idb */ }
  return { bytes, count }
}

async function measureWallpaperBytes() {
  return new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(0)
      const req = indexedDB.open('opengym-wallpaper', 1)
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('media')) req.result.createObjectStore('media') }
      req.onerror = () => resolve(0)
      req.onsuccess = () => {
        try {
          const db = req.result
          if (!db.objectStoreNames.contains('media')) { db.close(); return resolve(0) }
          const tx = db.transaction('media', 'readonly')
          const getReq = tx.objectStore('media').get('current')
          getReq.onsuccess = () => {
            const v = getReq.result
            db.close()
            if (!v) return resolve(0)
            if (typeof Blob !== 'undefined' && v.blob instanceof Blob) return resolve(v.blob.size)
            return resolve(0)
          }
          getReq.onerror = () => { db.close(); resolve(0) }
        } catch { resolve(0) }
      }
    } catch { resolve(0) }
  })
}

export async function getStorageUsage() {
  const ls = measureLocalStorage()
  const [cache, photos, wallpaperBytes] = await Promise.all([
    cacheStats(),
    measureIdbStoreBytes('photos'),
    measureWallpaperBytes(),
  ])
  let quota = null, estimateUsage = null
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate()
      quota = typeof est.quota === 'number' ? est.quota : null
      estimateUsage = typeof est.usage === 'number' ? est.usage : null
    }
  } catch { /* ignore */ }

  const trackedTotal = ls.total + cache.bytes + photos.bytes + wallpaperBytes
  return {
    totalBytes: trackedTotal,
    estimateUsage,
    quota,
    localStorage: ls,
    cache,
    photos,
    wallpaperBytes,
  }
}

// Clears ONLY auto-cached Open Nutrition / Open Food Facts results and browser cache storage.
// Custom foods, favourites, diary entries, sleep logs, workouts, and backups are untouched.
export async function clearSafeCaches() {
  await clearCache()
  try {
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      const names = await caches.keys()
      for (const n of names) {
        if (/runtime|search|api|temp|off/i.test(n)) await caches.delete(n)
      }
    }
  } catch { /* ignore */ }
}

export { pruneCache }
