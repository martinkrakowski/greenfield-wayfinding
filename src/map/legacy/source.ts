import type { Directions, LocationProfile, MapData, Space } from '@mappedin/mappedin-js'
import { cleanName } from '../../lib/stores'
import type { LevelInfo, MapPoint, OccupantInfo, PlaceId, RawStep, RouteAnswer, RouteRequest, VenueSource, Walk, WalkRoute } from '../types'
import { foldLeg, landmarkSpaces } from './fold'
import { isSpace, MAIN_LEVEL, placeIndex, toPoint, type Place } from './places'

const RESTROOM = /restroom|washroom|toilet|bathroom/i

const LEVELS: readonly LevelInfo[] = [{ id: MAIN_LEVEL, ordinal: 0, name: 'Main level', shortName: 'Main' }]

/** The venue seam over the previous SDK's map data: one level, no transfer time. */
export function createLegacySource(mapData: MapData, id: string, name: string): VenueSource {
  const places = placeIndex(mapData)
  const occupantList = occupantsOf(mapData)
  const restroomIds = restroomsOf(mapData)

  const walk = (from: PlaceId, to: PlaceId): Walk | undefined => {
    const a = places.get(from)
    const b = places.get(to)
    if (!a || !b) return undefined
    const distanceM = mapData.getDistance(a, b)
    return distanceM === undefined ? undefined : { distanceM, transferS: 0, levelChanges: 0 }
  }

  return {
    id,
    name,
    levels: LEVELS,
    defaultLevelId: MAIN_LEVEL,
    occupants: () => occupantList,
    restrooms: () => restroomIds,
    has: (placeId) => places.has(placeId),
    pointOf: (placeId): MapPoint | undefined => {
      const place = places.get(placeId)
      return place ? toPoint(place.center) : undefined
    },
    walk,
    route: (request) => routeBetween(mapData, places, request),
  }
}

/** One occupant per location profile with a routable space and a name; duplicates by name keep the first. */
function occupantsOf(mapData: MapData): OccupantInfo[] {
  const seen = new Set<string>()
  const out: OccupantInfo[] = []
  for (const p of mapData.getByType('location-profile') as LocationProfile[]) {
    const space = p.spaces?.[0]
    if (!space || !p.name) continue
    const clean = cleanName(p.name)
    if (seen.has(clean)) continue
    seen.add(clean)
    out.push({ id: p.id, name: p.name, categories: p.categories.map((c) => c.name), description: p.description ?? '', spaceId: space.id, levelId: MAIN_LEVEL })
  }
  return out
}

/** Every restroom space on the map: spaces of restroom-category profiles, and spaces named as one. */
function restroomsOf(mapData: MapData): PlaceId[] {
  const out = new Set<PlaceId>()
  for (const p of mapData.getByType('location-profile') as LocationProfile[]) {
    if (p.categories.some((c) => RESTROOM.test(c.name)) || RESTROOM.test(p.name)) p.spaces?.forEach((s) => out.add(s.id))
  }
  for (const s of mapData.getByType('space') as Space[]) if (RESTROOM.test(s.name)) out.add(s.id)
  return [...out]
}

type Directed = { legs: Directions[]; origin: Place; destination: Place }

/**
 * Spike (SDK 6.33): getDirections takes `zones` (cost polygons) but no waypoints, and an array of
 * targets means alternatives, not a sequence. Zones need corridor polygons, which we have no data
 * for, so a scenic route is two legs chained through the `via` place.
 */
async function directionsFor(mapData: MapData, origin: Place, destination: Place, via: Place | undefined, accessible: boolean): Promise<Directions[] | undefined> {
  const opts = { accessible }
  if (!via) {
    const direct = await mapData.getDirections(origin, destination, opts)
    return direct ? [direct] : undefined
  }
  const [first, second] = await Promise.all([mapData.getDirections(origin, via, opts), mapData.getDirections(via, destination, opts)])
  return first && second ? [first, second] : undefined
}

function toRoute(mapData: MapData, directed: Directed, stepFree: boolean): WalkRoute {
  const exclude = [directed.origin, directed.destination].filter(isSpace)
  const ctx = { mapData, landmarks: landmarkSpaces(mapData, exclude) }
  const steps: RawStep[] = []
  let base = 0
  directed.legs.forEach((leg, i) => {
    const folded = foldLeg(leg, ctx, i, base)
    steps.push(...folded.steps)
    base += folded.lengthM
  })
  return {
    distanceM: directed.legs.reduce((sum, d) => sum + d.distance, 0),
    transferS: 0,
    stepFree,
    levelIds: [MAIN_LEVEL],
    legs: directed.legs.length,
    steps,
    native: directed.legs,
  }
}

async function routeBetween(mapData: MapData, places: ReadonlyMap<PlaceId, Place>, request: RouteRequest): Promise<RouteAnswer> {
  const origin = places.get(request.origin)
  if (!origin) return { ok: false, reason: 'no-origin' }
  const destination = places.get(request.destination)
  const via = request.via ? places.get(request.via) : undefined
  const unreachable = request.stepFree ? 'no-step-free' : 'no-route'
  if (!destination || (request.via && !via)) return { ok: false, reason: unreachable }
  try {
    const legs = await directionsFor(mapData, origin, destination, via, request.stepFree)
    if (!legs) return { ok: false, reason: unreachable }
    return { ok: true, route: toRoute(mapData, { legs, origin, destination }, request.stepFree) }
  } catch {
    return { ok: false, reason: 'failed' }
  }
}
