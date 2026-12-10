import { NEED_PENALTY_K, needScore } from '../config/traffic'
import { distanceBetween } from '../map/distance'
import type { VenueSource, Walk } from '../map/types'
import type { EntryKind } from '../venues/types'
import { pinFirst, placementFor, type PlacementBasis, type PlacementSession } from './placements'
import { storeSlug } from './plan'
import type { Store } from './stores'

/**
 * Where the visitor is. It starts at the parking entrance they chose; after they arrive at a
 * store and tap Done, it becomes that store, so the next route starts where they actually are.
 */
export type Here =
  | { kind: 'entrance'; label: string; place: string; entry?: EntryKind }
  | { kind: 'store'; label: string; store: Store }

export function hereTarget(here: Here): string {
  return here.kind === 'entrance' ? here.place : here.store.target
}

/** The nearest restroom to the visitor, as a destination the route panel can use. */
export function nearestRestroom(source: VenueSource, from: string, template?: Store, stepFree = false): { store: Store; distance: number; walk?: Walk } | undefined {
  let best: { id: string; d: number } | undefined
  for (const id of source.restrooms()) {
    const d = distanceBetween(source, from, id, { stepFree })
    if (!best || d < best.d) best = { id, d }
  }
  if (!best || !Number.isFinite(best.d)) return undefined
  return {
    distance: best.d,
    walk: source.walk(from, best.id, { stepFree }),
    store: {
      id: `restroom-${best.id}`,
      name: 'Restroom',
      displayName: 'Restroom',
      category: 'Restroom',
      group: 'Services',
      description: template?.description ?? '',
      sells: [],
      target: best.id,
      spaceId: best.id,
      levelId: source.pointOf(best.id)?.levelId ?? source.defaultLevelId,
      slug: storeSlug('Restroom'),
    },
  }
}

/** Where the visitor is: the store they arrived at, else their parking entrance (if it's on the map). */
export function makeHere(arrivedAt: Store | undefined, parkedLabel: string, parkedPlace: string | undefined, entry?: EntryKind): Here | undefined {
  if (arrivedAt) return { kind: 'store', label: arrivedAt.displayName, store: arrivedAt }
  if (parkedPlace) return { kind: 'entrance', label: parkedLabel, place: parkedPlace, entry }
  return undefined
}

/** The closest other stores (not services) to where the visitor is, nearest first. */
const weighted = (n: { store: Store; distance: number }, tierWeighting: boolean) => n.distance + (tierWeighting ? (1 - needScore(n.store)) * NEED_PENALTY_K : 0)

export type NearbyStore = { store: Store; distance: number; walk?: Walk; placement?: PlacementBasis }

/**
 * The closest other stores that are open (`isOpen`). `placementFor` may pin one first: a sponsored
 * tenant (marked paid) or, failing that, the best-ranked high-need one (marked need), and only
 * within FEATURED_RADIUS_M and above the need floor, so paying never outranks need. `tierWeighting`
 * false (the measurement holdout) ranks by distance alone and gets no need-based pin.
 */
export function nearbyStores(source: VenueSource, stores: Store[], at: Store, isOpen: (s: Store) => boolean, count = 4, tierWeighting = true, session?: PlacementSession, stepFree = false): NearbyStore[] {
  const sorted = stores
    .filter((s) => s.id !== at.id && s.group !== 'Services' && isOpen(s))
    .map((s) => ({ store: s, distance: distanceBetween(source, at.target, s.target, { stepFree }), walk: source.walk(at.target, s.target, { stepFree }) }))
    .filter((n) => Number.isFinite(n.distance))
    // Quieter stores rank ahead of busier ones a few steps closer (see NEED_PENALTY_K).
    .sort((a, b) => weighted(a, tierWeighting) - weighted(b, tierWeighting))
  const placed = placementFor({ surface: 'nearby', screen: `nearby:${at.id}`, candidates: sorted, needBased: tierWeighting, session })
  return pinFirst(sorted, placed).slice(0, count)
}

/** Does `s` sell the same kind of thing as `closed`: the same category, or a shared item? */
function related(s: Store, closed: Store): boolean {
  return s.category === closed.category || s.sells.some((item) => closed.sells.includes(item))
}

/**
 * Open stores to suggest when the destination is closed: the same group (Shopping or Food), those
 * sharing a category or an item with the closed store first, then the rest of the group, each
 * nearest to the closed one first. One placement (see `placementFor`) is pinned first.
 */
export function alternativesTo(source: VenueSource, stores: Store[], closed: Store, isOpen: (s: Store) => boolean, count = 3, tierWeighting = true, session?: PlacementSession, stepFree = false): NearbyStore[] {
  const sorted = stores
    .filter((s) => s.id !== closed.id && s.group === closed.group && s.group !== 'Services' && isOpen(s))
    .map((s) => ({ store: s, distance: distanceBetween(source, closed.target, s.target, { stepFree }), walk: source.walk(closed.target, s.target, { stepFree }) }))
    .filter((n) => Number.isFinite(n.distance))
    .sort((a, b) => weighted(a, tierWeighting) - weighted(b, tierWeighting))
  const likeIt = sorted.filter((n) => related(n.store, closed))
  const ordered = [...likeIt, ...sorted.filter((n) => !likeIt.includes(n))]
  const placed = placementFor({ surface: 'alternatives', screen: `alternatives:${closed.id}`, candidates: likeIt.length > 0 ? likeIt : ordered, needBased: tierWeighting, session })
  return pinFirst(ordered, placed).slice(0, count)
}

/** "Back to my car": the parked entrance as a route destination. */
export function parkingDestination(source: VenueSource, label: string, detail: string, place: string, entry?: EntryKind): Store {
  const levelId = source.pointOf(place)?.levelId ?? source.defaultLevelId
  return { id: `parking-${place}`, name: label, displayName: label, category: detail, group: 'Services', description: '', sells: [], target: place, levelId, slug: storeSlug(label), kind: 'parking', entry }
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
