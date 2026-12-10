import type { Door, MapData, Space } from '@mappedin/mappedin-js'
import { trafficTier } from '../config/traffic'
import { MAX_STOPS, type Trip } from './plan'
import { distanceBetween } from './here'
import type { Store } from './stores'

/** The most extra walking, in metres, an "On your way" stop may add to a route. */
export const MAX_DETOUR_M = 40

export type OnTheWay = { store: Store; detour: number }

/**
 * Stand-in for the tenant-need score (F2): until it exists, the quiet (`low` traffic tier) tenants
 * are the ones that need a visit most.
 */
export function highNeed(s: Store): boolean {
  return trafficTier(s.displayName) === 'low'
}

/**
 * Open, high-need stores that add at most `max` metres to the walk from `origin` to `destination`,
 * least detour first. The detour is distance(origin, store) + distance(store, destination) - the
 * direct distance; a store the map can't measure is never suggested. `exclude` ids are skipped
 * (the origin store, stops already on the trip).
 */
export function onTheWayCandidates(
  mapData: MapData,
  stores: readonly Store[],
  origin: Door | Space,
  destination: Store,
  isOpen: (s: Store) => boolean,
  exclude: ReadonlySet<string> = new Set(),
  max = MAX_DETOUR_M,
): OnTheWay[] {
  const direct = distanceBetween(mapData, origin, destination.space)
  if (!Number.isFinite(direct)) return []
  return stores
    .filter((s) => s.id !== destination.id && !exclude.has(s.id) && s.group !== 'Services' && highNeed(s) && isOpen(s))
    .map((s) => ({ store: s, detour: Math.max(0, distanceBetween(mapData, origin, s.space) + distanceBetween(mapData, s.space, destination.space) - direct) }))
    .filter((c) => Number.isFinite(c.detour) && c.detour <= max)
    .sort((a, b) => a.detour - b.detour)
}

/** The best suggestion, or undefined. */
export function findOnTheWay(...args: Parameters<typeof onTheWayCandidates>): OnTheWay | undefined {
  return onTheWayCandidates(...args)[0]
}

/**
 * The first candidate whose two legs both have a step-free path, according to `hasPath`
 * (a candidate whose check fails is skipped, so a step-free route never gets a stop it cannot reach).
 */
export async function firstWithPath(candidates: readonly OnTheWay[], hasPath: (c: OnTheWay) => Promise<boolean>): Promise<OnTheWay | undefined> {
  for (const c of candidates) {
    if (await hasPath(c).catch(() => false)) return c
  }
  return undefined
}

/** "40 seconds" under a minute and a half, else "2 min". */
export function formatDetour(m: number, speed: number): string {
  const sec = Math.max(5, Math.round(m / speed / 5) * 5)
  return sec < 90 ? `${sec} seconds` : `${Math.round(sec / 60)} min`
}

/** Room for one more stop on an active trip (a new trip always has room). */
export function canAddStop(trip: Trip | undefined): boolean {
  return !trip || trip.stops.length < MAX_STOPS
}

/**
 * The trip with `stop` added as the detour: before the pending stop for `destinationId` (else before
 * the first pending stop, else last). With no trip, a new two-stop trip: the detour, then the destination.
 */
export function withDetourStop(trip: Trip | undefined, stop: Store, destination: Store, make: { id: string; at: number; home: boolean }): Trip {
  const added = { id: stop.id, need: 'on the way', done: false }
  if (!trip) {
    return { id: make.id, at: make.at, text: 'On your way', source: 'device', home: make.home, status: 'active', stops: [added, { id: destination.id, need: 'on the way', done: false }] }
  }
  let at = trip.stops.findIndex((s) => !s.done && s.id === destination.id)
  if (at < 0) at = trip.stops.findIndex((s) => !s.done)
  if (at < 0) at = trip.stops.length
  return { ...trip, stops: [...trip.stops.slice(0, at), added, ...trip.stops.slice(at)] }
}
