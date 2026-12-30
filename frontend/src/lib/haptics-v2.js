// Distinct, subtle haptic feedback system (P3.14).
// Reads on/off & strength from lib/look.js (`hapticStrength`: 'off' | 'light' | 'medium' | 'strong')
// and degrades safely when navigator.vibrate is unsupported.
import { getLook } from './look.js'

const SCALE = { off: 0, light: 0.7, medium: 1.0, strong: 1.45 }

function pulse(pattern) {
  try {
    const strength = getLook()?.hapticStrength || 'light'
    const mult = SCALE[strength] ?? 0
    if (mult <= 0) return
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
    const scaled = Array.isArray(pattern)
      ? pattern.map(ms => Math.max(4, Math.round(ms * mult)))
      : Math.max(4, Math.round(pattern * mult))
    navigator.vibrate(scaled)
  } catch { /* unsupported phone / permission */ }
}

export const hapticTap = () => pulse(8)
export const hapticTab = () => pulse(10)
export const hapticSetDone = () => pulse([14, 26, 18])
export const hapticGoalTick = () => pulse([10, 20, 12])
export const hapticStack = () => pulse(12)
export const hapticSelectMuscle = () => pulse(14)
export const hapticFlip = () => pulse([10, 18, 10])
export const hapticTimerEnd = () => pulse([45, 60, 45, 60, 70])
export const hapticSave = () => pulse([12, 24, 22])
export const hapticError = () => pulse([28, 35, 28])
