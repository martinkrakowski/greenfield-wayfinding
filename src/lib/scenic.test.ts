import { describe, expect, it } from 'vitest'
import type { Door } from '@mappedin/mappedin-js'
import { fakeMap, store } from '../test/fakes'
import { MIN_SCENIC_EXTRA_M, pickScenic, scenicLabel, withinScenicCap } from './scenic'
import { joinLegs, type Step } from './steps'

const origin = { id: 'O' } as unknown as Door
const dest = store('Grocery Store')
const bead = store('Bead Boutique') // quiet: high need
const gamespot = store('Gamespot') // busy: not high need
const walk = 1.2
const ids = ['Bead Boutique', 'Gamespot']
// direct O -> Grocery is 100 m; at 1.2 m/s the 60 s cap is 72 m
const direct = { 'O|Grocery Store': 100 }

describe('scenic route', () => {
  it('scenic route not offered above the cap', () => {
    // 60 + 60 - 100 = 20 m extra: under the cap, offered
    const near = fakeMap({ ...direct, 'O|Bead Boutique': 60, 'Bead Boutique|Grocery Store': 60 })
    expect(pickScenic(near, [bead, dest], origin, dest, walk, ids)).toMatchObject({ via: { id: 'Bead Boutique' }, extraM: 20 })
    // 100 + 100 - 100 = 100 m extra, about 83 s: over the cap, not offered
    const far = fakeMap({ ...direct, 'O|Bead Boutique': 100, 'Bead Boutique|Grocery Store': 100 })
    expect(pickScenic(far, [bead, dest], origin, dest, walk, ids)).toBeUndefined()
  })

  it('the cap is inclusive, and a custom cap applies', () => {
    expect(withinScenicCap(72, walk, 60)).toBe(true)
    expect(withinScenicCap(73, walk, 60)).toBe(false)
    expect(withinScenicCap(Number.NaN, walk, 60)).toBe(false)
    const map = fakeMap({ ...direct, 'O|Bead Boutique': 60, 'Bead Boutique|Grocery Store': 60 })
    expect(pickScenic(map, [bead], origin, dest, walk, ids, 10)).toBeUndefined()
  })

  it('only quiet corridor stores qualify, never the destination, and a negligible detour is not scenic', () => {
    const map = fakeMap({ ...direct, 'O|Gamespot': 60, 'Gamespot|Grocery Store': 60, 'O|Bead Boutique': 52, 'Bead Boutique|Grocery Store': 52 })
    expect(pickScenic(map, [gamespot], origin, dest, walk, ids)).toBeUndefined()
    expect(MIN_SCENIC_EXTRA_M).toBe(5)
    expect(pickScenic(map, [bead], origin, dest, walk, ids)).toBeUndefined() // 4 m extra
    expect(pickScenic(map, [bead, dest], origin, bead, walk, ids)).toBeUndefined()
    expect(pickScenic(map, [bead], origin, dest, walk, [])).toBeUndefined()
  })

  it('picks the corridor that adds the least time, and skips an unmeasurable one', () => {
    const lyn = store("Lyn's Bakery")
    const map = fakeMap({ ...direct, 'O|Bead Boutique': 70, 'Bead Boutique|Grocery Store': 60, "O|Lyn's Bakery": 55, "Lyn's Bakery|Grocery Store": 55 })
    expect(pickScenic(map, [bead, lyn], origin, dest, walk, [bead.id, lyn.id])?.via.id).toBe("Lyn's Bakery")
    expect(pickScenic(fakeMap({ ...direct }), [bead], origin, dest, walk, ids)).toBeUndefined()
    expect(pickScenic(fakeMap({}), [bead], origin, dest, walk, ids)).toBeUndefined()
  })

  it('labels the extra time', () => {
    expect(scenicLabel(72, walk)).toBe('Scenic route, +1 min')
    expect(scenicLabel(36, walk)).toBe('Scenic route, +30 sec')
  })

  it('the joined steps name the quiet store passed', () => {
    const at = { latitude: 0, longitude: 0 } as unknown as Step['coordinate']
    const first: Step[] = [
      { kind: 'start', text: 'Leave the car', distance: 0, coordinate: at },
      { kind: 'arrive', text: 'Walk past Bead Boutique', distance: 40, coordinate: at },
    ]
    const second: Step[] = [
      { kind: 'start', text: 'Leave the car', distance: 0, coordinate: at },
      { kind: 'arrive', text: 'Grocery Store is ahead of you', distance: 30, coordinate: at },
    ]
    const joined = joinLegs(first, second)
    expect(joined.map((s) => s.text)).toEqual(['Leave the car', 'Walk past Bead Boutique', 'Grocery Store is ahead of you'])
    expect(joined.map((s) => s.kind)).toEqual(['start', 'straight', 'arrive'])
  })
})
