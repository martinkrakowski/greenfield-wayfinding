import { isHighNeed, NEED_PENALTY_K, needScore } from '../config/traffic'
import { FEATURED_RADIUS_M, promoFor } from '../config/promotions'
import type { Coordinate, Door, LocationProfile, MapData, Space } from '@mappedin/mappedin-js'
import type { Store } from './stores'

/**
 * Where the visitor is. It starts at the parking entrance they chose; after they arrive at a
 * store and tap Done, it becomes that store, so the next route starts where they actually are.
 */
export type Here =
  | { kind: 'entrance'; label: string; door: Door }
  | { kind: 'store'; label: string; store: Store }

export function hereTarget(here: Here): Door | Space {
  return here.kind === 'entrance' ? here.door : here.store.space
}

export function hereCoordinate(here: Here): Coordinate {
  return here.kind === 'entrance' ? here.door.center : here.store.space.center
}

const RESTROOM = /restroom|washroom|toilet|bathroom/i

/** Every restroom space on the map: spaces of restroom-category profiles, and spaces named as one. */
export function restroomSpaces(mapData: MapData): Space[] {
  const out = new Set<Space>()
  for (const p of mapData.getByType('location-profile') as LocationProfile[]) {
    if (p.categories.some((c) => RESTROOM.test(c.name)) || RESTROOM.test(p.name)) p.spaces?.forEach((s) => out.add(s))
  }
  for (const s of mapData.getByType('space') as Space[]) if (RESTROOM.test(s.name)) out.add(s)
  return [...out]
}

/** Distance in metres from `from` to `to`, or Infinity when the map can't measure it. */
export function distanceBetween(mapData: MapData, from: Door | Space, to: Door | Space): number {
  return mapData.getDistance(from, to) ?? Infinity
}

/** The nearest restroom to the visitor, as a destination the route panel can use. */
export function nearestRestroom(mapData: MapData, from: Door | Space, template?: Store): { store: Store; distance: number } | undefined {
  const spaces = restroomSpaces(mapData)
  let best: { space: Space; d: number } | undefined
  for (const space of spaces) {
    const d = distanceBetween(mapData, from, space)
    if (!best || d < best.d) best = { space, d }
  }
  if (!best) return undefined
  return {
    distance: best.d,
    store: {
      id: `restroom-${best.space.id}`,
      name: 'Restroom',
      displayName: 'Restroom',
      category: 'Restroom',
      group: 'Services',
      description: template?.description ?? '',
      sells: [],
      space: best.space,
    },
  }
}

/** Where the visitor is: the store they arrived at, else their parking entrance (if it's on the map). */
export function makeHere(arrivedAt: Store | undefined, parkedLabel: string, parkedDoor: Door | undefined): Here | undefined {
  if (arrivedAt) return { kind: 'store', label: arrivedAt.displayName, store: arrivedAt }
  if (parkedDoor) return { kind: 'entrance', label: parkedLabel, door: parkedDoor }
  return undefined
}

/** The closest other stores (not services) to where the visitor is, nearest first. */
const weighted = (n: { store: Store; distance: number }, tierWeighting: boolean) => n.distance + (tierWeighting ? (1 - needScore(n.store)) * NEED_PENALTY_K : 0)

export type NearbyStore = { store: Store; distance: number; featured?: boolean }

/**
 * The closest other stores that are open (`isOpen`). One sponsored tenant within FEATURED_RADIUS_M
 * is pinned first and marked featured, but only when it is a quiet (low-tier) store: a paid
 * placement must be close and must not add to an anchor's crowd. `tierWeighting` false (the
 * measurement holdout) ranks by distance alone.
 */
export function nearbyStores(mapData: MapData, stores: Store[], at: Store, isOpen: (s: Store) => boolean, count = 4, tierWeighting = true): NearbyStore[] {
  const sorted = stores
    .filter((s) => s.id !== at.id && s.group !== 'Services' && isOpen(s))
    .map((s) => ({ store: s, distance: distanceBetween(mapData, at.space, s.space) }))
    // Quieter stores rank ahead of busier ones a few steps closer (see NEED_PENALTY_K).
    .sort((a, b) => weighted(a, tierWeighting) - weighted(b, tierWeighting))
  const featured = sorted.find((n) => n.distance <= FEATURED_RADIUS_M && isHighNeed(n.store) && promoFor(n.store.displayName)?.sponsored)
  if (!featured) return sorted.slice(0, count)
  return [{ ...featured, featured: true }, ...sorted.filter((n) => n !== featured)].slice(0, count)
}

/** Does `s` sell the same kind of thing as `closed`: the same category, or a shared item? */
function related(s: Store, closed: Store): boolean {
  return s.category === closed.category || s.sells.some((item) => closed.sells.includes(item))
}

/**
 * Open stores to suggest when the destination is closed: the same group (Shopping or Food), those
 * sharing a category or an item with the closed store first, then the rest of the group, each
 * nearest to the closed one first. One open sponsored tenant within FEATURED_RADIUS_M is pinned first.
 */
export function alternativesTo(mapData: MapData, stores: Store[], closed: Store, isOpen: (s: Store) => boolean, count = 3, tierWeighting = true): NearbyStore[] {
  const sorted = stores
    .filter((s) => s.id !== closed.id && s.group === closed.group && s.group !== 'Services' && isOpen(s))
    .map((s) => ({ store: s, distance: distanceBetween(mapData, closed.space, s.space) }))
    .sort((a, b) => weighted(a, tierWeighting) - weighted(b, tierWeighting))
  const likeIt = sorted.filter((n) => related(n.store, closed))
  const ordered = [...likeIt, ...sorted.filter((n) => !likeIt.includes(n))]
  const featured = (likeIt.length > 0 ? likeIt : ordered).find((n) => n.distance <= FEATURED_RADIUS_M && promoFor(n.store.displayName)?.sponsored)
  if (!featured) return ordered.slice(0, count)
  return [{ ...featured, featured: true }, ...ordered.filter((n) => n !== featured)].slice(0, count)
}

/** "Back to my car": the parked entrance as a route destination. */
export function parkingDestination(label: string, detail: string, door: Door): Store {
  return { id: `parking-${door.id}`, name: label, displayName: label, category: detail, group: 'Services', description: '', sells: [], space: door, kind: 'parking' }
}

const PARKED_KEY = 'greenfield.parkedAt'

/** The parking entrance remembered on this device, if it is still a configured one. */
export function loadParkedAt(valid: readonly string[]): string | undefined {
  try {
    const v = localStorage.getItem(PARKED_KEY)
    return v && valid.includes(v) ? v : undefined
  } catch {
    return undefined
  }
}

/** Only a configured entrance ID is ever written, so storage can't be used to inject a value. */
export function saveParkedAt(id: string, valid: readonly string[]): void {
  if (!valid.includes(id)) return
  try {
    localStorage.setItem(PARKED_KEY, id)
  } catch {
    /* private mode: the bookmark just isn't remembered */
  }
}

/** Forget the saved parking spot. */
export function clearParkedAt(): void {
  try {
    localStorage.removeItem(PARKED_KEY)
  } catch {
    /* private mode: nothing was saved */
  }
}
