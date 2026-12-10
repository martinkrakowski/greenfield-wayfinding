import { describe, expect, it } from 'vitest'
import { createLocalRouter, validateVenue, type Route, type RouteResult } from '@wayfind-sdk/core'
import { GREENFIELD_COMMONS_IDS as ids, greenfieldCommons } from '@wayfind-sdk/fixtures'
import { loadCommons } from './commons.ts'

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

interface GreenfieldExt {
  readonly greenfield?: { readonly traffic?: string; readonly hours?: Readonly<Record<string, unknown>> }
}

function okRoute(result: RouteResult): Route {
  if (!result.ok) throw new Error(`expected a route, got ${result.reason}: ${result.message}`)
  return result.route
}

function connectorTypes(route: Route): string[] {
  return route.legs.flatMap((leg) => leg.segments.flatMap((s) => (s.exitVia === undefined ? [] : [s.exitVia.type])))
}

describe('commons venue', () => {
  it('commons venue: parses with no validation issues', () => {
    expect(validateVenue(greenfieldCommons).issues).toEqual([])
    expect(loadCommons().occupants.length).toBeGreaterThan(0)
  })

  it('commons venue: loadCommons is memoised', () => {
    expect(loadCommons()).toBe(loadCommons())
  })

  it('commons venue: three levels P1, L1, L2 with ordinals -1, 0, 1', () => {
    expect(loadCommons().levels.map((l) => [l.shortName, l.ordinal])).toEqual([
      ['P1', -1],
      ['L1', 0],
      ['L2', 1],
    ])
  })

  it('commons venue: 62 occupants, each with ext.greenfield traffic and seven days of hours', () => {
    const { occupants } = loadCommons()
    expect(occupants).toHaveLength(62)
    for (const occupant of occupants) {
      const greenfield = (occupant.ext as GreenfieldExt | undefined)?.greenfield
      expect(['high', 'medium', 'low']).toContain(greenfield?.traffic)
      expect(Object.keys(greenfield?.hours ?? {}).sort()).toEqual([...DAYS].sort())
    }
  })

  it('commons venue: every edge has costFactor 1', () => {
    const { edges } = loadCommons()
    expect(edges.length).toBeGreaterThan(0)
    expect(edges.filter((edge) => edge.costFactor !== 1)).toEqual([])
  })

  it('commons venue: a route from North Entrance to the east anchor changes level; the step-free one uses only elevators', () => {
    const router = createLocalRouter(loadCommons())
    const request = { origin: ids.northEntrance, destination: ids.anchorEast }
    const fastest = okRoute(router.routeSync(request))
    expect(fastest.levelIds.length).toBeGreaterThan(1)
    const stepFree = okRoute(router.routeSync({ ...request, accessible: true }))
    expect(stepFree.stepFree).toBe(true)
    const types = connectorTypes(stepFree)
    expect(types.length).toBeGreaterThan(0)
    expect(types.every((type) => type === 'elevator')).toBe(true)
  })
})
