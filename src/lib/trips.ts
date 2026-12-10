/**
 * "My planned trips": accepted trips kept on this device (localStorage), newest first.
 *
 * Same storage approach as history.ts: only validated shapes are read or written, and storage
 * errors (private mode, blocked site data) just mean trips aren't remembered.
 */
import { MAX_STOPS, type Trip, type TripStop } from './plan'
import type { Store } from './stores'

const KEY = 'greenfield.trips'
const KEEP_DAYS = 30
const MAX = 10
const MAX_TEXT = 300
/** A trip can't be accepted in the future; allow a little clock skew. */
const FUTURE_SLACK_MS = 60_000
/** Ids come from the app (random strings); anything else is never read or written. */
const ID = /^[\w-]{1,128}$/
const STATUS: readonly Trip['status'][] = ['active', 'done', 'abandoned']

function validStop(x: unknown): x is TripStop {
  if (!x || typeof x !== 'object') return false
  const s = x as Record<string, unknown>
  return typeof s.id === 'string' && ID.test(s.id) && typeof s.need === 'string' && typeof s.done === 'boolean' && (s.skipped === undefined || typeof s.skipped === 'boolean')
}

/** A stored trip in its checked form (text and stops capped), or undefined if it is malformed. */
function parseTrip(x: unknown, now: number): Trip | undefined {
  if (!x || typeof x !== 'object') return undefined
  const t = x as Record<string, unknown>
  if (
    typeof t.id !== 'string' ||
    !ID.test(t.id) ||
    typeof t.at !== 'number' ||
    !Number.isFinite(t.at) ||
    t.at > now + FUTURE_SLACK_MS ||
    typeof t.text !== 'string' ||
    (t.source !== 'ai' && t.source !== 'device') ||
    !Array.isArray(t.stops) ||
    !t.stops.every(validStop) ||
    typeof t.home !== 'boolean' ||
    !STATUS.includes(t.status as Trip['status'])
  ) {
    return undefined
  }
  return {
    id: t.id,
    at: t.at,
    text: t.text.slice(0, MAX_TEXT),
    source: t.source,
    stops: (t.stops as TripStop[]).slice(0, MAX_STOPS),
    home: t.home,
    status: t.status as Trip['status'],
  }
}

export function loadTrips(now = Date.now()): Trip[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw
      .map((x) => parseTrip(x, now))
      .filter((t): t is Trip => !!t && now - t.at < KEEP_DAYS * 86_400_000)
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX)
  } catch {
    return []
  }
}

/**
 * Load the list for a fresh page load. A trip still "active" from an earlier visit is not resumed
 * across reloads, so it is saved as abandoned here.
 */
export function loadTripsAfterReload(now = Date.now()): Trip[] {
  const trips = loadTrips(now)
  if (!trips.some((t) => t.status === 'active')) return trips
  const next = trips.map((t): Trip => (t.status === 'active' ? { ...t, status: 'abandoned' } : t))
  write(next)
  return next
}

/** Insert a trip, or replace the one with the same id; newest first. Returns the saved list. */
export function saveTrip(trip: Trip, now = Date.now()): Trip[] {
  const next = [trip, ...loadTrips(now).filter((t) => t.id !== trip.id)]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX)
  write(next)
  return next
}

export function clearTrips(): Trip[] {
  write([])
  return []
}

function write(trips: Trip[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(trips))
  } catch {
    /* private mode: trips just aren't remembered */
  }
}

/** Is this store the stop a trip is waiting for, or the car it ends at? Anything else abandons the trip. */
export function isTripTarget(trip: Trip, s: Store): boolean {
  if (s.kind === 'parking') return trip.home
  return trip.stops.some((x) => !x.done && x.id === s.id)
}

/** A fresh id for a re-planned trip; ids must match the trips store's pattern. */
export function newTripId(): string {
  return `trip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** The first stop not yet done that resolves to a store on the map. */
export function firstPendingStore(stops: readonly TripStop[], stores: readonly Store[]): Store | undefined {
  return stops.filter((s) => !s.done).map((s) => stores.find((x) => x.id === s.id)).find((x): x is Store => !!x)
}

/** Where the active trip stands, for the route panel's strip. */
export function tripStripFor(activeTrip: Trip | undefined, stores: readonly Store[]): { index: number; total: number; next: string } | undefined {
  if (!activeTrip) return undefined
  const total = activeTrip.stops.length
  const pending = activeTrip.stops.filter((s) => !s.done)
  if (pending.length === 0) return { index: total, total, next: 'Back to your car' }
  const index = total - pending.length + 1
  const following = pending.slice(1).map((s) => stores.find((x) => x.id === s.id)).find((x): x is Store => !!x)
  let next = activeTrip.home ? 'Then back to your car' : 'Last stop'
  if (following) next = `Next: ${following.displayName}`
  return { index, total, next }
}
