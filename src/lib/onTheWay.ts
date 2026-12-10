import { isHighNeed } from '../config/traffic'
import { distanceBetween } from '../map/distance'
import type { VenueSource } from '../map/types'
import { MAX_STOPS, type Trip } from './plan'
import type { Store } from './stores'

/** The most extra walking, in metres, an "On your way" stop may add to a route. */
export const MAX_DETOUR_M = 40

export type OnTheWay = { store: Store; detour: number }

/**
 * The tenants that need a visit most: those whose need score reaches NEED_THRESHOLD.
 */
export function highNeed(s: Store): boolean {
  return isHighNeed(s)
}

/**
 * Open, high-need stores that add at most `max` metres to the walk from `origin` to `destination`
 * (`stepFree`: measured on step-free walks, so a store with no step-free walk on either leg is skipped),
 * least detour first. The detour is distance(origin, store) + distance(store, destination) - the
 * direct distance; a store the map can't measure is never suggested. `exclude` ids are skipped
 * (the origin store, stops already on the trip).
 */
export function onTheWayCandidates(
  source: VenueSource,
  stores: readonly Store[],
  origin: string,
  destination: Store,
  isOpen: (s: Store) => boolean,
  exclude: ReadonlySet<string> = new Set(),
  max = MAX_DETOUR_M,
  stepFree = false,
): OnTheWay[] {
  const walk = { stepFree }
  const direct = distanceBetween(source, origin, destination.target, walk)
  if (!Number.isFinite(direct)) return []
  return stores
    .filter((s) => s.id !== destination.id && !exclude.has(s.id) && s.group !== 'Services' && highNeed(s) && isOpen(s))
    .map((s) => ({ store: s, detour: Math.max(0, distanceBetween(source, origin, s.target, walk) + distanceBetween(source, s.target, destination.target, walk) - direct) }))
    // With step-free on, a candidate needs a defined step-free walk on both legs: an undefined one measures Infinity.
    .filter((c) => Number.isFinite(c.detour) && c.detour <= max)
    .sort((a, b) => a.detour - b.detour)
}

/** The best suggestion, or undefined. */
export function findOnTheWay(...args: Parameters<typeof onTheWayCandidates>): OnTheWay | undefined {
  return onTheWayCandidates(...args)[0]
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
