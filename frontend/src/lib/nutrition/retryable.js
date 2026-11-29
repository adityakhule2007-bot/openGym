// Run an async loader once and share its result between callers. A failure is not remembered,
// so the next call tries again (offline at first, back online later) instead of failing until the app restarts.
export function retryable(load) {
  let p = null
  return () => p || (p = load().catch(e => { p = null; throw e }))
}
