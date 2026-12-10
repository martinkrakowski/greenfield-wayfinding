import { getMapData } from '@mappedin/mappedin-js'
import { createElement } from 'react'
import { venue } from '../../config/venue'
import type { MapCanvasProps, VenueRuntime } from '../types'
import { MapCanvas } from './MapCanvas'
import { createLegacySource } from './source'

/** Load the hosted map and wrap it as a venue runtime: the source, and the canvas that draws it. */
export async function createLegacyRuntime(): Promise<VenueRuntime> {
  const mapData = await getMapData({
    key: import.meta.env.VITE_MAPPEDIN_KEY,
    secret: import.meta.env.VITE_MAPPEDIN_SECRET,
    mapId: venue.mapId,
  })
  const source = createLegacySource(mapData, venue.mapId, venue.name)
  const Canvas = (props: MapCanvasProps) => createElement(MapCanvas, { ...props, mapData })
  return { source, MapCanvas: Canvas }
}
