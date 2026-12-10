import { afterEach, describe, expect, it, vi } from 'vitest'
import { pack } from './pack'
import { registerTenants, tenantRecord, tenantRecords } from './tenants'
import { needScore, trafficRank, trafficTier } from './traffic'
import { store } from '../test/fakes'
import { TEST_RECORDS } from '../test/tenants'

const record = (name: string) => TEST_RECORDS.find((r) => r.name === name)!

afterEach(() => registerTenants(TEST_RECORDS))

describe('tenant registry', () => {
  it('tenants: lookups read the registered records, id first then name', () => {
    const quiet = { ...record('Birch Soap'), id: 'rec-quiet' }
    const busy = { ...record('Iron Grocery'), id: 'rec-busy' }
    registerTenants([quiet, busy])
    expect(tenantRecords()).toHaveLength(2)
    expect(tenantRecord('rec-quiet', 'Anything')).toEqual({ record: quiet, viaName: false })
    expect(tenantRecord('missing', 'Iron Grocery')).toEqual({ record: busy, viaName: true })
    expect(tenantRecord('missing', 'Nobody')).toBeUndefined()
    // A store whose name collides with another tenant's keeps its own id's record.
    expect(tenantRecord('rec-quiet', 'Iron Grocery')?.record).toBe(quiet)
  })
})

describe('venue pack tenant data', () => {
  it('has a record keyed by its own id for every store', () => {
    expect(pack.tenants).toHaveLength(62)
    expect(new Set(pack.tenants.map((r) => r.id)).size).toBe(62)
  })
  it('every promotion and listing names a store of the pack', () => {
    const ids = new Set(pack.tenants.map((r) => r.id))
    for (const id of Object.keys(pack.promotions)) expect(ids.has(id), id).toBe(true)
    for (const l of pack.listings) expect(ids.has(l.store), l.id).toBe(true)
    for (const id of [...pack.venue.corridors, ...pack.simulatedVisit]) expect(ids.has(id), id).toBe(true)
  })
})

describe('traffic lookup', () => {
  it('tier lookup is by id', () => {
    registerTenants([{ ...record('Birch Soap'), id: 'rec-quiet' }, { ...record('Iron Grocery'), id: 'rec-busy' }])
    const renamed = store('Totally New Name', { id: 'rec-quiet' })
    expect(trafficTier(renamed)).toBe('low')
    expect(trafficRank(renamed)).toBeLessThan(trafficRank(store('Another', { id: 'rec-busy' })))
    expect(trafficTier(store('Iron Grocery', { id: 'rec-quiet' }))).toBe('low')
  })
  it('a tier the store carries wins over the record', () => {
    expect(trafficTier(store('Birch Soap', { tier: 'high' }))).toBe('high')
  })
  it('falls back to the name for an unknown id', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(trafficTier(store('Alder Beads', { id: 'not-an-id' }))).toBe('low')
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })
  it('unknown stores count as medium', () => {
    expect(trafficTier(store('Nowhere', { id: 'x' }))).toBe('medium')
  })
  it('needScore maps tiers to 0.9, 0.5 and 0.1 (quiet needs most)', () => {
    expect(needScore(store('Birch Soap'))).toBe(0.9)
    expect(needScore(store('Kite Tacos'))).toBe(0.5)
    expect(needScore(store('Iron Grocery'))).toBe(0.1)
    expect(needScore(store('Unknown', { id: 'x' }))).toBe(0.5)
    expect(needScore(store('Unknown', { id: 'x', tier: 'low' }))).toBe(0.9)
  })
})
