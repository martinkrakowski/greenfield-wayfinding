import { useMemo } from 'react'
import { MapView } from '@mappedin/react-sdk'
import type { MapData } from '@mappedin/mappedin-js'
import type { MapCanvasProps } from '../types'
import { MapLayer } from './MapLayer'
import { placeIndex } from './places'

const CANVAS_STYLE = { width: '100%', height: '100%' } as const
const CANVAS_OPTIONS = { outdoorView: { enabled: true } } as const

type Props = MapCanvasProps & { mapData: MapData }

/** The map view of the previous SDK, with everything drawn on it by <MapLayer>. */
export function MapCanvas({ mapData, ...canvas }: Readonly<Props>) {
  const places = useMemo(() => placeIndex(mapData), [mapData])
  return (
    <MapView mapData={mapData} options={CANVAS_OPTIONS} style={CANVAS_STYLE}>
      <MapLayer {...canvas} mapData={mapData} places={places} />
    </MapView>
  )
}
