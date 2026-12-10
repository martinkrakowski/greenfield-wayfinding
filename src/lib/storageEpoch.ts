/**
 * Storage epoch. Everything the device remembers about a visit belongs to one venue: trips, visits,
 * the parked spot and the rest name that venue's stores. When the venue changes, the venue-bound keys
 * are cleared and the new venue id is written, so old-venue ids never reach the new map. The session
 * id, the measurement group and the demo settings are kept: a device stays in its group.
 */

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const VENUE_KEY = 'greenfield.venue'

/** Keys that hold ids, places or events of one venue. */
export const VENUE_BOUND_KEYS: readonly string[] = [
  'greenfield.trips',
  'greenfield.visited',
  'greenfield.loopExposure',
  'greenfield.parkedAt',
  'greenfield.checkin',
  'greenfield.intent',
  'greenfield.metrics',
]

const deviceStorage = (): Store | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/** Clear the venue-bound keys when the stored venue id differs from `venueId`, then record it. Safe to run twice. */
export function applyStorageEpoch(venueId: string, store: Store | undefined = deviceStorage()): void {
  try {
    if (!store || store.getItem(VENUE_KEY) === venueId) return
    for (const key of VENUE_BOUND_KEYS) store.removeItem(key)
    store.setItem(VENUE_KEY, venueId)
  } catch {
    // Storage blocked: nothing is remembered, so nothing is stale.
  }
}
