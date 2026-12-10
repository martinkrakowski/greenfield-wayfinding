import { describe, expect, it } from 'vitest'
import { venue } from '../config/venue'
import { fakeSource } from '../test/fakes'
import { distanceBetween } from './distance'

describe('distanceBetween', () => {
  it('distanceBetween: unreachable is Infinity', () => {
    expect(distanceBetween(fakeSource({}), 'A', 'B')).toBe(Infinity)
  })

  it('distanceBetween: transfer seconds count as metres at the venue walking speed', () => {
    const source = fakeSource({ 'A|B': { distanceM: 100, transferS: 30, levelChanges: 1 } })
    expect(distanceBetween(source, 'A', 'B')).toBeCloseTo(100 + 30 * venue.walkingSpeed)
    expect(distanceBetween(source, 'B', 'A')).toBeCloseTo(100 + 30 * venue.walkingSpeed)
  })

  it('a place is no distance from itself', () => {
    expect(distanceBetween(fakeSource({}), 'A', 'A')).toBe(0)
  })
})
