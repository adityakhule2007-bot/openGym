import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n.js'
import { decodeSource, resetBarcodeDetector } from '../lib/scan-web.js'
import { Button } from '../components/ui.jsx'

// Live camera scanner for the browser/PWA (and food barcode scanning on web).
// Key lifecycle fixes:
//  - `onFound` is stored in a ref so inline parent callbacks NEVER tear down/restart the camera.
//  - On close/unmount/retry, all MediaStream tracks are stopped AND `video.srcObject = null` is set.
//  - Detector state is reset cleanly on start/retry/stop so repeated scans never wedge.
//  - Duplicate reads are debounced (1.5 s) to prevent double triggers.
//  - Full retry + reset button with clear error messages for permission/busy/unsupported states.
const DEBOUNCE_MS = 1500
const SCAN_INTERVAL_MS = 160

function classifyCameraError(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied'
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'busy'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'missing'
  if (name === 'OverconstrainedError') return 'constraints'
  return 'unavailable'
}

const ERROR_TEXT = {
  denied: 'Camera access was denied. Allow it in your browser settings and tap Retry.',
  busy: 'Camera is busy or did not release cleanly. Close other apps using the camera and tap Retry.',
  missing: 'No camera was found on this device. Import a photo or type the code instead.',
  constraints: 'Could not open the rear camera with the requested settings. Tap Retry to reset.',
  unavailable: 'No camera available here. Import a photo or type the code instead.',
}

export default function CameraScan({ onFound, onCancel, mode = 'qr', title, hint }) {
  const videoRef = useRef(null)
  const onFoundRef = useRef(onFound)
  const lastReadRef = useRef({ value: '', at: 0 })
  const [error, setError] = useState(null)
  const [status, setStatus] = useState('starting') // 'starting' | 'live' | 'error'
  const [attempt, setAttempt] = useState(0)

  // Keep latest callback without restarting the camera effect.
  useEffect(() => { onFoundRef.current = onFound }, [onFound])

  const retry = useCallback(() => {
    resetBarcodeDetector()
    setError(null)
    setStatus('starting')
    setAttempt(a => a + 1)
  }, [])

  useEffect(() => {
    let stream = null
    let timer = null
    let active = true
    let decoding = false

    const release = () => {
      active = false
      if (timer) { clearTimeout(timer); timer = null }
      if (stream) {
        try { stream.getTracks().forEach(tr => tr.stop()) } catch { /* ignore */ }
        stream = null
      }
      const v = videoRef.current
      if (v) {
        try { v.pause() } catch { /* ignore */ }
        try { v.srcObject = null } catch { /* ignore */ }
      }
      resetBarcodeDetector()
    }

    ;(async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('unavailable')
        setStatus('error')
        return
      }
      const constraints = attempt % 2 === 0
        ? { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }
        : { video: true, audio: false }
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints)
      } catch (e) {
        if (!active) return
        setError(classifyCameraError(e))
        setStatus('error')
        return
      }
      if (!active) {
        try { stream.getTracks().forEach(tr => tr.stop()) } catch { /* ignore */ }
        return
      }
      const v = videoRef.current
      if (!v) { release(); return }
      v.srcObject = stream
      try {
        await v.play()
        if (active) setStatus('live')
      } catch {
        // Autoplay policy can reject play() briefly; loop below continues waiting for ready frames.
        if (active) setStatus('live')
      }

      const tick = async () => {
        if (!active) return
        if (!decoding && v.readyState >= 2) {
          decoding = true
          try {
            const code = await decodeSource(v, { mode })
            if (code && active) {
              const now = Date.now()
              const dup = code.value === lastReadRef.current.value && now - lastReadRef.current.at < DEBOUNCE_MS
              if (!dup) {
                lastReadRef.current = { value: code.value, at: now }
                release()
                onFoundRef.current?.(code)
                return
              }
            }
          } catch { /* keep trying */ } finally {
            decoding = false
          }
        }
        if (active) timer = setTimeout(tick, SCAN_INTERVAL_MS)
      }
      tick()
    })()

    return release
  }, [attempt, mode])

  const noNativeProduct = mode === 'product' && typeof BarcodeDetector !== 'function'

  return <>
    <h3>{title || (mode === 'product' ? t('Scan barcode') : t('Scan'))}</h3>
    {noNativeProduct && !error && (
      <div className="muted small" style={{ marginBottom: 12, lineHeight: 1.45 }}>
        This browser lacks native 1D barcode detection. Use a photo upload or type the barcode number for best results.
      </div>
    )}
    {error
      ? <div className="ng-notebox" style={{ marginBottom: 16 }}>
          <p className="muted small" style={{ margin: '0 0 10px', lineHeight: 1.5 }}>{t(ERROR_TEXT[error] || ERROR_TEXT.unavailable)}</p>
          <Button variant="primary" size="sm" onClick={retry}>{t('Retry camera')}</Button>
        </div>
      : <>
          <div className="cam-wrap">
            <video ref={videoRef} playsInline muted autoPlay />
            <div className="cam-frame" aria-hidden="true" />
          </div>
          <div className="muted small" style={{ textAlign: 'center', margin: '12px 0 16px' }}>
            {status === 'starting' ? t('Starting camera…') : (hint || (mode === 'product' ? t('Point the camera at the barcode') : t('Point the camera at the QR code')))}
          </div>
          <div className="row" style={{ gap: 8, marginBottom: 8 }}>
            <Button variant="ghost" size="sm" onClick={retry}>{t('Reset camera')}</Button>
          </div>
        </>}
    <Button variant="tinted" onClick={onCancel}>{t('Cancel')}</Button>
  </>
}
