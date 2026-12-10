import { venue } from '../config/venue'
import type { PlaceId, VenueSource } from './types'

/**
 * The one function ranking code calls to compare places: effective metres, which is the walk plus
 * the time spent on connectors (lifts, escalators) converted to metres at the venue's walking speed.
 * Infinity when the venue cannot measure the walk. Display code reads `source.walk` directly.
 */
export function distanceBetween(source: VenueSource, from: PlaceId, to: PlaceId, options?: { stepFree?: boolean }): number {
  const walk = source.walk(from, to, options)
  if (!walk) return Infinity
  return walk.distanceM + walk.transferS * venue.walkingSpeed
}
