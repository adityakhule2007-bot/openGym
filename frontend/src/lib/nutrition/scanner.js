// Product barcode scanner for the Add food sheet (app build only).
// Lifecycle hardening:
//  - Guards against concurrent scan() calls (double-taps used to wedge ML Kit after a few scans).
//  - Debounces duplicate consecutive reads within 1.5 s.
//  - Provides resetProductScanner() to clear stale state if the native scanner errors out.
//  - Only retail formats are searched (EAN-13/8, UPC-A/E) with autoZoom.
import { MOBILE } from '../mobile.js'

let _scanning = false
let _lastCode = ''
let _lastAt = 0
const DEBOUNCE_MS = 1500

export function resetProductScanner() {
  _scanning = false
  _lastCode = ''
  _lastAt = 0
}

// Resolves to the digits of the first barcode found, or null if cancelled or debounced.
// Throws Error('unsupported' | 'permission-denied' | 'web' | 'busy' | 'scan-failed') for the caller to explain.
export async function scanProduct() {
  if (!MOBILE) throw new Error('web')
  if (_scanning) throw new Error('busy')
  _scanning = true

  try {
    const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
    if (!(await BarcodeScanner.isSupported()).supported) throw new Error('unsupported')

    let { camera } = await BarcodeScanner.checkPermissions()
    if (camera !== 'granted' && camera !== 'limited') ({ camera } = await BarcodeScanner.requestPermissions())
    if (camera !== 'granted' && camera !== 'limited') throw new Error('permission-denied')

    // On-demand Google Play module on Android; install once.
    try {
      if (BarcodeScanner.isGoogleBarcodeScannerModuleAvailable && !(await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()).available)
        await BarcodeScanner.installGoogleBarcodeScannerModule()
    } catch { /* let scan() decide */ }

    const { barcodes } = await BarcodeScanner.scan({
      formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE],
      autoZoom: true,
    })
    const b = barcodes && barcodes[0]
    const v = b && (b.rawValue || b.displayValue)
    const digits = v ? String(v).replace(/\D/g, '') : ''
    if (!digits) return null
    const now = Date.now()
    if (digits === _lastCode && now - _lastAt < DEBOUNCE_MS) return null
    _lastCode = digits
    _lastAt = now
    return digits
  } finally {
    _scanning = false
  }
}
