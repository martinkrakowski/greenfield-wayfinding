import { createLocalRouter, localize, type LocalRouter, type Occupant, type Route, type RouteFailureReason, type RouteResult, type Venue } from '@wayfind-sdk/core'
import { categoryLabel, displayNameOf, groupOf, slugOf, tierOf, weekHoursOf, type TenantExtras } from '../../venues/commons/derive'
import type { LevelInfo, OccupantInfo, RouteAnswer, RouteFailure, RouteRequest, VenueSource, Walk, WalkRoute } from '../types'
import { routeToSteps } from './steps'

export type WayfindSourceOptions = {
  /** Hand-written description per occupant id. */
  extras?: TenantExtras
  /** A router to use in place of the local one over the venue (tests count its calls). */
  router?: LocalRouter
}

const SAME_PLACE: Walk = { distanceM: 0, transferS: 0, levelChanges: 0 }

function occupantInfo(venue: Venue, occupant: Occupant, extras: TenantExtras): OccupantInfo | undefined {
  const spaceId = occupant.spaceIds[0]
  const levelId = spaceId === undefined ? undefined : venue.space(spaceId)?.levelId
  if (spaceId === undefined || levelId === undefined) return undefined
  return {
    id: occupant.id,
    name: displayNameOf(occupant),
    categories: occupant.categories,
    description: extras[occupant.id]?.description ?? '',
    spaceId,
    levelId,
    tier: tierOf(occupant),
    hours: weekHoursOf(occupant),
    group: groupOf(occupant.categories),
    category: categoryLabel(occupant.categories),
    slug: slugOf(occupant.id),
    target: occupant.id,
  }
}

/** Every place a visitor can start from or walk to: occupants, restrooms, entrances and parking. */
function knownPlaces(venue: Venue, occupants: readonly OccupantInfo[], restroomIds: readonly string[]): string[] {
  const entrances = venue.openings.filter((o) => o.entrance).map((o) => o.id)
  const parking = venue.spaces.filter((s) => s.category === 'parking').map((s) => s.id)
  return [...occupants.map((o) => o.id), ...restroomIds, ...entrances, ...parking]
}

function transferOf(route: Route): number {
  let total = 0
  for (const leg of route.legs) for (const segment of leg.segments) total += segment.exitVia?.durationS ?? 0
  return total
}

function toWalkRoute(route: Route, venue: Venue): WalkRoute {
  return {
    distanceM: route.distanceM,
    transferS: transferOf(route),
    stepFree: route.stepFree,
    levelIds: route.levelIds,
    legs: route.legs.length,
    steps: routeToSteps(route, venue),
    native: route,
  }
}

const UNROUTABLE: readonly RouteFailureReason[] = ['unknown-endpoint', 'endpoint-not-routable']

function failureOf(result: Extract<RouteResult, { ok: false }>): RouteFailure {
  if (UNROUTABLE.includes(result.reason)) return result.endpoint === 'origin' ? 'no-origin' : 'failed'
  if (result.reason === 'no-accessible-route') return 'no-step-free'
  return result.reason === 'no-route' ? 'no-route' : 'failed'
}

/** The venue seam over the Greenfield Commons runtime: the SDK's local router answers every walk and route. */
export function createWayfindSource(venue: Venue, options: WayfindSourceOptions = {}): VenueSource {
  const router = options.router ?? createLocalRouter(venue)
  const extras = options.extras ?? {}
  const occupantList = venue.occupants.flatMap((o) => occupantInfo(venue, o, extras) ?? [])
  const restroomIds = venue.spaces.filter((s) => s.category === 'restroom').map((s) => s.id)
  const places = knownPlaces(venue, occupantList, restroomIds)
  const levels: LevelInfo[] = venue.levels.map((l) => ({ id: l.id, ordinal: l.ordinal, name: localize(l.name, ['en']) ?? l.shortName, shortName: l.shortName }))
  const walks = new Map<string, ReadonlyMap<string, Walk>>()

  /** One ranking from the origin against every known place, kept per (origin, step-free). */
  const walksFrom = (origin: string, stepFree: boolean): ReadonlyMap<string, Walk> => {
    const key = `${origin}|${stepFree}`
    const cached = walks.get(key)
    if (cached) return cached
    const ranked = router.rank(origin, places, { accessible: stepFree })
    const table = new Map(ranked.map((r) => [r.target, { distanceM: r.distanceM, transferS: r.transferS, levelChanges: r.levelChanges }]))
    walks.set(key, table)
    return table
  }

  return {
    id: venue.meta.id,
    name: localize(venue.meta.name, ['en']) ?? venue.meta.id,
    levels,
    defaultLevelId: venue.defaultLevelId,
    occupants: () => occupantList,
    restrooms: () => restroomIds,
    has: (placeId) => venue.get(placeId) !== undefined,
    pointOf: (placeId) => venue.pointOf(placeId),
    walk: (from, to, walkOptions) => {
      if (from === to) return venue.get(from) ? SAME_PLACE : undefined
      return walksFrom(from, walkOptions?.stepFree === true).get(to)
    },
    route: async (request: RouteRequest): Promise<RouteAnswer> => {
      const result = await router.route({
        origin: request.origin,
        destination: request.destination,
        via: request.via === undefined ? undefined : [request.via],
        accessible: request.stepFree,
      })
      return result.ok ? { ok: true, route: toWalkRoute(result.route, venue) } : { ok: false, reason: failureOf(result) }
    },
  }
}
