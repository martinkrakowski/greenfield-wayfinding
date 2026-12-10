import { describe, expect, it } from 'vitest'
import { INTENTS } from '../../config/intents'
import { registerTenants } from '../../config/tenants'
import { NEED_FLOOR, needScore } from '../../config/traffic'
import { buildDirectory } from '../../lib/stores'
import { createWayfindSource } from '../../map/wayfind/source'
import { loadCommons } from '../../venue/commons'
import { tierOf } from './derive'
import { commonsPack, tenantExtras } from './pack'

const venue = loadCommons()
const source = createWayfindSource(venue, { extras: tenantExtras })
// The suite's venue-neutral tenants are replaced by this venue's own records.
registerTenants(commonsPack.tenants)

const occupantIds = new Set(venue.occupants.map((o) => o.id))

describe('commons pack', () => {
  it('commons pack: every entry resolves to a routable place', async () => {
    expect(commonsPack.venue.parkingEntrances).toHaveLength(5)
    for (const entrance of commonsPack.venue.parkingEntrances) {
      expect(source.has(entrance.placeId)).toBe(true)
      const answer = await source.route({ origin: entrance.placeId, destination: 'occ-guest-services', stepFree: false })
      expect(answer.ok).toBe(true)
    }
  })

  it('commons pack: five entries in picker order, the first is the default', () => {
    expect(commonsPack.venue.parkingEntrances.map((e) => [e.id, e.label, e.placeId, e.kind])).toEqual([
      ['north-entrance', 'North Entrance', 'op-north-entrance', 'entrance'],
      ['east-entrance', 'East Entrance', 'op-east-entrance', 'entrance'],
      ['transit-plaza', 'Transit Plaza', 'op-transit-plaza', 'transit'],
      ['p1-a', 'Parking P1-A', 'sp-p1-a', 'parking'],
      ['p1-b', 'Parking P1-B', 'sp-p1-b', 'parking'],
    ])
    expect(commonsPack.venue.parkingEntrances.map((e) => e.detail)).toEqual([
      'Street level, north side',
      'Street level, east end',
      'Bus and tram stop, south side',
      'Underground, west',
      'Underground, south-east',
    ])
  })

  it('commons pack: every corridor, promotion and listing id is an occupant id', () => {
    const referenced = [
      ...commonsPack.venue.corridors,
      ...Object.keys(commonsPack.promotions),
      ...commonsPack.listings.map((l) => l.store),
      ...commonsPack.simulatedVisit,
    ]
    expect(referenced.filter((id) => !occupantIds.has(id))).toEqual([])
  })

  it('commons pack: guest services is an occupant and the about copy names three levels', () => {
    expect(occupantIds.has(commonsPack.about.guestServices.placeId ?? '')).toBe(true)
    expect(commonsPack.about.intro).toContain('third level')
    expect(source.levels).toHaveLength(3)
  })

  it('commons pack: sponsored stores are low tier', () => {
    const sponsored = Object.entries(commonsPack.promotions).filter(([, p]) => p.sponsored)
    expect(sponsored).toHaveLength(3)
    for (const [id] of sponsored) {
      const occupant = venue.occupants.find((o) => o.id === id)
      expect(occupant && tierOf(occupant)).toBe('low')
    }
  })

  it('commons pack: extras cover every occupant, name no unknown id, give at least three items each', () => {
    expect(Object.keys(tenantExtras).filter((id) => !occupantIds.has(id))).toEqual([])
    expect([...occupantIds].filter((id) => !(id in tenantExtras))).toEqual([])
    expect(Object.values(tenantExtras).filter((e) => e.sells.length < 3)).toEqual([])
  })

  it('commons pack: each intent fits at least three stores above the need floor', () => {
    const stores = buildDirectory(source)
    const fitting = INTENTS.flatMap((intent) => (intent.fits ? [{ id: intent.id, count: stores.filter((s) => intent.fits?.(s) && needScore(s) >= NEED_FLOOR).length }] : []))
    expect(fitting).toHaveLength(3)
    expect(fitting.filter((f) => f.count < 3)).toEqual([])
  })

  it('commons pack: records give every occupant a tier-based need score and no bundled hours', () => {
    expect(commonsPack.tenants).toHaveLength(62)
    expect(commonsPack.tenants.every((t) => t.hours === null)).toBe(true)
    expect(commonsPack.tenants.find((t) => t.id === 'occ-oakmere-optical')?.need).toMatchObject({ tier: 'low', score: 0.9 })
  })
})
