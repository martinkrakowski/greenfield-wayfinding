import { describe, expect, it } from 'vitest'
import { levelNames } from './levelNames'

const level = (id: string, ordinal: number, shortName: string) => ({ id, ordinal, name: shortName, shortName })

describe('levelNames', () => {
  it('level chips: a venue with several levels names each by its short name', () => {
    const names = levelNames([level('a', -1, 'P1'), level('b', 0, 'L1')])
    expect([...(names ?? [])]).toEqual([['a', 'P1'], ['b', 'L1']])
  })

  it('level chips: a one-level venue draws none', () => {
    expect(levelNames([level('main', 0, 'M')])).toBeUndefined()
  })
})
