import { isHighNeed } from '../config/traffic'
import { venue } from '../config/venue'
import { distanceBetween } from '../map/distance'
import type { PlaceId, VenueSource } from '../map/types'
import type { Store } from './stores'

/** A scenic detour closer to the direct route than this is the same walk, so it is not offered. */
export const MIN_SCENIC_EXTRA_M = 5

export type ScenicChoice = { via: Store; extraM: number }

/** Extra walking time in whole seconds for `extraM` metres at `speed` m/s. */
export const extraSeconds = (extraM: number, speed: number): number => Math.round(extraM / speed)

/** Whether a detour of `extraM` metres is under the cap (seconds) at this walking speed. */
export function withinScenicCap(extraM: number, speed: number, capSeconds: number = venue.scenicCapSeconds): boolean {
  return Number.isFinite(extraM) && extraSeconds(extraM, speed) <= capSeconds
}

/** "Scenic route, +1 min" for a minute or more, else "Scenic route, +30 sec". */
export function scenicLabel(extraM: number, speed: number): string {
  const secs = extraSeconds(extraM, speed)
  if (secs < 45) return `Scenic route, +${Math.max(5, Math.round(secs / 5) * 5)} sec`
  return `Scenic route, +${Math.max(1, Math.round(secs / 60))} min`
}

/**
 * The corridor waypoint for a scenic route from `origin` to `destination`, or undefined. A corridor
 * qualifies when it is a quiet store (high need, so it follows the F2 score), is not the origin or
 * destination, is measurable, and walking origin -> it -> destination adds at least
 * MIN_SCENIC_EXTRA_M and no more than the cap. The one adding the least time wins.
 */
export function pickScenic(
  source: VenueSource,
  stores: readonly Store[],
  origin: PlaceId,
  destination: Store,
  speed: number,
  corridorIds: readonly string[] = venue.corridors,
  capSeconds: number = venue.scenicCapSeconds,
): ScenicChoice | undefined {
  const direct = distanceBetween(source, origin, destination.target)
  if (!Number.isFinite(direct)) return undefined
  const options: ScenicChoice[] = []
  for (const s of stores) {
    if (!corridorIds.includes(s.id) || s.id === destination.id || s.target === origin || !isHighNeed(s)) continue
    const extraM = distanceBetween(source, origin, s.target) + distanceBetween(source, s.target, destination.target) - direct
    if (extraM >= MIN_SCENIC_EXTRA_M && withinScenicCap(extraM, speed, capSeconds)) options.push({ via: s, extraM })
  }
  return options.sort((a, b) => a.extraM - b.extraM)[0]
}
