import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import fontUrl from '@wayfind-sdk/maplibre/fonts/wayfind-sans.woff2?url'
import type { Route, Venue } from '@wayfind-sdk/core'
import { attachCamera, cartographyMapOptions, createRouteController, focusManeuver, lightTheme, type CameraDirector, type MarkerConstructor, type RouteController, type VenueClickEvent, type VenueMapController } from '@wayfind-sdk/maplibre'
import { basemapMapOptions, basemapTheme } from '@wayfind-sdk/maplibre/basemap'
import { VenueMapView, WayfindProvider, useVenueMap, type CreatedMap } from '@wayfind-sdk/react'
import { GROUP_COLOR } from '../../lib/colors'
import { hereTarget } from '../../lib/here'
import type { MapActions, MapCanvasProps, RawStep } from '../types'
import { createHoverPredicate, createLabeler, FIRST_MOVE_DELAY_MS, fittingBearing, LABEL_LOCALES, LABEL_MIN_ZOOM, IDLE_DEBOUNCE_MS, listedSteps, MAX_PITCH, overviewBearing, progressM, SCENE_THEME, stepManeuvers, TILT_PITCH, WALK_PITCH } from './scene'

/** The street map's own muted style; the app has no dark mode. Its attribution control is always on. */
const BASEMAP = basemapMapOptions({ tone: 'light', fontUrl })
const CARTOGRAPHY = { theme: basemapTheme(lightTheme) }
const CANVAS_STYLE = { width: '100%', height: '100%' } as const
const FIT_PADDING_PX = 40
/** The level switcher and the map controls sit on the right edge; framing keeps clear of them. */
const CONTROLS_CLEARANCE_PX = 72
const ZOOM_DURATION_MS = 250
const STEP_MS = 700
const WALKING_MS = 900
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

/** The route as part of the 3D scene: under the blocks, with an x-ray copy, chevrons and an animated walked part. */
function RouteScene({ route, progressM: walkedM }: Readonly<{ route: Route | undefined; progressM: number | null }>): null {
  const controller = useVenueMap()
  const tracking = walkedM !== null
  const drawn = useRef<RouteController | null>(null)
  useEffect(() => {
    if (!controller) return undefined
    const scene = createRouteController(controller)
    drawn.current = scene
    return () => {
      drawn.current = null
      scene.destroy()
    }
  }, [controller])
  useEffect(() => {
    if (route) drawn.current?.showRoute(route, { showWalked: tracking })
    else drawn.current?.clearRoute()
  }, [controller, route, tracking])
  useEffect(() => {
    if (route && walkedM !== null) drawn.current?.setRouteProgress(walkedM / Math.max(route.distanceM, 1))
  }, [controller, route, walkedM])
  return null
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
function useRouteCamera(director: CameraDirector | null, controller: VenueMapController | null, p: CameraProps, bearing: number): void {
  const { route, steps, activeStep, inset, recenterKey, tilt3d, walkingView, levelId } = p
  const maneuvers = useMemo(() => stepManeuvers(steps), [steps])
  const stepping = activeStep !== null && maneuvers[activeStep] !== undefined
  const levelRef = useRef(levelId)
  useEffect(() => {
    levelRef.current = levelId
  }, [levelId])
  useEffect(() => {
    if (!controller || !director || !route || stepping) return
    controller.setLevel(levelId)
    director.setRoute(route)
    director.frameRoute({ bearing }).catch(() => undefined)
  }, [controller, director, route, stepping, inset, bearing, recenterKey, levelId])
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

/** The SDK's camera director for the map, kept in step with the area the panel leaves visible. */
function useDirector(controller: VenueMapController | null, inset: Inset): CameraDirector | null {
  const [director, setDirector] = useState<CameraDirector | null>(null)
  const insetRef = useRef(inset)
  useEffect(() => {
    insetRef.current = inset
  }, [inset])
  useEffect(() => {
    if (!controller) return undefined
    const made = attachCamera(controller, { padding: insetRef.current })
    setDirector(made)
    return () => {
      made.destroy()
      setDirector(null)
    }
  }, [controller])
  useEffect(() => {
    director?.setPadding(inset, { reframe: false })
  }, [director, inset])
  return director
}

/**
 * With no route: stay on the store the visitor is at, else frame the level in the visible area at the
 * director's overview pitch. North-up unless coming from an entrance.
 */
function useIdleCamera(director: CameraDirector | null, controller: VenueMapController | null, p: CameraProps, bearing: number): void {
  const { venue, route, here, inset, recenterKey, levelId } = p
  const settled = useSettled(controller)
  const hereSpace = here?.kind === 'store' ? here.store.spaceId : undefined
  useEffect(() => {
    if (!controller || !director || route || !settled) return undefined
    const t = setTimeout(() => {
      controller.setLevel(levelId)
      if (hereSpace && venue.space(hereSpace)?.levelId === levelId) {
        director.frameUnit(hereSpace).catch(() => undefined)
        return
      }
      const { clientWidth: width, clientHeight: height } = (controller.map as unknown as maplibregl.Map).getContainer()
      const pitch = director.tokens.camera.overview.pitch
      const fitted = fittingBearing(venue, levelId, bearing, { viewport: { width, height }, padding: inset, pitch })
      director.frameVenue({ bearing: fitted }).catch(() => undefined)
    }, IDLE_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [controller, director, venue, route, hereSpace, inset, bearing, recenterKey, levelId, settled])
}

/** All camera moves of the canvas. Debounced when idle, so a burst of resizes becomes one move. */
function Camera(props: CameraProps): null {
  const controller = useVenueMap()
  const bearing = overviewBearing(props.venue, props.here, props.levelId)
  const director = useDirector(controller, props.inset)
  useRouteCamera(director, controller, props, bearing)
  useIdleCamera(director, controller, props, bearing)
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
export function MapCanvas({ venue, stores, here, selected, route, activeStep, onSelectStore, inset: panelInset, recenterKey, actionsRef, tilt3d, walkingView, showProgress, levelId, onLevelChange }: Readonly<Props>) {
  // The worker is bundled as a same-origin file, so nothing is fetched from a CDN.
  const createMap = useCallback(
    (container: HTMLElement): CreatedMap => {
      maplibregl.setWorkerUrl(workerUrl)
      const [west, south, east, north] = venue.bounds(venue.defaultLevelId)
      return new maplibregl.Map({
        container,
        ...cartographyMapOptions(),
        ...(BASEMAP as unknown as Partial<maplibregl.MapOptions>),
        bounds: [[west, south], [east, north]],
        fitBoundsOptions: { padding: FIT_PADDING_PX },
        maxPitch: MAX_PITCH,
        fadeDuration: 0,
      })
    },
    [venue],
  )
  const inset = useMemo(() => ({ ...panelInset, right: Math.max(panelInset.right, CONTROLS_CLEARANCE_PX) }), [panelInset])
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
      <VenueMapView createMap={createMap} Marker={MARKER} cartography={CARTOGRAPHY} levelId={levelId} onLevelChange={onLevelChange} theme={SCENE_THEME} labels={labels} attachOptions={attachOptions} onClick={onClick} style={CANVAS_STYLE}>
        <RouteScene route={native} progressM={progress} />
        <SpaceStates stores={stores} here={here} selected={selected} />
        <Markers venue={venue} here={here} steps={listed} activeStep={activeStep} />
        <Camera venue={venue} levelId={levelId} route={native} steps={listed} activeStep={activeStep} here={here} inset={inset} recenterKey={recenterKey} tilt3d={tilt3d} walkingView={walkingView} />
        <ZoomBridge actionsRef={actionsRef} />
      </VenueMapView>
    </WayfindProvider>
  )
}
