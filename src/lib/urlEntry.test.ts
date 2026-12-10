import { describe, expect, it } from 'vitest'
import { urlEntrance } from './urlEntry'

const valid = ['south', 'north', 'east']

describe('urlEntrance', () => {
  it('accepts a configured entrance id', () => {
    expect(urlEntrance(valid, '?e=north&at=14:00&day=1')).toBe('north')
  })
  it('an unknown entrance id is ignored', () => {
    expect(urlEntrance(valid, '?e=roof')).toBeUndefined()
    expect(urlEntrance(valid, '?e=')).toBeUndefined()
    expect(urlEntrance(valid, '')).toBeUndefined()
  })
  it('is case-sensitive and ignores prototype-style names', () => {
    expect(urlEntrance(valid, '?e=North')).toBeUndefined()
    expect(urlEntrance(valid, '?e=constructor')).toBeUndefined()
  })
  it('urlEntry: an old-venue entry id is ignored', () => {
    const commons = ['north-entrance', 'east-entrance', 'transit-plaza', 'p1-a', 'p1-b']
    expect(urlEntrance(commons, '?e=south')).toBeUndefined()
    expect(urlEntrance(commons, '?e=north')).toBeUndefined()
    expect(urlEntrance(commons, '?e=p1-b')).toBe('p1-b')
  })
})
