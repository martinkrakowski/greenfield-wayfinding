/**
 * "My planned trips": accepted trips kept on this device (localStorage), newest first.
 *
 * Same storage approach as history.ts: only validated shapes are read or written, and storage
 * errors (private mode, blocked site data) just mean trips aren't remembered.
 */
import type { Trip, TripStop } from './plan'

const KEY = 'greenfield.trips'
const KEEP_DAYS = 30
const MAX = 10
/** Ids come from the app (random strings); anything else is never read or written. */
const ID = /^[\w-]{1,128}$/
const STATUS: readonly Trip['status'][] = ['active', 'done', 'abandoned']

function validStop(x: unknown): x is TripStop {
  if (!x || typeof x !== 'object') return false
  const s = x as Record<string, unknown>
  return typeof s.id === 'string' && ID.test(s.id) && typeof s.need === 'string' && typeof s.done === 'boolean'
}

function validTrip(x: unknown): x is Trip {
  if (!x || typeof x !== 'object') return false
  const t = x as Record<string, unknown>
  return (
    typeof t.id === 'string' &&
    ID.test(t.id) &&
    typeof t.at === 'number' &&
    Number.isFinite(t.at) &&
    typeof t.text === 'string' &&
    (t.source === 'ai' || t.source === 'device') &&
    Array.isArray(t.stops) &&
    t.stops.every(validStop) &&
    typeof t.home === 'boolean' &&
    STATUS.includes(t.status as Trip['status'])
  )
}

export function loadTrips(now = Date.now()): Trip[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    if (!Array.isArray(raw)) return []
    return raw
      .filter(validTrip)
      .filter((t) => now - t.at < KEEP_DAYS * 86_400_000)
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX)
  } catch {
    return []
  }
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
    localStorage.setItem(KEY, JSON.stringify(trips.filter(validTrip)))
  } catch {
    /* private mode: trips just aren't remembered */
  }
}
