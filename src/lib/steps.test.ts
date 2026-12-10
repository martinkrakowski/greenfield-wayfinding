import { describe, expect, it } from 'vitest'
import type { MapPoint, RawStep, WalkRoute } from '../map/types'
import { store } from '../test/fakes'
import type { Here } from './here'
import { createWayfindSource } from '../map/wayfind/source'
import { loadCommons } from '../venue/commons'
import { tenantExtras } from '../venues/commons/pack'
import { formatWalk, formatWalkOf, routeSteps, viaConnectors } from './steps'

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

describe('multi-floor steps', () => {
  const commons = createWayfindSource(loadCommons(), { extras: tenantExtras })
  const guest = store('Guest Services', { id: 'occ-guest-services', target: 'occ-guest-services', levelId: 'level-l1' })
  const parking: Here = { kind: 'entrance', label: 'Parking P1-A', place: 'sp-p1-a', entry: 'parking' }

  async function stepFreeSteps(destination: string, selected: typeof guest) {
    const answer = await commons.route({ origin: 'sp-p1-a', destination, stepFree: true })
    if (!answer.ok) throw new Error('no route')
    return { route: answer.route, steps: routeSteps(answer.route, selected, parking, undefined, commons.levels) }
  }

  it('steps: an elevator step names the connector and the level', async () => {
    const { steps } = await stepFreeSteps('occ-guest-services', guest)
    const lift = steps.find((s) => s.kind === 'elevator')
    expect(lift?.text).toBe('Take the Atrium Elevator to Ground Level (L1)')
  })

  it('steps: a route from P1 to L2 by one elevator has one level-change step', async () => {
    const { route, steps } = await stepFreeSteps('occ-guest-services', guest)
    expect(steps.filter((s) => ['elevator', 'escalator', 'stairs'].includes(s.kind))).toHaveLength(1)
    expect(route.levelIds).toEqual(['level-p1', 'level-l1'])
    expect(viaConnectors(route)).toEqual(['Atrium Elevator'])
    expect(steps[0]?.text).toBe('Start from Parking P1-A')
  })

  it('steps: a step-free route to the upper level takes only elevators, and the way is listed once each', async () => {
    const upper = store('Larkspur', { id: 'occ-larkspur-hale', target: 'occ-larkspur-hale', levelId: 'level-l2' })
    const { route, steps } = await stepFreeSteps('occ-larkspur-hale', upper)
    const changes = steps.filter((s) => s.kind !== 'start' && s.kind !== 'arrive' && s.text.startsWith('Take the'))
    expect(changes.map((s) => s.kind)).toEqual(['elevator', 'elevator'])
    expect(viaConnectors(route)).toEqual(['Atrium Elevator', 'East Elevator'])
    expect(changes[1]?.text).toBe('Take the East Elevator to Upper Level (L2)')
  })

  it('steps: a one-level venue keeps the plain connector wording', () => {
    const raw = { kind: 'level-change' as const, distanceM: 5, offsetM: 5, at: at, leg: 0, ref: 0, connector: { type: 'stairs' as const, toLevelId: 'main', direction: 'up' as const } }
    const route: WalkRoute = { distanceM: 5, transferS: 0, stepFree: false, levelIds: ['main'], legs: 1, native: undefined, steps: [raw] }
    expect(routeSteps(route, dest, here)[0]?.text).toBe('Take the stairs up')
  })

  it('walk time: transfer seconds are added to walking time at the chosen pace', () => {
    expect(formatWalk(120, 1.2)).toBe('2 min')
    expect(formatWalk(120, 1.2, 80)).toBe('3 min')
    expect(formatWalk(120, 0.9, 80)).toBe('4 min')
    expect(formatWalkOf({ distanceM: 120, transferS: 80, levelChanges: 1 }, 1.2)).toBe('3 min')
  })
})
