// Custom live wallpaper storage (image, GIF, or video) in dedicated IndexedDB 'opengym-wallpaper'.
// Static pictures are automatically downscaled (max 1280px) and compressed to WebP/JPEG before saving.
// Videos and GIFs are kept as compact Blobs with size guardrails (<= 12 MB).
const DB_NAME = 'opengym-wallpaper'
const STORE = 'media'
const KEY = 'current'
export const MAX_WP_IMAGE_SIDE = 1280
export const MAX_WP_VIDEO_BYTES = 12 * 1024 * 1024 // 12 MB cap for light mobile storage

const listeners = new Set()
let currentUrl = null
let currentMeta = null

function emit() {
  listeners.forEach(fn => fn(currentMeta ? { ...currentMeta, url: currentUrl } : null))
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error || new Error('idb-open'))
  })
}

async function compressImage(file) {
  let img
  if (typeof createImageBitmap === 'function') {
    img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } else {
    const url = URL.createObjectURL(file)
    try {
      img = new Image()
      img.src = url
      await img.decode()
    } finally { URL.revokeObjectURL(url) }
  }
  const w0 = img.naturalWidth || img.width || 1
  const h0 = img.naturalHeight || img.height || 1
  const k = Math.min(1, MAX_WP_IMAGE_SIDE / Math.max(w0, h0))
  const w = Math.max(1, Math.round(w0 * k))
  const h = Math.max(1, Math.round(h0 * k))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d').drawImage(img, 0, 0, w, h)
  if (typeof img.close === 'function') img.close()
  let blob = await new Promise(r => canvas.toBlob(r, 'image/webp', 0.78))
  if (!blob || blob.type !== 'image/webp') {
    blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.8))
  }
  return blob || file
}

export async function saveWallpaper(file) {
  if (!file) throw new Error('No file selected.')
  const type = String(file.type || '').toLowerCase()
  const isVideo = type.startsWith('video/')
  const isGif = type === 'image/gif' || /\.gif$/i.test(file.name || '')
  const isImage = type.startsWith('image/') && !isGif

  if (!isVideo && !isGif && !isImage) {
    throw new Error('Choose a picture (JPG/PNG/WebP), GIF, or short video (MP4/WebM).')
  }

  let blob = file
  let kind = isVideo ? 'video' : isGif ? 'gif' : 'image'
  if (isImage) {
    blob = await compressImage(file)
  } else if (file.size > MAX_WP_VIDEO_BYTES) {
    throw new Error('File is larger than 12 MB. Trim or compress it first for light mobile playback.')
  }

  const record = {
    blob,
    kind,
    name: file.name || `wallpaper.${kind}`,
    size: blob.size,
    origSize: file.size,
    updatedAt: Date.now(),
  }

  const db = await openDb()
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(record, KEY)
    tx.oncomplete = () => { db.close(); resolve() }
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || new Error('save-failed')) }
  })

  if (currentUrl) URL.revokeObjectURL(currentUrl)
  currentUrl = URL.createObjectURL(blob)
  currentMeta = { kind: record.kind, name: record.name, size: record.size, origSize: record.origSize, updatedAt: record.updatedAt }
  emit()
  return { ...currentMeta, url: currentUrl }
}

export async function loadWallpaper() {
  if (currentUrl && currentMeta) return { ...currentMeta, url: currentUrl }
  try {
    const db = await openDb()
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(KEY)
      req.onsuccess = () => { db.close(); resolve(req.result || null) }
      req.onerror = () => { db.close(); reject(req.error) }
    })
    if (!record || !record.blob) return null
    if (currentUrl) URL.revokeObjectURL(currentUrl)
    currentUrl = URL.createObjectURL(record.blob)
    currentMeta = { kind: record.kind, name: record.name, size: record.size, origSize: record.origSize, updatedAt: record.updatedAt }
    return { ...currentMeta, url: currentUrl }
  } catch {
    return null
  }
}

export async function clearWallpaper() {
  try {
    const db = await openDb()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(KEY)
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = tx.onabort = () => { db.close(); reject(tx.error) }
    })
  } catch { /* ignore */ }
  if (currentUrl) { URL.revokeObjectURL(currentUrl); currentUrl = null }
  currentMeta = null
  emit()
}

export function subscribeWallpaper(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
