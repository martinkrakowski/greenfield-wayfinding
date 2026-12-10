import { Coordinate, type Door, type MapData, type Space } from '@mappedin/mappedin-js'
import type { MapPoint, PlaceId } from '../types'

/** The legacy map has one level. */
export const MAIN_LEVEL = 'main'

export type Place = Space | Door

/** Every space and door of the map by id: the places a route can start, end or pass through. */
export function placeIndex(mapData: MapData): Map<PlaceId, Place> {
  const index = new Map<PlaceId, Place>()
  for (const s of mapData.getByType('space') as Space[]) index.set(s.id, s)
  for (const d of mapData.getByType('door') as Door[]) index.set(d.id, d)
  return index
}

export function isSpace(place: Place): place is Space {
  return 'locationProfiles' in place
}

export function toPoint(c: Coordinate): MapPoint {
  return { position: [c.longitude, c.latitude], levelId: MAIN_LEVEL }
}

export function toCoordinate(p: MapPoint): Coordinate {
  return new Coordinate(p.position[1], p.position[0])
}
