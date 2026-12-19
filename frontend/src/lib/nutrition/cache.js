// Offline cache for Open Nutrition / Open Food Facts. Two kinds of record in IndexedDB store 'cache':
//   'q:<query>'  a search result list, fresh for 24 h, auto-cleared after 2 days, at most 40 queries
//   'b:<code>'   one scanned product, auto-cleared after 2 days; "not found" answers are kept for 1 day
// Custom foods and favourites live in localStorage (store.js) and are NEVER auto-cleared here.
// The storage is passed in (`kv`), so the rules are testable without a browser. Default: the app's IndexedDB.
// Nothing here makes a network request; off.js decides when to ask the network.
import { idb } from './idb.js'

const H = 3600e3, D = 24 * H
export const TWO_DAYS = 2 * D
export const TTL = { searchFresh: 24 * H, searchKeep: TWO_DAYS, product: TWO_DAYS, miss: D }
export const MAX_SEARCHES = 40

const defaultKv = { get: k => idb.get('cache', k), put: (k, v) => idb.put('cache', k, v), del: k => idb.del('cache', k), keys: () => idb.keys('cache'), clear: () => idb.clear('cache') }

export const normQuery = q => String(q || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80)
const round3 = x => Math.round((x || 0) * 1000) / 1000
const trim = f => {
  const { hay, ...rest } = f
  // Trim trailing zeros inside compact vector copies only when all trailing items are 0 is avoided to keep index alignment safe; round to 3 decimals.
  return { ...rest, v: (rest.v || []).map(round3) }
}
const withHay = f => ({ ...f, hay: ((f.n || '') + ' ' + (f.brand || '')).trim().toLowerCase() })

// Which search keys to evict: expired ones, then the oldest beyond `max`. rows: [[key, savedAt], ...]
export function evictions(rows, now, max = MAX_SEARCHES) {
  const live = rows.filter(([, t]) => now - t <= TTL.searchKeep)
  const drop = rows.filter(([, t]) => now - t > TTL.searchKeep).map(([k]) => k)
  live.sort((a, b) => b[1] - a[1])
  return drop.concat(live.slice(max).map(([k]) => k))
}

// Auto-clear expired cached searches and products older than their TTL (2 days for foods, 1 day for misses).
export async function pruneCache(now = Date.now(), kv = defaultKv) {
  let removed = 0
  try {
    const keys = await kv.keys()
    const searchRows = []
    for (const k of keys) {
      const ks = String(k)
      const r = await kv.get(k)
      if (!r || typeof r.t !== 'number') { await kv.del(k); removed++; continue }
      if (ks.startsWith('q:')) {
        searchRows.push([k, r.t])
      } else if (ks.startsWith('b:')) {
        const limit = r.found ? TTL.product : TTL.miss
        if (now - r.t > limit) { await kv.del(k); removed++ }
      }
    }
    for (const k of evictions(searchRows, now)) { await kv.del(k); removed++ }
  } catch { /* ignore */ }
  return removed
}

export async function getSearch(q, now = Date.now(), kv = defaultKv) {
  try {
    const k = 'q:' + normQuery(q)
    const r = await kv.get(k)
    if (!r || !Array.isArray(r.items)) return null
    if (now - r.t > TTL.searchKeep) { await kv.del(k); return null }
    return { items: r.items.map(withHay), t: r.t, fresh: now - r.t <= TTL.searchFresh }
  } catch { return null }
}
export async function putSearch(q, items, now = Date.now(), kv = defaultKv) {
  try {
    await kv.put('q:' + normQuery(q), { t: now, items: items.map(trim) })
    const rows = []
    for (const k of await kv.keys()) {
      if (String(k).startsWith('q:')) { const r = await kv.get(k); rows.push([k, r?.t || 0]) }
    }
    for (const k of evictions(rows, now)) await kv.del(k)
  } catch { /* the cache is a convenience, never a failure */ }
}

export async function getProduct(code, now = Date.now(), kv = defaultKv) {
  try {
    const k = 'b:' + code
    const r = await kv.get(k)
    if (!r) return null
    if (now - r.t > (r.found ? TTL.product : TTL.miss)) { await kv.del(k); return null }
    return { found: !!r.found, food: r.found && r.food ? withHay(r.food) : null, t: r.t }
  } catch { return null }
}
export async function putProduct(code, food, now = Date.now(), kv = defaultKv) {
  try { await kv.put('b:' + code, { t: now, found: !!food, food: food ? trim(food) : null }) } catch { /* ignore */ }
}

export async function cacheStats(kv = defaultKv) {
  try {
    const keys = (await kv.keys()).map(String)
    let bytes = 0
    for (const k of keys) {
      try {
        const r = await kv.get(k)
        if (r != null) bytes += JSON.stringify(r).length * 2
      } catch { /* ignore */ }
    }
    return { searches: keys.filter(k => k.startsWith('q:')).length, products: keys.filter(k => k.startsWith('b:')).length, bytes }
  } catch { return { searches: 0, products: 0, bytes: 0 } }
}
export async function clearCache(kv = defaultKv) { try { await kv.clear() } catch { /* ignore */ } }
