import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Route, Venue } from '@wayfind-sdk/core'
import { BLANK_STYLE, fitFeatures, fitRoute, focusManeuver, type MarkerConstructor, type VenueClickEvent, type VenueMapController } from '@wayfind-sdk/maplibre'
import { RouteLayer, VenueMapView, WayfindProvider, useVenueMap, type CreatedMap } from '@wayfind-sdk/react'
import { GROUP_COLOR } from '../../lib/colors'
import { hereTarget } from '../../lib/here'
import type { MapActions, MapCanvasProps, RawStep } from '../types'
import { createHoverPredicate, createLabeler, FIRST_MOVE_DELAY_MS, LABEL_LOCALES, LABEL_MIN_ZOOM, IDLE_DEBOUNCE_MS, listedSteps, MAX_PITCH, overviewBearing, progressM, SCENE_THEME, stepManeuvers, TILT_PITCH, WALK_PITCH } from './scene'

const CANVAS_STYLE = { width: '100%', height: '100%' } as const
const FIT_PADDING_PX = 40
const ZOOM_DURATION_MS = 250
const OVERVIEW_MS = 600
const STEP_MS = 700
const WALKING_MS = 900
const IDLE_MS = 900
const STORE_MAX_ZOOM = 19.5
/** maplibre's Marker takes a narrower anchor type than the SDK's structural one. */
const MARKER = maplibregl.Marker as unknown as MarkerConstructor

type Props = MapCanvasProps & { venue: Venue }
type Inset = MapCanvasProps['inset']

/** Gives each store its group colour once, and fills the selected store and the one the visitor is at. */
function SpaceStates({ stores, here, selected }: Readonly<Pick<MapCanvasProps, 'stores' | 'here' | 'selected'>>): null {
  const controller = useVenueMap()
  useEffect(() => {
    if (!controller) return undefined
    const painted = stores.filter((s) => s.spaceId && s.kind !== 'parking')
    for (const s of painted) controller.setSpaceState(s.spaceId as string, { color: GROUP_COLOR[s.group] })
    return () => {
      for (const s of painted) controller.setSpaceState(s.spaceId as string, { color: null })
    }
  }, [controller, stores])
  const hereStore = here?.kind === 'store' ? here.store : undefined
  useEffect(() => {
    if (!controller) return undefined
    const marked = [selected, hereStore].flatMap((s) => (s?.spaceId && s.kind !== 'parking' ? [s.spaceId] : []))
    for (const id of marked) controller.setSpaceState(id, { selected: true })
    return () => {
      for (const id of marked) controller.setSpaceState(id, { selected: false })
    }
  }, [controller, selected, hereStore])
  return null
}

function youAreHereElement(label: string): HTMLElement {
  const root = document.createElement('div')
  root.className = 'gf-yah'
  root.setAttribute('role', 'img')
  root.setAttribute('aria-label', `You are here: ${label}`)
  for (const [tag, className, text] of [['span', 'gf-yah-pulse', ''], ['span', 'gf-yah-dot', ''], ['span', 'gf-yah-tag', 'You are here']] as const) {
    const child = document.createElement(tag)
    child.className = className
    child.textContent = text
    root.append(child)
  }
  return root
}

function stepDotElement(n: number): HTMLElement {
  const dot = document.createElement('div')
  dot.className = 'gf-step-dot'
  dot.textContent = String(n)
  return dot
}

/** "You are here" and the active step's dot; both hide while another level is shown. */
function Markers({ venue, here, steps, activeStep }: Readonly<{ venue: Venue; here: MapCanvasProps['here']; steps: readonly RawStep[]; activeStep: number | null }>): null {
  const controller = useVenueMap()
  const herePoint = here ? venue.pointOf(hereTarget(here)) : undefined
  const hereLabel = here?.label
  useEffect(() => {
    if (!controller || !herePoint || !hereLabel) return undefined
    const handle = controller.addMarker({ at: herePoint, element: youAreHereElement(hereLabel) })
    return () => handle.remove()
  }, [controller, herePoint, hereLabel])
  const step = activeStep === null ? undefined : steps[activeStep]
  useEffect(() => {
    if (!controller || !step || activeStep === null) return undefined
    const handle = controller.addMarker({ at: step.at, element: stepDotElement(activeStep + 1) })
    return () => handle.remove()
  }, [controller, step, activeStep])
  return null
}

/** Lets the map settle before the first camera move: animating while it builds tiles snaps visibly. */
function useSettled(controller: VenueMapController | null): boolean {
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    if (!controller) return undefined
    const t = setTimeout(() => setSettled(true), FIRST_MOVE_DELAY_MS)
    return () => clearTimeout(t)
  }, [controller])
  return settled
}

type CameraProps = Readonly<{
  venue: Venue
  levelId: string
  route?: Route
  steps: readonly RawStep[]
  activeStep: number | null
  here: MapCanvasProps['here']
  inset: Inset
  recenterKey: number
  tilt3d: boolean
  walkingView: boolean
}>

/**
 * Overview of the route, or the active step: heads-up, or standing in the corridor in the walking view.
 * The overview follows the shown level; a step does not, so a level the visitor taps while stepping is
 * not undone by the step's own camera move.
 */
function useRouteCamera(controller: VenueMapController | null, p: CameraProps, bearing: number): void {
  const { route, steps, activeStep, inset, recenterKey, tilt3d, walkingView, levelId } = p
  const maneuvers = useMemo(() => stepManeuvers(steps), [steps])
  const stepping = activeStep !== null && maneuvers[activeStep] !== undefined
  const levelRef = useRef(levelId)
  useEffect(() => {
    levelRef.current = levelId
  }, [levelId])
  useEffect(() => {
    if (!controller || !route || stepping) return
    controller.setLevel(levelId)
    fitRoute(controller, route, { padding: inset, bearingDeg: bearing, pitchDeg: 0, durationMs: OVERVIEW_MS, levelId })
  }, [controller, route, stepping, inset, bearing, recenterKey, levelId])
  useEffect(() => {
    if (!controller || !route || !stepping || activeStep === null) return
    controller.setLevel(levelRef.current)
    const mode = walkingView ? 'walking' : 'heads-up'
    const pitchDeg = walkingView ? WALK_PITCH : headsUpPitch(tilt3d)
    focusManeuver(controller, maneuvers, activeStep, { mode, padding: inset, pitchDeg, durationMs: walkingView ? WALKING_MS : STEP_MS })
  }, [controller, route, maneuvers, stepping, activeStep, inset, recenterKey, tilt3d, walkingView])
}

function headsUpPitch(tilt3d: boolean): number {
  return tilt3d ? TILT_PITCH : 0
}

/** With no route: stay on the store the visitor is at, else frame the level. North-up unless coming from an entrance. */
function useIdleCamera(controller: VenueMapController | null, p: CameraProps, bearing: number): void {
  const { venue, route, here, inset, recenterKey, levelId } = p
  const settled = useSettled(controller)
  const hereSpace = here?.kind === 'store' ? here.store.spaceId : undefined
  useEffect(() => {
    if (!controller || route || !settled) return undefined
    const t = setTimeout(() => {
      controller.setLevel(levelId)
      if (hereSpace && venue.space(hereSpace)?.levelId === levelId) {
        fitFeatures(controller, [hereSpace], { padding: inset, maxZoom: STORE_MAX_ZOOM, bearingDeg: 0, pitchDeg: 0, durationMs: IDLE_MS })
        return
      }
      const [west, south, east, north] = venue.bounds(levelId)
      controller.map.fitBounds([[west, south], [east, north]], { padding: inset, bearing, pitch: 0, duration: IDLE_MS })
    }, IDLE_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [controller, venue, route, hereSpace, inset, bearing, recenterKey, levelId, settled])
}

/** All camera moves of the canvas. Debounced when idle, so a burst of resizes becomes one move. */
function Camera(props: CameraProps): null {
  const controller = useVenueMap()
  const bearing = overviewBearing(props.venue, props.here, props.levelId)
  useRouteCamera(controller, props, bearing)
  useIdleCamera(controller, props, bearing)
  return null
}

/** Gives the controls card the map's zoom action. */
function ZoomBridge({ actionsRef }: Readonly<{ actionsRef: MutableRefObject<MapActions | null> }>): null {
  const controller = useVenueMap()
  useEffect(() => {
    if (!controller) return undefined
    const { map } = controller
    actionsRef.current = { zoom: (delta) => map.easeTo({ zoom: map.getZoom() + delta, duration: ZOOM_DURATION_MS }) }
    return () => {
      actionsRef.current = null
    }
  }, [controller, actionsRef])
  return null
}

/**
 * The map of the new SDK at parity with the old one: the venue's levels and spaces, labels, group colours,
 * the route with its progress, markers, the camera, and a level shown from outside.
 */
export function MapCanvas({ venue, stores, here, selected, route, activeStep, onSelectStore, inset, recenterKey, actionsRef, tilt3d, walkingView, showProgress, levelId, onLevelChange }: Readonly<Props>) {
  // The worker is bundled as a same-origin file, so nothing is fetched from a CDN.
  const createMap = useCallback(
    (container: HTMLElement): CreatedMap => {
      maplibregl.setWorkerUrl(workerUrl)
      const [west, south, east, north] = venue.bounds(venue.defaultLevelId)
      return new maplibregl.Map({
        container,
        style: BLANK_STYLE as maplibregl.StyleSpecification,
        bounds: [[west, south], [east, north]],
        fitBoundsOptions: { padding: FIT_PADDING_PX },
        maxPitch: MAX_PITCH,
        attributionControl: false,
        fadeDuration: 0,
      })
    },
    [venue],
  )
  const labels = useMemo(() => createLabeler(venue), [venue])
  const attachOptions = useMemo(() => ({ hover: createHoverPredicate(venue), labelMinZoom: LABEL_MIN_ZOOM, labelLocales: LABEL_LOCALES }), [venue])
  const onClick = useCallback(
    (event: VenueClickEvent) => {
      const id = event.occupants[0]?.id
      const store = stores.find((s) => s.id === id)
      if (store) onSelectStore(store)
    },
    [stores, onSelectStore],
  )
  const native = route?.native as Route | undefined
  const listed = useMemo(() => listedSteps(route), [route])
  const progress = showProgress ? progressM(listed, activeStep) : null
  return (
    <WayfindProvider venue={venue}>
      <VenueMapView createMap={createMap} Marker={MARKER} levelId={levelId} onLevelChange={onLevelChange} theme={SCENE_THEME} labels={labels} attachOptions={attachOptions} onClick={onClick} style={CANVAS_STYLE}>
        <RouteLayer route={native ?? null} progressM={progress} />
        <SpaceStates stores={stores} here={here} selected={selected} />
        <Markers venue={venue} here={here} steps={listed} activeStep={activeStep} />
        <Camera venue={venue} levelId={levelId} route={native} steps={listed} activeStep={activeStep} here={here} inset={inset} recenterKey={recenterKey} tilt3d={tilt3d} walkingView={walkingView} />
        <ZoomBridge actionsRef={actionsRef} />
      </VenueMapView>
    </WayfindProvider>
  )
}
