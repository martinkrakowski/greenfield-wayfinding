import { useEffect, useRef } from 'react'
import { useMap } from '@mappedin/react-sdk'
import type { Coordinate, Directions, Door, Space } from '@mappedin/mappedin-js'
import type { Store } from '../lib/stores'
import type { Step } from '../lib/steps'

const BRAND = '#13703f'
const ROUTE = '#1d6fe0'
const STORE_FILL = '#e8eef5'
const STORE_HOVER = '#d6e6dc'
const SELECTED = '#bfe3cc'

type Props = {
  stores: Store[]
  entranceDoor?: Door
  entranceLabel: string
  selected?: Store
  directions?: Directions
  steps: Step[]
  activeStep: number | null
  onSelectStore: (store: Store) => void
  /** Screen pixels covered by the panel, so the camera frames the route in the visible area. */
  inset: { top: number; right: number; bottom: number; left: number }
}

/**
 * Everything drawn on the map. Lives inside <MapView> so it can use the map instance;
 * React state stays in App and flows in as props.
 */
export function MapLayer({ stores, entranceDoor, entranceLabel, selected, directions, steps, activeStep, onSelectStore, inset }: Props) {
  const { mapView, mapData } = useMap()
  const storesRef = useRef(stores)
  storesRef.current = stores
  const onSelectRef = useRef(onSelectStore)
  onSelectRef.current = onSelectStore

  // Stores: labels, tap targets, a calm fill.
  useEffect(() => {
    const labels = stores.map((s) => {
      mapView.updateState(s.space, { interactive: true, hoverColor: STORE_HOVER, color: STORE_FILL })
      return mapView.Labels.add(s.space, s.displayName, { interactive: true, appearance: { color: '#334155' } })
    })
    const onClick = (e: { spaces?: Space[] }) => {
      const space = e.spaces?.[0]
      const hit = space && storesRef.current.find((s) => s.space.id === space.id)
      if (hit) onSelectRef.current(hit)
    }
    mapView.on('click', onClick)
    return () => {
      labels.forEach((l) => mapView.Labels.remove(l))
      mapView.off('click', onClick)
    }
  }, [mapView, stores])

  // "You are here" at the chosen parking entrance.
  useEffect(() => {
    if (!entranceDoor) return
    const marker = mapView.Markers.add(entranceDoor.center, youAreHereHtml(entranceLabel), { rank: 'always-visible', placement: 'center' })
    return () => mapView.Markers.remove(marker)
  }, [mapView, entranceDoor, entranceLabel])

  // Selected store highlight.
  useEffect(() => {
    if (!selected) return
    mapView.updateState(selected.space, { color: SELECTED })
    return () => mapView.updateState(selected.space, { color: STORE_FILL })
  }, [mapView, selected])

  // Route: draw, then frame the whole route.
  useEffect(() => {
    if (!directions) return
    let cancelled = false
    mapView.Navigation.draw(directions, {
      pathOptions: { color: ROUTE, accentColor: '#ffffff', displayArrowsOnPath: true, animateArrowsOnPath: true },
      markerOptions: { departureColor: BRAND, destinationColor: BRAND },
      createMarkers: { departure: false, destination: true, connection: false },
    }).then(() => {
      if (!cancelled) void mapView.Camera.focusOn(directions.coordinates, { screenOffsets: inset, duration: 700 })
    })
    return () => {
      cancelled = true
      mapView.Navigation.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-framing on inset change is handled below
  }, [mapView, directions])

  // Active step: move the camera to it and drop a small marker.
  useEffect(() => {
    if (activeStep === null || !steps[activeStep]) return
    const step = steps[activeStep]
    const next = steps[activeStep + 1]
    const targets: Coordinate[] = next ? [step.coordinate, next.coordinate] : [step.coordinate]
    void mapView.Camera.focusOn(targets, { screenOffsets: inset, duration: 600, maxZoomLevel: 21 })
    const marker = mapView.Markers.add(step.coordinate, stepDotHtml(activeStep + 1), { rank: 'always-visible', placement: 'center' })
    return () => mapView.Markers.remove(marker)
  }, [mapView, steps, activeStep, inset])

  // Idle: frame the entrance and the mall.
  useEffect(() => {
    if (directions || !entranceDoor) return
    const floor = mapData.getByType('floor')[0]
    void mapView.Camera.focusOn(floor, { screenOffsets: inset, duration: 600 })
  }, [mapView, mapData, directions, entranceDoor, inset])

  return null
}

function youAreHereHtml(label: string) {
  return `<div class="gf-yah" role="img" aria-label="You are here: ${escapeHtml(label)}">
    <span class="gf-yah-pulse"></span><span class="gf-yah-dot"></span>
    <span class="gf-yah-tag">You are here</span>
  </div>`
}

function stepDotHtml(n: number) {
  return `<div class="gf-step-dot">${n}</div>`
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
