import { useCallback, useEffect, type MutableRefObject } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Route, Venue } from '@wayfind-sdk/core'
import { BLANK_STYLE, type MarkerConstructor, type VenueClickEvent } from '@wayfind-sdk/maplibre'
import { RouteLayer, VenueMapView, WayfindProvider, useVenueMap, type CreatedMap } from '@wayfind-sdk/react'
import type { MapActions, MapCanvasProps } from '../types'

const CANVAS_STYLE = { width: '100%', height: '100%' } as const
const FIT_PADDING_PX = 40
/** maplibre's Marker takes a narrower anchor type than the SDK's structural one. */
const MARKER = maplibregl.Marker as unknown as MarkerConstructor

type Props = MapCanvasProps & { venue: Venue }

/** Highlights the selected store's space. */
function SelectionHighlight({ spaceId }: Readonly<{ spaceId?: string }>): null {
  const controller = useVenueMap()
  useEffect(() => {
    if (!controller || !spaceId) return undefined
    controller.setSpaceState(spaceId, { selected: true })
    return () => controller.setSpaceState(spaceId, null)
  }, [controller, spaceId])
  return null
}

/** Gives the controls card the map's zoom action. */
function ZoomBridge({ actionsRef }: Readonly<{ actionsRef: MutableRefObject<MapActions | null> }>): null {
  const controller = useVenueMap()
  useEffect(() => {
    if (!controller) return undefined
    const { map } = controller
    actionsRef.current = { zoom: (delta) => map.easeTo({ zoom: map.getZoom() + delta }) }
    return () => {
      actionsRef.current = null
    }
  }, [controller, actionsRef])
  return null
}

/** The plain map of the new SDK: the venue's levels and spaces, the route, and click to select. */
export function MapCanvas({ venue, stores, selected, route, onSelectStore, actionsRef }: Readonly<Props>) {
  // The worker is bundled as a same-origin file, so nothing is fetched from a CDN.
  const createMap = useCallback(
    (container: HTMLElement): CreatedMap => {
      maplibregl.setWorkerUrl(workerUrl)
      const [west, south, east, north] = venue.bounds()
      return new maplibregl.Map({
        container,
        style: BLANK_STYLE as maplibregl.StyleSpecification,
        bounds: [[west, south], [east, north]],
        fitBoundsOptions: { padding: FIT_PADDING_PX },
        attributionControl: false,
        fadeDuration: 0,
      })
    },
    [venue],
  )
  const onClick = useCallback(
    (event: VenueClickEvent) => {
      const id = event.occupants[0]?.id
      const store = stores.find((s) => s.id === id)
      if (store) onSelectStore(store)
    },
    [stores, onSelectStore],
  )
  return (
    <WayfindProvider venue={venue}>
      <VenueMapView createMap={createMap} Marker={MARKER} onClick={onClick} style={CANVAS_STYLE}>
        <RouteLayer route={(route?.native as Route | undefined) ?? null} fit />
        <SelectionHighlight spaceId={selected?.spaceId} />
        <ZoomBridge actionsRef={actionsRef} />
      </VenueMapView>
    </WayfindProvider>
  )
}
