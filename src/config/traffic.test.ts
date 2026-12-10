import { describe, expect, it, vi } from 'vitest'
import { tenantsById } from './tenants'
import { needScore, trafficRank, trafficTier } from './traffic'
import { store } from '../test/fakes'

const records = Object.values(tenantsById)
const byName = (name: string) => records.find((r) => r.name === name)!

describe('tenant data', () => {
  it('has a record keyed by its own id for every store', () => {
    expect(records.length).toBe(24)
    for (const [id, r] of Object.entries(tenantsById)) expect(r.id).toBe(id)
  })

  it('every store in the fixture resolves by id, not by name', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const r of records) {
      // A display name that matches nothing: only the id can resolve it.
      const s = store('Renamed in Maker', { id: r.id })
      expect(trafficTier(s), r.name).toBe(r.need.tier)
    }
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('traffic lookup', () => {
  it('tier lookup is by id', () => {
    const quiet = byName('Soap Stop')
    const busy = byName('Grocery Store')
    const renamed = store('Totally New Name', { id: quiet.id })
    expect(trafficTier(renamed)).toBe('low')
    expect(trafficRank(renamed)).toBeLessThan(trafficRank(store('Another', { id: busy.id })))
    // A store whose name collides with another tenant's keeps its own id's tier.
    expect(trafficTier(store('Grocery Store', { id: quiet.id }))).toBe('low')
  })

  it('falls back to the name for an unknown id, and still accepts a bare name', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(trafficTier(store('Bead Boutique', { id: 'not-an-id' }))).toBe('low')
    expect(trafficTier('Bead Boutique')).toBe('low')
    expect(trafficRank('Grocery Store')).toBe(2)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('unknown stores count as medium', () => {
    expect(trafficTier(store('Nowhere', { id: 'x' }))).toBe('medium')
    expect(trafficTier('Nowhere')).toBe('medium')
  })

  it('needScore maps tiers to 0.9, 0.5 and 0.1 (quiet needs most)', () => {
    expect(needScore('Soap Stop')).toBe(0.9)
    expect(needScore('Taco Tuesday')).toBe(0.5)
    expect(needScore('Grocery Store')).toBe(0.1)
    expect(needScore(store('Unknown', { id: 'x' }))).toBe(0.5)
  })
})
