import { describe, expect, it } from 'vitest'
import { applyStorageEpoch, VENUE_BOUND_KEYS, VENUE_KEY } from './storageEpoch'

const KEPT = ['greenfield.sid', 'greenfield.variant', 'greenfield.demoSettings'] as const

function memory(entries: Record<string, string>) {
  const m = new Map(Object.entries(entries))
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

const seeded = () => memory(Object.fromEntries([...VENUE_BOUND_KEYS, ...KEPT].map((k) => [k, `old:${k}`])))

describe('storage epoch', () => {
  it('storage epoch: a venue change clears trips, visits, exposure, parked spot, check-in, intent and queued events', () => {
    const store = seeded()
    applyStorageEpoch('greenfield-commons', store)
    for (const key of ['trips', 'visited', 'loopExposure', 'parkedAt', 'checkin', 'intent', 'metrics']) {
      expect(store.m.has(`greenfield.${key}`)).toBe(false)
    }
    expect(store.m.get(VENUE_KEY)).toBe('greenfield-commons')
  })

  it('storage epoch: session id, variant and settings survive', () => {
    const store = seeded()
    applyStorageEpoch('greenfield-commons', store)
    for (const key of KEPT) expect(store.m.get(key)).toBe(`old:${key}`)
  })

  it('storage epoch: a second run changes nothing', () => {
    const store = seeded()
    applyStorageEpoch('greenfield-commons', store)
    store.m.set('greenfield.trips', 'new-trip')
    const before = new Map(store.m)
    applyStorageEpoch('greenfield-commons', store)
    expect(store.m).toEqual(before)
  })

  it('storage epoch: blocked storage does not throw', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    }
    expect(() => applyStorageEpoch('greenfield-commons', blocked)).not.toThrow()
  })
})
