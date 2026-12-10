import { describe, expect, it } from 'vitest'
import type { MapPoint, RawStep, WalkRoute } from '../map/types'
import { store } from '../test/fakes'
import type { Here } from './here'
import { routeSteps } from './steps'

const at: MapPoint = { position: [0, 0], levelId: 'main' }
const raw = (over: Partial<RawStep>): RawStep => ({ kind: 'turn', distanceM: 10, offsetM: 0, at, leg: 0, ref: 0, ...over })
const here: Here = { kind: 'entrance', label: 'South Parking', place: 'door-1' }
const via = store('Alder Beads')
const dest = store('Iron Grocery')

describe('routeSteps', () => {
  it('routeSteps: an intermediate arrival becomes "Walk past" and the next depart is dropped', () => {
    const route: WalkRoute = {
      distanceM: 70,
      transferS: 0,
      stepFree: false,
      levelIds: ['main'],
      legs: 2,
      native: undefined,
      steps: [
        raw({ kind: 'depart', distanceM: 0, leg: 0 }),
        raw({ kind: 'turn', turn: 'left', landmark: 'Fir Thrift', distanceM: 20, leg: 0 }),
        raw({ kind: 'arrive', distanceM: 15, leg: 0 }),
        raw({ kind: 'depart', distanceM: 0, leg: 1 }),
        raw({ kind: 'turn', turn: 'right', distanceM: 25, leg: 1 }),
        raw({ kind: 'arrive', distanceM: 10, leg: 1 }),
      ],
    }
    const steps = routeSteps(route, dest, here, via)
    expect(steps.map((s) => s.text)).toEqual([
      'Enter the mall from South Parking',
      'Turn left at Fir Thrift',
      'Walk past Alder Beads',
      'Turn right',
      'Iron Grocery is ahead of you',
    ])
    expect(steps.map((s) => s.kind)).toEqual(['start', 'left', 'straight', 'right', 'arrive'])
    expect(steps.map((s) => s.distance)).toEqual([0, 20, 15, 25, 10])
  })

  it('says nothing without a route, a destination or a start', () => {
    expect(routeSteps(undefined, dest, here)).toEqual([])
  })
})
