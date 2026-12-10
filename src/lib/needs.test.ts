import { afterEach, describe, expect, it } from 'vitest'
import { store } from '../test/fakes'
import { NEED_THRESHOLD, needScore, setLiveNeeds } from '../config/traffic'
import { discoverStores, type ListContext } from './discover'
import { nearbyStores } from './here'
import { buildLoop } from './loop'
import { loadLiveNeeds } from './needs'
import { fakeSource } from '../test/fakes'
import { pack } from '../config/pack'

const ctx: ListContext = { query: '', group: 'All', hoursOn: false, now: new Date('2026-01-15T17:00:00Z') }
const bead = store('Alder Beads') // bundled tier: low
const gamespot = store('Jade Games') // bundled tier: high

const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

afterEach(() => setLiveNeeds({}))

describe('live need scores', () => {
  it('a missing input falls back to the bundled tier', () => {
    // No live entry for either store: the bundled records decide (low = 0.9, high = 0.1).
    expect(needScore(bead)).toBeGreaterThanOrEqual(NEED_THRESHOLD)
    expect(needScore(gamespot)).toBeLessThan(NEED_THRESHOLD)
    setLiveNeeds({ other: 0.5 })
    expect(needScore(bead)).toBeGreaterThanOrEqual(NEED_THRESHOLD)
    // A store absent from the bundled file too counts as medium.
    expect(needScore(store('Not In The File'))).toBe(0.5)
  })

  it('a recovered store drops out of Discover', () => {
    expect(discoverStores([bead], ctx).map((s) => s.id)).toEqual(['Alder Beads'])
    setLiveNeeds({ 'Alder Beads': 0.2 })
    expect(discoverStores([bead], ctx)).toEqual([])
    // ...and the loop, which uses the same eligibility.
    const map = fakeSource({ 'Origin|Alder Beads': 10 })
    expect(buildLoop(map, [bead], store('Origin').target, () => true, 500).stops).toEqual([])
  })

  it('a rising score brings a busy store into Discover', () => {
    expect(discoverStores([gamespot], ctx)).toEqual([])
    setLiveNeeds({ 'Jade Games': 0.95 })
    expect(discoverStores([gamespot], ctx).map((s) => s.id)).toEqual(['Jade Games'])
  })

  it('nearby ranks by distance plus (1 - score) * K', () => {
    const map = fakeSource({ 'Origin|Alder Beads': 30, 'Origin|Jade Games': 5 })
    const ids = () => nearbyStores(map, [bead, gamespot], store('Origin'), () => true).map((n) => n.store.id)
    expect(ids()).toEqual(['Alder Beads', 'Jade Games'])
    setLiveNeeds({ 'Alder Beads': 0.1 })
    expect(ids()).toEqual(['Jade Games', 'Alder Beads'])
  })

  it('every venue-pack tier score sits on the same side of the threshold as its tier', () => {
    for (const r of pack.tenants) expect(r.need.score >= NEED_THRESHOLD).toBe(r.need.tier === 'low')
  })
})

describe('loadLiveNeeds', () => {
  it('installs valid scores and ignores bad ones', async () => {
    const ok = await loadLiveNeeds(() => json({ needs: { a: { score: 0.8 }, b: { score: 7 }, c: { score: 'x' } } }), 'm1')
    expect(ok).toBe(true)
    expect(needScore(store('a'))).toBe(0.8)
    expect(needScore(store('b'))).toBe(0.5)
  })

  it('keeps the bundled scores on any failure', async () => {
    expect(await loadLiveNeeds(() => json({ code: 'unavailable' }, 503), 'm1')).toBe(false)
    expect(await loadLiveNeeds(() => json({ nope: 1 }), 'm1')).toBe(false)
    expect(await loadLiveNeeds(() => Promise.reject(new Error('offline')), 'm1')).toBe(false)
    expect(needScore(bead)).toBeGreaterThanOrEqual(NEED_THRESHOLD)
  })
})
