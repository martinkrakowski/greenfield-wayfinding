import { describe, expect, it } from 'vitest'
import { fakeSource, store } from '../test/fakes'
import { MIN_SCENIC_EXTRA_M, pickScenic, scenicLabel, withinScenicCap } from './scenic'

const origin = 'O'
const dest = store('Iron Grocery')
const bead = store('Alder Beads') // quiet: high need
const gamespot = store('Jade Games') // busy: not high need
const walk = 1.2
const ids = ['Alder Beads', 'Jade Games']
// direct O -> Grocery is 100 m; at 1.2 m/s the 60 s cap is 72 m
const direct = { 'O|Iron Grocery': 100 }

describe('scenic route', () => {
  it('scenic route not offered above the cap', () => {
    // 60 + 60 - 100 = 20 m extra: under the cap, offered
    const near = fakeSource({ ...direct, 'O|Alder Beads': 60, 'Alder Beads|Iron Grocery': 60 })
    expect(pickScenic(near, [bead, dest], origin, dest, walk, ids)).toMatchObject({ via: { id: 'Alder Beads' }, extraM: 20 })
    // 100 + 100 - 100 = 100 m extra, about 83 s: over the cap, not offered
    const far = fakeSource({ ...direct, 'O|Alder Beads': 100, 'Alder Beads|Iron Grocery': 100 })
    expect(pickScenic(far, [bead, dest], origin, dest, walk, ids)).toBeUndefined()
  })

  it('the cap is inclusive, and a custom cap applies', () => {
    expect(withinScenicCap(72, walk, 60)).toBe(true)
    expect(withinScenicCap(73, walk, 60)).toBe(false)
    expect(withinScenicCap(Number.NaN, walk, 60)).toBe(false)
    const map = fakeSource({ ...direct, 'O|Alder Beads': 60, 'Alder Beads|Iron Grocery': 60 })
    expect(pickScenic(map, [bead], origin, dest, walk, ids, 10)).toBeUndefined()
  })

  it('only quiet corridor stores qualify, never the destination, and a negligible detour is not scenic', () => {
    const map = fakeSource({ ...direct, 'O|Jade Games': 60, 'Jade Games|Iron Grocery': 60, 'O|Alder Beads': 52, 'Alder Beads|Iron Grocery': 52 })
    expect(pickScenic(map, [gamespot], origin, dest, walk, ids)).toBeUndefined()
    expect(MIN_SCENIC_EXTRA_M).toBe(5)
    expect(pickScenic(map, [bead], origin, dest, walk, ids)).toBeUndefined() // 4 m extra
    expect(pickScenic(map, [bead, dest], origin, bead, walk, ids)).toBeUndefined()
    expect(pickScenic(map, [bead], origin, dest, walk, [])).toBeUndefined()
  })

  it('picks the corridor that adds the least time, and skips an unmeasurable one', () => {
    const lyn = store("Gum Bakery")
    const map = fakeSource({ ...direct, 'O|Alder Beads': 70, 'Alder Beads|Iron Grocery': 60, "O|Gum Bakery": 55, "Gum Bakery|Iron Grocery": 55 })
    expect(pickScenic(map, [bead, lyn], origin, dest, walk, [bead.id, lyn.id])?.via.id).toBe("Gum Bakery")
    expect(pickScenic(fakeSource({ ...direct }), [bead], origin, dest, walk, ids)).toBeUndefined()
    expect(pickScenic(fakeSource({}), [bead], origin, dest, walk, ids)).toBeUndefined()
  })

  it('labels the extra time', () => {
    expect(scenicLabel(72, walk)).toBe('Scenic route, +1 min')
    expect(scenicLabel(36, walk)).toBe('Scenic route, +30 sec')
  })

  it('scenic: a corridor that adds a level change is not offered', () => {
    const flat = { ...direct, 'O|Alder Beads': 60, 'Alder Beads|Iron Grocery': 60 }
    const oneFloor = { distanceM: 60, transferS: 0, levelChanges: 1 }
    expect(pickScenic(fakeSource(flat), [bead], origin, dest, walk, ids)?.via.id).toBe('Alder Beads')
    // Direct stays on one floor, the waypoint is a floor away: out and back adds two changes.
    const detour = fakeSource({ ...flat, 'O|Alder Beads': oneFloor, 'Alder Beads|Iron Grocery': oneFloor })
    expect(pickScenic(detour, [bead], origin, dest, walk, ids)).toBeUndefined()
    // The direct route already changes floors once; a waypoint on the way adds none.
    const climb = { distanceM: 100, transferS: 0, levelChanges: 1 }
    const onTheClimb = fakeSource({ 'O|Iron Grocery': climb, 'O|Alder Beads': { distanceM: 60, transferS: 0, levelChanges: 1 }, 'Alder Beads|Iron Grocery': 60 })
    expect(pickScenic(onTheClimb, [bead], origin, dest, walk, ids)?.via.id).toBe('Alder Beads')
  })
})
