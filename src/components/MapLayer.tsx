import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { useMap } from '@mappedin/react-sdk'
import type { Coordinate, Directions, Space } from '@mappedin/mappedin-js'
import { hereCoordinate, type Here } from '../lib/here'
import type { Store } from '../lib/stores'
import { GROUP_COLOR } from '../lib/colors'
import type { Step } from '../lib/steps'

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

/** What the map-controls card can ask of the map. */
export type MapActions = { zoom: (delta: number) => void }
/** Time the map gets to build tiles and labels before the first camera animation. */
const FIRST_MOVE_DELAY_MS = 750
/** Collapses bursts of idle reframes (resize, rotation, panel changes) into one move. */
const IDLE_DEBOUNCE_MS = 120

type Props = {
  stores: Store[]
  /** Where the visitor is: the parking entrance or the store they arrived at. */
  here?: Here
  selected?: Store
  /** One Directions, or the legs of a scenic route in walking order. */
  directions?: readonly Directions[]
  steps: Step[]
  activeStep: number | null
  onSelectStore: (store: Store) => void
  /** Screen pixels covered by the panel, so the camera frames the route in the visible area. */
  inset: { top: number; right: number; bottom: number; left: number }
  /** Bumped by the recentre button: re-runs the current idle or route framing. */
  recenterKey: number
  /** Filled with the map's zoom action so controls outside <MapView> can use it. */
  actionsRef: MutableRefObject<MapActions | null>
  /** Tilt the camera (40°) while stepping through directions; off keeps it top-down. */
  tilt3d: boolean
  /** Low, close "standing in the corridor" camera at each step. */
  walkingView: boolean
  /** Grey out the walked part of the route while stepping. */
  showProgress: boolean
}

/**
 * Everything drawn on the map. Lives inside <MapView> so it can use the map instance;
 * React state stays in App and flows in as props.
 */
export function MapLayer({ stores, here, selected, directions, steps, activeStep, onSelectStore, inset, recenterKey, actionsRef, tilt3d, walkingView, showProgress }: Readonly<Props>) {
  const { mapView } = useMap()
  const storesRef = useRef(stores)
  storesRef.current = stores
  const onSelectRef = useRef(onSelectStore)
  onSelectRef.current = onSelectStore

  // Overview orientation: from the parking entrance, face the mall, so the entrance the visitor
  // chose sits at the bottom of the screen, nearest them. At a store, north-up.
  const overviewBearing = useMemo(() => {
    if (here?.kind !== 'entrance' || stores.length === 0) return 0
    return bearingBetween(here.door.center, centroid(stores.map((s) => (s.space as Space).center)))
  }, [here, stores])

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
    if (import.meta.env.DEV) (window as unknown as { __mapView?: unknown }).__mapView = mapView
  }, [mapView])

  // Stores: labels, tap targets, a calm fill.
  useEffect(() => {
    const labels = stores.map((s) => {
      mapView.updateState(s.space, { interactive: true, hoverColor: STORE_HOVER, color: GROUP_COLOR[s.group] })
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

  // "You are here": the parking entrance, or the store the visitor arrived at.
  useEffect(() => {
    if (!here) return
    const marker = mapView.Markers.add(hereCoordinate(here), youAreHereHtml(here.label), { rank: 'always-visible', placement: 'center' })
    return () => mapView.Markers.remove(marker)
  }, [mapView, here])

  // Highlight the destination store (and the store the visitor is at). Parking has no fill.
  useEffect(() => {
    const marked = [selected, here?.kind === 'store' ? here.store : undefined].filter((s): s is Store => !!s && s.kind !== 'parking')
    marked.forEach((s) => mapView.updateState(s.space as Space, { color: SELECTED }))
    return () => marked.forEach((s) => mapView.updateState(s.space as Space, { color: GROUP_COLOR[s.group] }))
  }, [mapView, selected, here])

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
    const heading = prev ? bearingBetween(prev.coordinate, step.coordinate) : next ? bearingBetween(step.coordinate, next.coordinate) : 0
    const targets: Coordinate[] = [prev?.coordinate, step.coordinate, next?.coordinate].filter((c): c is Coordinate => !!c)
    if (walkingView) {
      // Stand a little before the step, facing it, so the turn is just ahead on screen.
      void mapView.Camera.focusOn(step.coordinate, { screenOffsets: inset, duration: 900, minZoomLevel: WALK_ZOOM, maxZoomLevel: WALK_ZOOM, bearing: heading, pitch: WALK_PITCH })
    } else {
      void mapView.Camera.focusOn(targets, { screenOffsets: inset, duration: 700, maxZoomLevel: 20.5, bearing: heading, pitch: tilt3d ? 40 : 0 })
    }
    const marker = mapView.Markers.add(step.coordinate, stepDotHtml(activeStep + 1), { rank: 'always-visible', placement: 'center' })
    return () => mapView.Markers.remove(marker)
  }, [mapView, directions, steps, activeStep, inset, overviewBearing, recenterKey, tilt3d, walkingView])

  // Route progress: grey from the start to the current step. Cleared when stepping ends.
  useEffect(() => {
    if (!directions || !showProgress || activeStep === null || activeStep === 0 || !steps[activeStep] || !steps[0]) return
    try {
      mapView.Navigation.highlightPathSection(steps[0].coordinate, steps[activeStep].coordinate, { color: WALKED, displayArrowsOnPath: false, animationDuration: 500 })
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
        void mapView.Camera.focusOn(here.store.space, { screenOffsets: inset, duration: 900, bearing: 0, pitch: 0, maxZoomLevel: 19.5 })
      } else {
        void mapView.Camera.focusOn(stores.map((s) => s.space), { screenOffsets: inset, duration: 900, bearing: overviewBearing, pitch: 0 })
      }
    }, IDLE_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [mapView, stores, directions, here, inset, settled, overviewBearing, recenterKey])

  return null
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
