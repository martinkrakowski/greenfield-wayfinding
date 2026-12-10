import { describe, expect, it } from 'vitest'
import { recentExposure, recordExposure } from './exposure'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const DAY = 24 * 60 * 60 * 1000

describe('loop exposure', () => {
  it('counts started loops and forgets what is older than a week', () => {
    const store = memory()
    recordExposure([{ id: 'a' }, { id: 'b' }], 0, store)
    recordExposure([{ id: 'a' }], 2 * DAY, store)
    expect(recentExposure(3 * DAY, store)).toEqual({ a: 2, b: 1 })
    expect(recentExposure(8 * DAY, store)).toEqual({ a: 1 })
    expect(recentExposure(10 * DAY, store)).toEqual({})
  })

  it('treats unreadable storage as no exposure', () => {
    const store = { getItem: () => '{not json', setItem: () => undefined }
    expect(recentExposure(0, store)).toEqual({})
  })
})
