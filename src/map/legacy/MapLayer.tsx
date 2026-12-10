import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMap } from '@mappedin/react-sdk'
import type { Coordinate, Directions, MapData, Space } from '@mappedin/mappedin-js'
import { GROUP_COLOR } from '../../lib/colors'
import type { Step } from '../../lib/steps'
import type { Store } from '../../lib/stores'
import type { MapCanvasProps } from '../types'
import { toCoordinate, type Place } from './places'

const BRAND = '#13703f'
const ROUTE = '#1d6fe0'
/** The part of the route already walked. */
const WALKED = '#9aa5b1'
/** Walking view: camera pitch (degrees) and how close it gets. */
const WALK_PITCH = 68
const WALK_ZOOM = 21.5
const STORE_HOVER = '#d6e6dc'
const SELECTED = '#6fc58f'
/** Zoom change per tap of the + and − buttons. */
const ZOOM_STEP = 1

/** Time the map gets to build tiles and labels before the first camera animation. */
const FIRST_MOVE_DELAY_MS = 750
/** Collapses bursts of idle reframes (resize, rotation, panel changes) into one move. */
const IDLE_DEBOUNCE_MS = 120

type Props = MapCanvasProps & { mapData: MapData; places: ReadonlyMap<string, Place> }

/**
 * Everything drawn on the map. Lives inside <MapView> so it can use the map instance;
 * React state stays in App and flows in as props.
 */
export function MapLayer({ places, stores, here, selected, route, steps, activeStep, onSelectStore, inset, recenterKey, actionsRef, tilt3d, walkingView, showProgress }: Readonly<Props>) {
  const { mapView } = useMap()
  const directions = route?.native as readonly Directions[] | undefined
  const spaceOf = useCallback((s: Store) => places.get(s.target) as Space, [places])
  const hereCenter = useMemo(() => {
    const hereId = here?.kind === 'entrance' ? here.place : here?.store.target
    return hereId ? places.get(hereId)?.center : undefined
  }, [here, places])
  const storesRef = useRef(stores)
  storesRef.current = stores
  const onSelectRef = useRef(onSelectStore)
  onSelectRef.current = onSelectStore

  // Overview orientation: from the parking entrance, face the mall, so the entrance the visitor
  // chose sits at the bottom of the screen, nearest them. At a store, north-up.
  const overviewBearing = useMemo(() => {
    if (here?.kind !== 'entrance' || stores.length === 0 || !hereCenter) return 0
    return bearingBetween(hereCenter, centroid(stores.map((s) => spaceOf(s).center)))
  }, [here, hereCenter, stores, spaceOf])

  useEffect(() => {
    actionsRef.current = {
      zoom: (delta) => void mapView.Camera.animateTo({ zoomLevel: mapView.Camera.zoomLevel + delta * ZOOM_STEP }, { duration: 250 }),
    }
    return () => {
      actionsRef.current = null
    }
  }, [mapView, actionsRef])

  // Keep Mappedin's watermark visible beside our UI rather than under it: the SDK puts it
  // bottom-left, which the desktop panel and the phone sheet cover. It follows the same inset
  // the camera uses, so it moves with the panel and the sheet.
  useEffect(() => {
    mapView.updateWatermark({
      position: 'bottom-left',
      padding: { left: Math.max(16, inset.left - 32), bottom: Math.max(16, inset.bottom - 8) },
    })
  }, [mapView, inset])

  // Dev only: expose the map for debugging in the console (not in production builds).
  useEffect(() => {
    if (import.meta.env.DEV) (globalThis as unknown as { __mapView?: unknown }).__mapView = mapView
  }, [mapView])

  // Stores: labels, tap targets, a calm fill.
  useEffect(() => {
    const labels = stores.map((s) => {
      const space = spaceOf(s)
      mapView.updateState(space, { interactive: true, hoverColor: STORE_HOVER, color: GROUP_COLOR[s.group] })
      return mapView.Labels.add(space, s.displayName, { interactive: true, appearance: { color: '#334155' } })
    })
    const onClick = (e: { spaces?: Space[] }) => {
      const space = e.spaces?.[0]
      const hit = space && storesRef.current.find((s) => s.spaceId === space.id)
      if (hit) onSelectRef.current(hit)
    }
    mapView.on('click', onClick)
    return () => {
      labels.forEach((l) => mapView.Labels.remove(l))
      mapView.off('click', onClick)
    }
  }, [mapView, stores, spaceOf])

  // "You are here": the parking entrance, or the store the visitor arrived at.
  useEffect(() => {
    if (!here || !hereCenter) return
    const marker = mapView.Markers.add(hereCenter, youAreHereHtml(here.label), { rank: 'always-visible', placement: 'center' })
    return () => mapView.Markers.remove(marker)
  }, [mapView, here, hereCenter])

  // Highlight the destination store (and the store the visitor is at). Parking has no fill.
  useEffect(() => {
    const marked = [selected, here?.kind === 'store' ? here.store : undefined].filter((s): s is Store => !!s && s.kind !== 'parking')
    marked.forEach((s) => mapView.updateState(spaceOf(s), { color: SELECTED }))
    return () => marked.forEach((s) => mapView.updateState(spaceOf(s), { color: GROUP_COLOR[s.group] }))
  }, [mapView, selected, here, spaceOf])

  // Route: draw, then frame the whole route.
  useEffect(() => {
    if (!directions) return
    let cancelled = false
    mapView.Navigation.draw([...directions], {
      pathOptions: { color: ROUTE, accentColor: '#ffffff', displayArrowsOnPath: true, animateArrowsOnPath: true },
      markerOptions: { departureColor: BRAND, destinationColor: BRAND },
      createMarkers: { departure: false, destination: true, connection: false },
    }).catch(() => {
      if (!cancelled) mapView.Navigation.clear()
    })
    return () => {
      cancelled = true
      mapView.Navigation.clear()
    }
  }, [mapView, directions])

  // Active step: face the walking direction ("heads-up", like car navigation) so
  // "turn left" is a turn to the screen's left; mark the step with a numbered dot.
  // Leaving step mode returns to the north-up overview of the whole route.
  useEffect(() => {
    if (!directions) return
    if (activeStep === null || !steps[activeStep]) {
      void mapView.Camera.focusOn(directions.flatMap((d) => d.coordinates), { screenOffsets: inset, duration: 600, bearing: overviewBearing, pitch: 0 })
      return
    }
    const step = steps[activeStep]
    const next = steps[activeStep + 1]
    const prev = steps[activeStep - 1]
    // Face the direction you walk IN to the step ("walk 9 m, then turn right"), so the
    // turn appears on the matching side of the screen. The first step faces its way out.
    const heading = headingTo(prev, step, next)
    const targets: Coordinate[] = [prev, step, next].filter((s) => !!s).map((s) => toCoordinate(s.at))
    if (walkingView) {
      // Stand a little before the step, facing it, so the turn is just ahead on screen.
      void mapView.Camera.focusOn(toCoordinate(step.at), { screenOffsets: inset, duration: 900, minZoomLevel: WALK_ZOOM, maxZoomLevel: WALK_ZOOM, bearing: heading, pitch: WALK_PITCH })
    } else {
      void mapView.Camera.focusOn(targets, { screenOffsets: inset, duration: 700, maxZoomLevel: 20.5, bearing: heading, pitch: tilt3d ? 40 : 0 })
    }
    const marker = mapView.Markers.add(toCoordinate(step.at), stepDotHtml(activeStep + 1), { rank: 'always-visible', placement: 'center' })
    return () => mapView.Markers.remove(marker)
  }, [mapView, directions, steps, activeStep, inset, overviewBearing, recenterKey, tilt3d, walkingView])

  // Route progress: grey from the start to the current step. Cleared when stepping ends.
  useEffect(() => {
    if (!directions || !showProgress || activeStep === null || activeStep === 0 || !steps[activeStep] || !steps[0]) return
    try {
      mapView.Navigation.highlightPathSection(toCoordinate(steps[0].at), toCoordinate(steps[activeStep].at), { color: WALKED, displayArrowsOnPath: false, animationDuration: 500 })
    } catch {
      return
    }
    return () => mapView.Navigation.clearHighlightedPathSection()
  }, [mapView, directions, steps, activeStep, showProgress])

  // Let the map settle before the first camera move. Animating while it is still building tiles
  // and labels stutters and visibly snaps into place several times.
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), FIRST_MOVE_DELAY_MS)
    return () => clearTimeout(t)
  }, [mapView])

  // Idle: after arriving, stay on the store the visitor is at (that is where they are);
  // otherwise frame the whole mall, not the surrounding streets. North-up either way.
  // Debounced, so a burst of changes (resize, rotation, panel height) becomes one smooth move.
  useEffect(() => {
    if (directions || !settled) return
    const t = setTimeout(() => {
      if (here?.kind === 'store') {
        void mapView.Camera.focusOn(spaceOf(here.store), { screenOffsets: inset, duration: 900, bearing: 0, pitch: 0, maxZoomLevel: 19.5 })
      } else {
        void mapView.Camera.focusOn(stores.map((x) => spaceOf(x)), { screenOffsets: inset, duration: 900, bearing: overviewBearing, pitch: 0 })
      }
    }, IDLE_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [mapView, stores, spaceOf, directions, here, inset, settled, overviewBearing, recenterKey])

  return null
}

/** The compass bearing to walk in to reach a step: in from the previous one, else out toward the next. */
function headingTo(prev: Step | undefined, step: Step, next: Step | undefined): number {
  if (prev) return bearingBetween(toCoordinate(prev.at), toCoordinate(step.at))
  if (next) return bearingBetween(toCoordinate(step.at), toCoordinate(next.at))
  return 0
}

/** The average position of a set of coordinates (fine at the scale of one building). */
function centroid(cs: Coordinate[]): Coordinate {
  const lat = cs.reduce((a, c) => a + c.latitude, 0) / cs.length
  const lon = cs.reduce((a, c) => a + c.longitude, 0) / cs.length
  return { latitude: lat, longitude: lon } as Coordinate
}

/** Compass bearing in degrees (0 = north, clockwise) from a to b. */
function bearingBetween(a: Coordinate, b: Coordinate): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const φ1 = toRad(a.latitude), φ2 = toRad(b.latitude), Δλ = toRad(b.longitude - a.longitude)
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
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
