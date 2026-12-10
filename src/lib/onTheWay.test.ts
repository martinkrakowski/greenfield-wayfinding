import { describe, expect, it } from 'vitest'
import { fakeMap, store } from '../test/fakes'
import type { Trip } from './plan'
import type { Door } from '@mappedin/mappedin-js'
import { MAX_DETOUR_M, canAddStop, findOnTheWay, firstWithPath, formatDetour, onTheWayCandidates, withDetourStop } from './onTheWay'

const origin = { id: 'O' } as unknown as Door
const open = () => true
const dest = store('Grocery Store')
const bead = store('Bead Boutique') // low tier: high need
const soap = store('Soap Stop')

// direct O->Grocery is 100 m
const direct = { 'O|Grocery Store': 100 }

describe('onTheWay', () => {
  it('suggests the least-detour store under the max', () => {
    const map = fakeMap({ ...direct, 'O|Bead Boutique': 60, 'Bead Boutique|Grocery Store': 60, 'O|Soap Stop': 50, 'Soap Stop|Grocery Store': 55 })
    expect(findOnTheWay(map, [bead, soap, dest], origin, dest, open)).toMatchObject({ store: { id: 'Soap Stop' }, detour: 5 })
  })

  it('no suggestion over the max detour', () => {
    const map = fakeMap({ ...direct, 'O|Bead Boutique': 80, 'Bead Boutique|Grocery Store': 80 })
    expect(findOnTheWay(map, [bead], origin, dest, open)).toBeUndefined()
    const edge = fakeMap({ ...direct, 'O|Bead Boutique': 70, 'Bead Boutique|Grocery Store': 70 })
    expect(MAX_DETOUR_M).toBe(40)
    expect(findOnTheWay(edge, [bead], origin, dest, open)?.detour).toBe(40)
  })

  it('never suggests a closed store', () => {
    const map = fakeMap({ ...direct, 'O|Bead Boutique': 50, 'Bead Boutique|Grocery Store': 50 })
    expect(findOnTheWay(map, [bead], origin, dest, (s) => s.id !== bead.id)).toBeUndefined()
  })

  it('never suggests the destination', () => {
    const lowDest = store("Lyn's Bakery")
    const map = fakeMap({ 'O|Lyn\'s Bakery': 100 })
    expect(findOnTheWay(map, [lowDest], origin, lowDest, open)).toBeUndefined()
  })

  it('skips excluded, unmeasurable and not-high-need stores', () => {
    const map = fakeMap({ ...direct, 'O|Bead Boutique': 50, 'Bead Boutique|Grocery Store': 50, 'O|Gamespot': 50, 'Gamespot|Grocery Store': 50 })
    const gamespot = store('Gamespot') // high traffic: not high need
    expect(onTheWayCandidates(map, [gamespot, soap], origin, dest, open)).toEqual([]) // soap unmeasurable
    expect(onTheWayCandidates(map, [bead], origin, dest, open, new Set([bead.id]))).toEqual([])
  })

  it('firstWithPath skips candidates without a step-free path', async () => {
    const cands = [{ store: bead, detour: 5 }, { store: soap, detour: 10 }]
    expect((await firstWithPath(cands, async (c) => c.store.id === 'Soap Stop'))?.store.id).toBe('Soap Stop')
    expect(await firstWithPath(cands, async () => false)).toBeUndefined()
    expect(await firstWithPath(cands, async () => { throw new Error('x') })).toBeUndefined()
  })

  it('formats the detour', () => {
    expect(formatDetour(40, 1)).toBe('40 seconds')
    expect(formatDetour(200, 1)).toBe('3 min')
  })

  const trip: Trip = { id: 't', at: 1, text: 'x', source: 'device', home: true, status: 'active', stops: [{ id: 'A', need: 'a', done: true }, { id: 'Grocery Store', need: 'g', done: false }] }
  it('adds the detour before the destination on a trip, else makes a new trip', () => {
    expect(withDetourStop(trip, bead, dest, { id: 'n', at: 2, home: false }).stops.map((s) => s.id)).toEqual(['A', 'Bead Boutique', 'Grocery Store'])
    const t = withDetourStop(undefined, bead, dest, { id: 'n', at: 2, home: true })
    expect(t).toMatchObject({ id: 'n', home: true, status: 'active' })
    expect(t.stops.map((s) => s.id)).toEqual(['Bead Boutique', 'Grocery Store'])
  })

  it('does not add past the stop cap', () => {
    const full = { ...trip, stops: Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, need: 'n', done: false })) }
    expect(canAddStop(full)).toBe(false)
    expect(canAddStop(trip)).toBe(true)
    expect(canAddStop(undefined)).toBe(true)
  })
})
