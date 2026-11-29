import { describe, it, expect } from 'vitest'
import { retryable } from './retryable.js'

describe('retryable', () => {
  it('loads once and shares the result, including between concurrent callers', async () => {
    let calls = 0
    const get = retryable(async () => { calls++; return 'foods' })
    const [a, b] = await Promise.all([get(), get()])
    expect([a, b, await get()]).toEqual(['foods', 'foods', 'foods'])
    expect(calls).toBe(1)
  })

  it('does not remember a failure: the next call loads again', async () => {
    let calls = 0
    const get = retryable(async () => { calls++; if (calls === 1) throw new Error('offline'); return 'foods' })
    await expect(get()).rejects.toThrow('offline')
    expect(await get()).toBe('foods')
    expect(calls).toBe(2)
  })

  it('lets concurrent callers of a failing load all see the failure, then recovers', async () => {
    let fail = true, calls = 0
    const get = retryable(async () => { calls++; if (fail) throw new Error('down'); return 'ok' })
    const r = await Promise.allSettled([get(), get()])
    expect(r.map(x => x.status)).toEqual(['rejected', 'rejected'])
    expect(calls).toBe(1)
    fail = false
    expect(await get()).toBe('ok')
  })
})
