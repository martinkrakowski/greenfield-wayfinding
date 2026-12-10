import { describe, expect, it, vi } from 'vitest'
import { fakeMap, store } from '../test/fakes'

vi.mock('../config/promotions', async (orig) => {
  const real = await orig<typeof import('../config/promotions')>()
  // Make a high-tier anchor "sponsored" so the tier rule can be exercised (real data sponsors only quiet stores).
  return { ...real, promoFor: (n: string) => (n === 'Grocery Store' ? { sponsored: true } : real.promoFor(n)) }
})

const { alternativesTo, nearbyStores } = await import('./here')
const { NEED_PENALTY_K } = await import('../config/traffic')
const { newPlacementSession } = await import('./placements')
const open = () => true

describe('nearbyStores', () => {
  const at = store('Origin')
  it('nearby excludes closed stores', () => {
    const vanessa = store("Vanessa's Craft Store")
    const bakery = store("Lyn's Bakery")
    const map = fakeMap({ "Origin|Vanessa's Craft Store": 5, "Origin|Lyn's Bakery": 50 })
    const out = nearbyStores(map, [vanessa, bakery], at, (s) => s.id !== vanessa.id)
    expect(out.map((n) => n.store.id)).toEqual(["Lyn's Bakery"])
  })

  it('sponsored pin requires low tier', () => {
    const grocery = store('Grocery Store') // high tier, sponsored by the mock
    const dan = store("Dan's Thrift Shop") // low tier, not sponsored
    const map = fakeMap({ 'Origin|Grocery Store': 10, "Origin|Dan's Thrift Shop": 30 })
    expect(nearbyStores(map, [grocery, dan], at, open, 4, true, newPlacementSession()).some((n) => n.placement === 'paid')).toBe(false)
    const bead = store('Bead Boutique') // low tier and sponsored
    const map2 = fakeMap({ 'Origin|Grocery Store': 10, "Origin|Dan's Thrift Shop": 20, 'Origin|Bead Boutique': 50 })
    const out = nearbyStores(map2, [grocery, dan, bead], at, open, 4, true, newPlacementSession())
    expect(out[0]).toMatchObject({ placement: 'paid', store: { id: 'Bead Boutique' } })
  })

  it('a low store within 40 m outranks a high store next door', () => {
    expect(NEED_PENALTY_K * (1 - 0.1)).toBeGreaterThan(40)
    const low = store("Dan's Thrift Shop")
    const high = store('Gamespot')
    const map = fakeMap({ "Origin|Dan's Thrift Shop": 39, 'Origin|Gamespot': 1 })
    expect(nearbyStores(map, [high, low], at, open).map((n) => n.store.id)).toEqual(["Dan's Thrift Shop", 'Gamespot'])
    const far = fakeMap({ "Origin|Dan's Thrift Shop": 60, 'Origin|Gamespot': 1 })
    expect(nearbyStores(far, [high, low], at, open).map((n) => n.store.id)).toEqual(['Gamespot', "Dan's Thrift Shop"])
  })
})

describe('alternativesTo', () => {
  const closed = store("Vanessa's Craft Store", { category: 'Crafts', sells: ['yarn'] })

  it('alternative pin respects radius', () => {
    const bead = store('Bead Boutique', { category: 'Crafts' })
    const dan = store("Dan's Thrift Shop", { category: 'Crafts' })
    const near = fakeMap({ "Vanessa's Craft Store|Bead Boutique": 30, "Vanessa's Craft Store|Dan's Thrift Shop": 20 })
    expect(alternativesTo(near, [bead, dan], closed, open, 3, true, newPlacementSession())[0]).toMatchObject({ placement: 'paid', store: { id: 'Bead Boutique' } })
    const far = fakeMap({ "Vanessa's Craft Store|Bead Boutique": 200, "Vanessa's Craft Store|Dan's Thrift Shop": 20 })
    const out = alternativesTo(far, [bead, dan], closed, open, 3, true, newPlacementSession())
    expect(out.some((n) => n.placement === 'paid')).toBe(false)
    expect(out[0].store.id).toBe("Dan's Thrift Shop")
  })

  it('alternatives prefer the same category', () => {
    const sameCat = store('Paper and Stationary', { category: 'Crafts' })
    const sameItem = store('Soap Stop', { category: 'Beauty', sells: ['yarn'] })
    const nearUnrelated = store("Dan's Thrift Shop", { category: 'Clothing' })
    const map = fakeMap({
      "Vanessa's Craft Store|Paper and Stationary": 90,
      "Vanessa's Craft Store|Soap Stop": 120,
      "Vanessa's Craft Store|Dan's Thrift Shop": 5,
    })
    const ids = alternativesTo(map, [nearUnrelated, sameItem, sameCat], closed, open).map((n) => n.store.id)
    expect(ids.slice(0, 2).sort()).toEqual(['Paper and Stationary', 'Soap Stop'])
    expect(ids[2]).toBe("Dan's Thrift Shop")
  })
})
