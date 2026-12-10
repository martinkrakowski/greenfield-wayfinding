import type { Space } from '@mappedin/mappedin-js'
import { describe, expect, it } from 'vitest'
import { fakeMap, store } from '../test/fakes'
import { buildLoop } from './loop'
import { MAX_STOPS } from './plan'

const origin = store('Origin').space as Space
const LOW = ['Bead Boutique', 'Soap Stop', 'Paper and Stationary', "Vanessa's Craft Store", 'Confectionary Goods', "Dan's Thrift Shop", "Lyn's Bakery", 'The Korean BBQ Corner']
const stores = LOW.map((n) => store(n))
// Each shop is 10 m further out than the last; shops are 10 m apart in a line.
const table: Record<string, number> = {}
LOW.forEach((a, i) => {
  table[`Origin|${a}`] = 10 * (i + 1)
  LOW.forEach((b, j) => {
    if (j > i) table[`${a}|${b}`] = 10 * (j - i)
  })
})
const map = fakeMap(table)
const open = () => true

describe('buildLoop', () => {
  it('excludes the current store', () => {
    const loop = buildLoop(map, stores, origin, open, 10_000, undefined, { exclude: 'Bead Boutique' })
    expect(loop.stops.map((s) => s.id)).not.toContain('Bead Boutique')
    expect(loop.stops[0].id).toBe('Soap Stop')
  })

  it('respects the budget including the return', () => {
    // Back to the origin costs the same as the way out, so the loop must stay under budget in total.
    const ret = origin
    const loop = buildLoop(map, stores, origin, open, 60, ret)
    expect(loop.stops.length).toBeGreaterThan(1)
    expect(loop.walkM).toBeLessThanOrEqual(60)
    const noReturn = buildLoop(map, stores, origin, open, 60)
    expect(loop.stops.length).toBeLessThan(noReturn.stops.length)
  })

  it('different seeds give different first stops', () => {
    const firsts = [0, 1, 2].map((seed) => buildLoop(map, stores, origin, open, 10_000, undefined, { seed }).stops[0].id)
    expect(new Set(firsts).size).toBe(3)
    expect(firsts[0]).toBe('Bead Boutique')
  })

  it('never exceeds MAX_STOPS', () => {
    const loop = buildLoop(map, stores, origin, open, 1_000_000)
    expect(loop.stops.length).toBe(MAX_STOPS)
    expect(stores.length).toBeGreaterThan(MAX_STOPS)
  })
})

describe('buildLoop rotation', () => {
  it('an under-exposed tenant is chosen first among equal scores', () => {
    const exposure = { 'Bead Boutique': 5, 'Soap Stop': 3 }
    const first = buildLoop(map, stores, origin, open, 10_000, undefined, { exposure }).stops[0]
    expect(first.id).toBe('Paper and Stationary')
    // Without the exposure the nearest shop is first again.
    expect(buildLoop(map, stores, origin, open, 10_000).stops[0].id).toBe('Bead Boutique')
  })

  it('exposure outweighs the day seed, and equal exposure leaves the seed rotation alone', () => {
    const exposure = { 'Bead Boutique': 1, 'Soap Stop': 1, 'Paper and Stationary': 1 }
    expect(buildLoop(map, stores, origin, open, 10_000, undefined, { seed: 1, exposure }).stops[0].id).toBe('Soap Stop')
    const skewed = { 'Bead Boutique': 2 }
    expect(buildLoop(map, stores, origin, open, 10_000, undefined, { seed: 0, exposure: skewed }).stops[0].id).toBe('Soap Stop')
  })
})
