import { describe, expect, it } from 'vitest'
import { store } from '../test/fakes'
import { intentById } from '../config/intents'
import { discoverStores, type ListContext } from './discover'
import { mallDay } from './hours'

const quiet = ['Bead Boutique', 'Soap Stop', 'Paper and Stationary', "Dan's Thrift Shop", "Lyn's Bakery"].map((n) => store(n))
const ctx = (now: Date, over: Partial<ListContext> = {}): ListContext => ({ query: '', group: 'All', hoursOn: false, now, ...over })

describe('discoverStores', () => {
  it('rotation changes at mall midnight, not UTC midnight', () => {
    // Toronto is UTC-5 in January: 04:59Z is 23:59 on the 14th, 05:01Z is 00:01 on the 15th.
    const before = new Date('2026-01-15T04:59:00Z')
    const after = new Date('2026-01-15T05:01:00Z')
    const utcMidnight = new Date('2026-01-15T00:01:00Z')
    expect(mallDay(after) - mallDay(before)).toBe(1)
    expect(mallDay(utcMidnight)).toBe(mallDay(before))
    expect(discoverStores(quiet, ctx(utcMidnight)).map((s) => s.id)).toEqual(discoverStores(quiet, ctx(before)).map((s) => s.id))
    expect(discoverStores(quiet, ctx(after)).map((s) => s.id)).not.toEqual(discoverStores(quiet, ctx(before)).map((s) => s.id))
  })

  it('a closed store keeps its turn', () => {
    // 2026-01-12 is a Monday: Vanessa's Craft Store is closed, but the other shops are open at 2 pm.
    const now = new Date('2026-01-12T19:00:00Z') // 14:00 in Toronto
    const withVanessa = [...quiet, store("Vanessa's Craft Store")]
    const all = discoverStores(withVanessa, ctx(now)).map((s) => s.id)
    const open = discoverStores(withVanessa, ctx(now, { hoursOn: true })).map((s) => s.id)
    expect(all).toContain("Vanessa's Craft Store")
    expect(open).not.toContain("Vanessa's Craft Store")
    // Closing a store only removes it: everyone else keeps their relative order.
    expect(open).toEqual(all.filter((id) => id !== "Vanessa's Craft Store"))
  })

  it('leaves out stores the map cannot reach', () => {
    const now = new Date('2026-01-12T19:00:00Z')
    const out = discoverStores(quiet, ctx(now), undefined, (s) => (s.id === 'Soap Stop' ? Infinity : 10))
    expect(out.map((s) => s.id)).not.toContain('Soap Stop')
  })

  it('errand returns the minimal set', () => {
    // Monday 2 pm: Vanessa's is the nearest quiet store but is closed, so the one card is the nearest open one.
    const now = new Date('2026-01-12T19:00:00Z')
    const withVanessa = [...quiet, store("Vanessa's Craft Store")]
    const metres: Record<string, number> = { "Vanessa's Craft Store": 5, 'Soap Stop': 40, 'Bead Boutique': 90, "Lyn's Bakery": 120, "Dan's Thrift Shop": 200, 'Paper and Stationary': 300 }
    const errand = intentById('errand')
    const out = discoverStores(withVanessa, ctx(now, { hoursOn: true }), errand, (s) => metres[s.id])
    expect(out.map((s) => s.id)).toEqual(['Soap Stop'])
    // Browsing is unchanged: the whole open strip.
    expect(discoverStores(withVanessa, ctx(now, { hoursOn: true }), intentById('browse'), (s) => metres[s.id]).length).toBeGreaterThan(1)
  })
})
