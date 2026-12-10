import { describe, expect, it, vi } from 'vitest'
import { fakeSource, store } from '../test/fakes'

vi.mock('../config/promotions', async (orig) => {
  const real = await orig<typeof import('../config/promotions')>()
  // Make a high-tier anchor "sponsored" so the tier rule can be exercised (real data sponsors only quiet stores).
  return { ...real, promoFor: (n: string) => (n === 'Iron Grocery' ? { sponsored: true } : real.promoFor(n)) }
})

const { alternativesTo, nearbyStores, nearestRestroom } = await import('./here')
const { arrivalLine, backLabel, groupEntries, headBackLabel, startLine } = await import('./entryWording')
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

describe('entry wording', () => {
  const entrance = (entry?: 'entrance' | 'transit' | 'parking') => ({ kind: 'entrance' as const, label: 'Somewhere', place: 'x', entry })
  const destination = (entry?: 'entrance' | 'transit' | 'parking') => store('Somewhere', { kind: 'parking', entry })

  it('here: start and arrival wording follow the entry kind', () => {
    expect(startLine(entrance('entrance'))).toBe('Enter from Somewhere')
    expect(startLine(entrance('transit'))).toBe('Enter from Somewhere')
    expect(startLine(entrance('parking'))).toBe('Start from Somewhere')
    expect(startLine({ kind: 'store', label: 'Cocoa Cart', store: store('Cocoa Cart') })).toBe('Leave Cocoa Cart')
    expect(arrivalLine(destination('entrance'))).toBe('Exit at Somewhere')
    expect(arrivalLine(destination('transit'))).toBe('Exit at Somewhere')
    expect(arrivalLine(destination('parking'))).toBe('Back at Somewhere')
    expect(arrivalLine(store('Iron Grocery'))).toBe('Iron Grocery is ahead of you')
  })

  it('here: an entry with no kind keeps the single-level wording', () => {
    expect(startLine(entrance())).toBe('Enter the mall from Somewhere')
    expect(arrivalLine(destination())).toBe('Exit to Somewhere')
    expect(backLabel(undefined, 'South Parking')).toBe('Back to my car')
  })

  it('here: the transit stop is not a car', () => {
    expect(backLabel('transit', 'Transit Plaza')).toBe('Back to Transit Plaza')
    expect(headBackLabel('transit', 'Transit Plaza')).toBe('Head back to Transit Plaza')
    expect(backLabel('parking', 'Parking P1-A')).toBe('Back to my car')
    expect(headBackLabel('entrance', 'North Entrance')).toBe('Head back to my car')
  })

  it('here: pickers group entries as Entrances and Parking', () => {
    const entry = (id: string, kind?: 'entrance' | 'transit' | 'parking') => ({ id, label: id, detail: '', placeId: id, kind })
    const groups = groupEntries([entry('n', 'entrance'), entry('t', 'transit'), entry('p', 'parking')])
    expect(groups.map((g) => [g.label, g.entries.map((e) => e.id)])).toEqual([['Entrances', ['n', 't']], ['Parking', ['p']]])
    expect(groupEntries([entry('a'), entry('b')])).toEqual([{ entries: [entry('a'), entry('b')] }])
  })
})

describe('restrooms and step-free distances', () => {
  const walkTo = (distanceM: number, transferS = 0, levelChanges = 0) => ({ distanceM, transferS, levelChanges })

  it('here: the nearest restroom prefers the same level over a shorter walk a floor away', () => {
    const base = fakeSource({ 'Origin|upstairs': walkTo(30, 60, 1), 'Origin|sameFloor': walkTo(80) })
    const map = { ...base, restrooms: () => ['upstairs', 'sameFloor'] }
    const found = nearestRestroom(map, 'Origin')
    expect(found?.store.target).toBe('sameFloor')
    expect(found?.walk).toEqual(walkTo(80))
  })

  it('nearby: with step-free on, distances use the step-free walk', () => {
    const at = store('Origin')
    const a = store('Alder Beads')
    const b = store('Fir Thrift')
    const map = fakeSource({ 'Origin|Alder Beads': 20, 'Origin|Fir Thrift': 60 }, { 'Origin|Alder Beads': 120, 'Origin|Fir Thrift': 70 })
    expect(nearbyStores(map, [a, b], at, open).map((n) => [n.store.id, n.distance])).toEqual([['Alder Beads', 20], ['Fir Thrift', 60]])
    const stepFree = nearbyStores(map, [a, b], at, open, 4, false, undefined, true)
    expect(stepFree.map((n) => [n.store.id, n.distance])).toEqual([['Fir Thrift', 70], ['Alder Beads', 120]])
    expect(stepFree[0]?.walk?.distanceM).toBe(70)
  })

  it('nearby: a store with no step-free walk is not offered on a step-free walk', () => {
    const at = store('Origin')
    const a = store('Alder Beads')
    const map = fakeSource({ 'Origin|Alder Beads': 20 }, {})
    expect(nearbyStores(map, [a], at, open, 4, false, undefined, true)).toEqual([])
  })
})
