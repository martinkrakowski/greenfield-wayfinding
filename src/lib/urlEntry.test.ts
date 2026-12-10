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
})
