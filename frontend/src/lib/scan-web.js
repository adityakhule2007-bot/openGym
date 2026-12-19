// Browser-side barcode & QR decoding — the PWA half of lib/scan.js and food barcode scanning.
// Adopts multi-format native BarcodeDetector patterns (inspired by georapbox/barcode-scanner)
// with proper detector lifecycle management, reset-on-error, and jsQR fallback for QR codes.
//
// Two decoders, tried in order:
//   1. BarcodeDetector — native browser API (Chrome/Edge/Android WebView/Samsung Internet).
//      Supports 1D retail formats (EAN-13, EAN-8, UPC-A, UPC-E, Code 128, Code 39, ITF) and QR.
//   2. jsQR (Apache-2.0, see NOTICE.md) — pure JS QR fallback for browsers without BarcodeDetector.
//
// decodeImageData is the pure core (pixels in, string out) and is what the unit test exercises;
// decodeSource wraps it with canvas plumbing and recoverable detector reset.
import { normalizeFmt } from './qr.js'

const QR_FORMATS = ['qr_code']
const RETAIL_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code']

let _jsqr = null
async function loadJsQr() {
  if (!_jsqr) _jsqr = (await import('jsqr')).default
  return _jsqr
}

let _detector = null
let _detectorMode = null
let _detectorErrors = 0
const MAX_DETECTOR_ERRORS = 3

export function resetBarcodeDetector() {
  _detector = null
  _detectorMode = null
  _detectorErrors = 0
  if (_canvas) {
    _canvas.width = 0
    _canvas.height = 0
    _canvas = null
  }
}

function getSupportedFormats(wanted) {
  if (typeof BarcodeDetector !== 'function') return []
  return wanted
}

async function nativeDetector(mode = 'qr') {
  const key = mode === 'product' ? 'product' : 'qr'
  if (_detector !== null && _detectorMode === key) return _detector
  if (typeof BarcodeDetector !== 'function') {
    _detector = false
    _detectorMode = key
    return false
  }
  try {
    let wanted = key === 'product' ? RETAIL_FORMATS : QR_FORMATS
    if (typeof BarcodeDetector.getSupportedFormats === 'function') {
      try {
        const supported = await BarcodeDetector.getSupportedFormats()
        const filtered = wanted.filter(f => supported.includes(f))
        if (filtered.length) wanted = filtered
      } catch { /* use requested list */ }
    }
    _detector = new BarcodeDetector({ formats: getSupportedFormats(wanted) })
    _detectorMode = key
    _detectorErrors = 0
  } catch {
    _detector = false
    _detectorMode = key
  }
  return _detector
}

// { data, width, height } (an ImageData or anything shaped like one) → { value, fmt } | null.
export async function decodeImageData(img) {
  if (!img || !img.data || !img.width || !img.height) return null
  const jsQR = await loadJsQr()
  const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })
  return hit && hit.data ? { value: hit.data, fmt: 'qrcode' } : null
}

// Decode from anything drawImage accepts: <video>, <img>, ImageBitmap, canvas.
const MAX = 800
let _canvas = null
export async function decodeSource(source, { mode = 'qr' } = {}) {
  const sw = source.videoWidth || source.naturalWidth || source.width || 0
  const sh = source.videoHeight || source.naturalHeight || source.height || 0
  if (!sw || !sh) return null
  const k = Math.min(1, MAX / Math.max(sw, sh))
  const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k))
  if (!_canvas) _canvas = document.createElement('canvas')
  if (_canvas.width !== w || _canvas.height !== h) {
    _canvas.width = w
    _canvas.height = h
  }
  const ctx = _canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(source, 0, 0, w, h)

  const det = await nativeDetector(mode)
  if (det) {
    try {
      const found = await det.detect(_canvas)
      _detectorErrors = 0
      const b = found && found.find(x => x.rawValue)
      if (b) return { value: b.rawValue, fmt: normalizeFmt(b.format) || b.format || 'qrcode' }
    } catch {
      _detectorErrors++
      // After repeated failures, recreate the native detector on the next frame instead of wedging.
      if (_detectorErrors >= MAX_DETECTOR_ERRORS) {
        _detector = null
        _detectorMode = null
        _detectorErrors = 0
      }
    }
  }
  if (mode === 'product') return null
  return decodeImageData(ctx.getImageData(0, 0, w, h))
}

// A picked File → { value, fmt } | null.
export async function importCodeFromImageWeb(file, opts = {}) {
  if (!file) return null
  let bmp
  if (typeof createImageBitmap === 'function') {
    bmp = await createImageBitmap(file)
  } else {
    bmp = await new Promise((resolve, reject) => {
      const img = new Image()
      const url = URL.createObjectURL(file)
      img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')) }
      img.src = url
    })
  }
  try {
    // Try retail barcode + QR first if native BarcodeDetector exists.
    const hit = await decodeSource(bmp, { mode: opts.mode || (typeof BarcodeDetector === 'function' ? 'product' : 'qr') })
    if (hit) return hit
    if (opts.mode !== 'product') return await decodeSource(bmp, { mode: 'qr' })
    return null
  } finally {
    if (bmp.close) bmp.close()
  }
}
