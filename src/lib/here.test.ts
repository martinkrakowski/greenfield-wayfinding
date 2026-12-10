import { describe, expect, it, vi } from 'vitest'
import { fakeSource, store } from '../test/fakes'

vi.mock('../config/promotions', async (orig) => {
  const real = await orig<typeof import('../config/promotions')>()
  // Make a high-tier anchor "sponsored" so the tier rule can be exercised (real data sponsors only quiet stores).
  return { ...real, promoFor: (n: string) => (n === 'Iron Grocery' ? { sponsored: true } : real.promoFor(n)) }
})

const { alternativesTo, nearbyStores } = await import('./here')
const { NEED_PENALTY_K } = await import('../config/traffic')
const { newPlacementSession } = await import('./placements')
const open = () => true

describe('nearbyStores', () => {
  const at = store('Origin')
  it('nearby excludes closed stores', () => {
    const vanessa = store("Dune Crafts")
    const bakery = store("Gum Bakery")
    const map = fakeSource({ "Origin|Dune Crafts": 5, "Origin|Gum Bakery": 50 })
    const out = nearbyStores(map, [vanessa, bakery], at, (s) => s.id !== vanessa.id)
    expect(out.map((n) => n.store.id)).toEqual(["Gum Bakery"])
  })

  it('sponsored pin requires low tier', () => {
    const grocery = store('Iron Grocery') // high tier, sponsored by the mock
    const dan = store("Fir Thrift") // low tier, not sponsored
    const map = fakeSource({ 'Origin|Iron Grocery': 10, "Origin|Fir Thrift": 30 })
    expect(nearbyStores(map, [grocery, dan], at, open, 4, true, newPlacementSession()).some((n) => n.placement === 'paid')).toBe(false)
    const bead = store('Alder Beads') // low tier and sponsored
    const map2 = fakeSource({ 'Origin|Iron Grocery': 10, "Origin|Fir Thrift": 20, 'Origin|Alder Beads': 50 })
    const out = nearbyStores(map2, [grocery, dan, bead], at, open, 4, true, newPlacementSession())
    expect(out[0]).toMatchObject({ placement: 'paid', store: { id: 'Alder Beads' } })
  })

  it('a low store within 40 m outranks a high store next door', () => {
    expect(NEED_PENALTY_K * (1 - 0.1)).toBeGreaterThan(40)
    const low = store("Fir Thrift")
    const high = store('Jade Games')
    const map = fakeSource({ "Origin|Fir Thrift": 39, 'Origin|Jade Games': 1 })
    expect(nearbyStores(map, [high, low], at, open).map((n) => n.store.id)).toEqual(["Fir Thrift", 'Jade Games'])
    const far = fakeSource({ "Origin|Fir Thrift": 60, 'Origin|Jade Games': 1 })
    expect(nearbyStores(far, [high, low], at, open).map((n) => n.store.id)).toEqual(['Jade Games', "Fir Thrift"])
  })
})

describe('alternativesTo', () => {
  const closed = store("Dune Crafts", { category: 'Crafts', sells: ['yarn'] })

  it('alternative pin respects radius', () => {
    const bead = store('Alder Beads', { category: 'Crafts' })
    const dan = store("Fir Thrift", { category: 'Crafts' })
    const near = fakeSource({ "Dune Crafts|Alder Beads": 30, "Dune Crafts|Fir Thrift": 20 })
    expect(alternativesTo(near, [bead, dan], closed, open, 3, true, newPlacementSession())[0]).toMatchObject({ placement: 'paid', store: { id: 'Alder Beads' } })
    const far = fakeSource({ "Dune Crafts|Alder Beads": 200, "Dune Crafts|Fir Thrift": 20 })
    const out = alternativesTo(far, [bead, dan], closed, open, 3, true, newPlacementSession())
    expect(out.some((n) => n.placement === 'paid')).toBe(false)
    expect(out[0].store.id).toBe("Fir Thrift")
  })

  it('alternatives prefer the same category', () => {
    const sameCat = store('Cedar Paper', { category: 'Crafts' })
    const sameItem = store('Birch Soap', { category: 'Beauty', sells: ['yarn'] })
    const nearUnrelated = store("Fir Thrift", { category: 'Clothing' })
    const map = fakeSource({
      "Dune Crafts|Cedar Paper": 90,
      "Dune Crafts|Birch Soap": 120,
      "Dune Crafts|Fir Thrift": 5,
    })
    const ids = alternativesTo(map, [nearUnrelated, sameItem, sameCat], closed, open).map((n) => n.store.id)
    expect(ids.slice(0, 2).sort()).toEqual(['Birch Soap', 'Cedar Paper'])
    expect(ids[2]).toBe("Fir Thrift")
  })
})
