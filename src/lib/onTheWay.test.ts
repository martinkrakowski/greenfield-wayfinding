import { describe, expect, it } from 'vitest'
import { fakeSource, store } from '../test/fakes'
import type { Trip } from './plan'
import { MAX_DETOUR_M, canAddStop, findOnTheWay, formatDetour, onTheWayCandidates, withDetourStop } from './onTheWay'

const origin = 'O'
const open = () => true
const dest = store('Iron Grocery')
const bead = store('Alder Beads') // low tier: high need
const soap = store('Birch Soap')

// direct O->Grocery is 100 m
const direct = { 'O|Iron Grocery': 100 }

describe('onTheWay', () => {
  it('suggests the least-detour store under the max', () => {
    const map = fakeSource({ ...direct, 'O|Alder Beads': 60, 'Alder Beads|Iron Grocery': 60, 'O|Birch Soap': 50, 'Birch Soap|Iron Grocery': 55 })
    expect(findOnTheWay(map, [bead, soap, dest], origin, dest, open)).toMatchObject({ store: { id: 'Birch Soap' }, detour: 5 })
  })

  it('no suggestion over the max detour', () => {
    const map = fakeSource({ ...direct, 'O|Alder Beads': 80, 'Alder Beads|Iron Grocery': 80 })
    expect(findOnTheWay(map, [bead], origin, dest, open)).toBeUndefined()
    const edge = fakeSource({ ...direct, 'O|Alder Beads': 70, 'Alder Beads|Iron Grocery': 70 })
    expect(MAX_DETOUR_M).toBe(40)
    expect(findOnTheWay(edge, [bead], origin, dest, open)?.detour).toBe(40)
  })

  it('never suggests a closed store', () => {
    const map = fakeSource({ ...direct, 'O|Alder Beads': 50, 'Alder Beads|Iron Grocery': 50 })
    expect(findOnTheWay(map, [bead], origin, dest, (s) => s.id !== bead.id)).toBeUndefined()
  })

  it('never suggests the destination', () => {
    const lowDest = store("Gum Bakery")
    const map = fakeSource({ 'O|Gum Bakery': 100 })
    expect(findOnTheWay(map, [lowDest], origin, lowDest, open)).toBeUndefined()
  })

  it('skips excluded, unmeasurable and not-high-need stores', () => {
    const map = fakeSource({ ...direct, 'O|Alder Beads': 50, 'Alder Beads|Iron Grocery': 50, 'O|Jade Games': 50, 'Jade Games|Iron Grocery': 50 })
    const gamespot = store('Jade Games') // high traffic: not high need
    expect(onTheWayCandidates(map, [gamespot, soap], origin, dest, open)).toEqual([]) // soap unmeasurable
    expect(onTheWayCandidates(map, [bead], origin, dest, open, new Set([bead.id]))).toEqual([])
  })

  it('onTheWay: a candidate with no step-free walk on either leg is skipped', () => {
    const stepFreeOnlySoap = { ...direct, 'O|Birch Soap': 50, 'Birch Soap|Iron Grocery': 55 }
    const both = { ...stepFreeOnlySoap, 'O|Alder Beads': 55, 'Alder Beads|Iron Grocery': 50 }
    const map = fakeSource(both, stepFreeOnlySoap)
    const cands = (stepFree: boolean) => onTheWayCandidates(map, [bead, soap], origin, dest, open, new Set(), MAX_DETOUR_M, stepFree).map((c) => c.store.id)
    expect(cands(false)).toEqual(['Alder Beads', 'Birch Soap'])
    expect(cands(true)).toEqual(['Birch Soap'])
    // One leg missing is as good as both: the second leg of Alder Beads has no step-free walk.
    const half = fakeSource(both, { ...direct, 'O|Alder Beads': 55 })
    expect(onTheWayCandidates(half, [bead], origin, dest, open, new Set(), MAX_DETOUR_M, true)).toEqual([])
  })

  it('formats the detour', () => {
    expect(formatDetour(40, 1)).toBe('40 seconds')
    expect(formatDetour(200, 1)).toBe('3 min')
  })

  const trip: Trip = { id: 't', at: 1, text: 'x', source: 'device', home: true, status: 'active', stops: [{ id: 'A', need: 'a', done: true }, { id: 'Iron Grocery', need: 'g', done: false }] }
  it('adds the detour before the destination on a trip, else makes a new trip', () => {
    expect(withDetourStop(trip, bead, dest, { id: 'n', at: 2, home: false }).stops.map((s) => s.id)).toEqual(['A', 'Alder Beads', 'Iron Grocery'])
    const t = withDetourStop(undefined, bead, dest, { id: 'n', at: 2, home: true })
    expect(t).toMatchObject({ id: 'n', home: true, status: 'active' })
    expect(t.stops.map((s) => s.id)).toEqual(['Alder Beads', 'Iron Grocery'])
  })

  it('does not add past the stop cap', () => {
    const full = { ...trip, stops: Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, need: 'n', done: false })) }
    expect(canAddStop(full)).toBe(false)
    expect(canAddStop(trip)).toBe(true)
    expect(canAddStop(undefined)).toBe(true)
  })
})
