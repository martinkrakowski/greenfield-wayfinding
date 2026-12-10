import { describe, expect, it } from 'vitest'
import { store } from '../test/fakes'
import { leftOutNotice, planOnDevice } from './planner'

const mon14 = new Date('2026-01-12T19:00:00Z') // Monday 2 pm mall time
const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf']

describe('planOnDevice', () => {
  it('planner reports dropped stops', () => {
    const stores = names.map((n) => store(n))
    const r = planOnDevice(names.join(', '), stores, mon14)
    expect(r.stops).toHaveLength(5)
    expect(r.dropped).toEqual(['foxtrot (5-stop limit)', 'golf (5-stop limit)'])
    expect(leftOutNotice(r.dropped)).toBe('Left out: foxtrot (5-stop limit), golf (5-stop limit)')

    // A store that is closed now is reported, not silently skipped.
    const closed = planOnDevice('Vanessa', [store("Vanessa's Craft Store")], mon14)
    expect(closed.stops).toHaveLength(0)
    expect(closed.dropped).toEqual(['vanessa (closed)'])
    expect(planOnDevice('Alpha', stores, mon14).dropped).toEqual([])
  })
})
