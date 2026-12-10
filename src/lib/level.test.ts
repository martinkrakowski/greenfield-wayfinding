import { describe, expect, it } from 'vitest'
import { followedLevel, levelReducer, shownLevel, type LevelFollow, type LevelState } from './level'

const P1 = 'level-p1'
const L1 = 'level-l1'
const L2 = 'level-l2'
const at = (levelId: string) => ({ at: { position: [0, 0] as const, levelId } })
/** A route from P1 to L2: depart on P1, the lift at P1, arrive on L2. */
const STEPS = [at(P1), at(P1), at(L2)]
const IDLE: LevelFollow = { hereLevelId: L1, steps: [], activeStep: null, fallbackLevelId: L1 }

describe('level', () => {
  it('level: idle follows the visitor level', () => {
    expect(followedLevel(IDLE)).toBe(L1)
    expect(followedLevel({ ...IDLE, hereLevelId: P1 })).toBe(P1)
    expect(followedLevel({ ...IDLE, hereLevelId: undefined })).toBe(L1)
  })

  it('level: a selected store without a route shows the store level', () => {
    expect(followedLevel({ ...IDLE, selectedLevelId: L2 })).toBe(L2)
  })

  it('level: a new route shows its first level', () => {
    expect(followedLevel({ ...IDLE, selectedLevelId: L2, routeLevelIds: [P1, L1, L2], steps: STEPS })).toBe(P1)
  })

  it('level: a level-change step shows the level it starts on, the next step the new level', () => {
    const route = { ...IDLE, routeLevelIds: [P1, L2], steps: STEPS }
    expect(followedLevel({ ...route, activeStep: 1 })).toBe(P1)
    expect(followedLevel({ ...route, activeStep: 2 })).toBe(L2)
    expect(followedLevel({ ...route, activeStep: null })).toBe(P1)
  })

  it('level: a manual choice holds until the next follow event', () => {
    const none: LevelState = {}
    const chosen = levelReducer(none, { type: 'choose', levelId: L2 })
    expect(shownLevel(L1, chosen)).toBe(L2)
    expect(shownLevel(P1, chosen)).toBe(L2)
    const followed = levelReducer(chosen, { type: 'follow' })
    expect(shownLevel(P1, followed)).toBe(P1)
    expect(levelReducer(none, { type: 'follow' })).toBe(none)
  })
})
