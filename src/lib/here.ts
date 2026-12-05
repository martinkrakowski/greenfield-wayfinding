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
      space: best.space,
    },
  }
}

/** "Back to my car": the parked entrance as a route destination. */
export function parkingDestination(label: string, detail: string, door: Door): Store {
  return { id: `parking-${door.id}`, name: label, displayName: label, category: detail, group: 'Services', description: '', space: door, kind: 'parking' }
}

const PARKED_KEY = 'greenfield.parkedAt'

/** The parking entrance remembered on this device, if it is still a configured one. */
export function loadParkedAt(valid: string[]): string | undefined {
  try {
    const v = localStorage.getItem(PARKED_KEY)
    return v && valid.includes(v) ? v : undefined
  } catch {
    return undefined
  }
}

export function saveParkedAt(id: string): void {
  try {
    localStorage.setItem(PARKED_KEY, id)
  } catch {
    /* private mode: the bookmark just isn't remembered */
  }
}
