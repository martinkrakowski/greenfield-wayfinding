import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { about } from '../config/about'
import type { FarewellTrip } from '../components/FarewellDialog'
import { entrySource, useParkedLocation } from '../hooks/useParkedLocation'
import { useCheckin } from '../hooks/useCheckin'
import { useIntent } from '../hooks/useIntent'
import { useTrips } from '../hooks/useTrips'
import { useVisits } from '../hooks/useVisits'
import type { MapActions, VenueRuntime } from '../map/types'
import { hereTarget, makeHere } from './here'
import { useAcceptPlan, useAddOnTheWay, useArrive, useJourneyControls, useSelect, useStartLoop, useStartTrip, useTripNav, useTripProgress, type JourneyDeps } from './journey'
import type { Source } from './metrics'
import { tripStripFor } from './trips'
import { distanceBetween } from '../map/distance'
import type { VenueSource } from '../map/types'
import { formatWalkOf } from './steps'
import { buildDirectory, type Store } from './stores'
import { useMeasure } from './useMeasure'
import { useNow } from './useNow'
import { usePlanner } from './usePlanner'
import { useSettings, useWalkSpeed } from './settings'
import { useSheet } from './useSheet'
import { useViewport } from './useViewport'
import { useBrowseLoop, useInset, useNearbyViews, useOnTheWaySuggestion, useRouteView, useScenicOffer, useVisitOnArrival } from './wayfinderParts'

/** Collapsed sheet height on phones: the grip, the search row and the "You're at" strip; the next step during a route. */
const PEEK_DIRECTORY_PX = 196
const PEEK_ROUTE_PX = 264

/** The visitor's own screen state: what is open, selected and walked. */
function useScreenState() {
  const { settings } = useSettings()
  const [selected, setSelected] = useState<Store>()
  const [arrivedAt, setArrivedAt] = useState<Store>()
  const [accessible, setAccessible] = useState(settings.stepFree)
  // "Step-free by default" changed in Demo settings: apply it now (React's adjust-on-change pattern).
  const [stepFreeDefault, setStepFreeDefault] = useState(settings.stepFree)
  if (stepFreeDefault !== settings.stepFree) {
    setStepFreeDefault(settings.stepFree)
    setAccessible(settings.stepFree)
  }
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [activeStep, setActiveStep] = useState<number | null>(null)
  const [nearbyOpen, setNearbyOpen] = useState(false)
  /** Set on arrival at the car: the thank-you card, with how the trip ended if there was one. */
  const [farewell, setFarewell] = useState<{ trip?: FarewellTrip }>()
  const [confirmReset, setConfirmReset] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [dealsOpen, setDealsOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [recenterKey, setRecenterKey] = useState(0)
  const [showShopped, setShowShopped] = useState(false)
  const [showTrips, setShowTrips] = useState(false)
  const [goAnywayId, setGoAnywayId] = useState<string>()
  return {
    settings, selected, setSelected, arrivedAt, setArrivedAt, accessible, setAccessible, settingsOpen, setSettingsOpen, activeStep, setActiveStep,
    nearbyOpen, setNearbyOpen, farewell, setFarewell, confirmReset, setConfirmReset, aboutOpen, setAboutOpen, dealsOpen, setDealsOpen,
    collapsed, setCollapsed, recenterKey, setRecenterKey, showShopped, setShowShopped, showTrips, setShowTrips, goAnywayId, setGoAnywayId,
  }
}

/** The bottom sheet, with the entry QR opening it at half height so the intent chips and Discover are visible at once. */
function useWayfinderSheet(selected: Store | undefined) {
  const { height } = useViewport()
  const sheet = useSheet(height, selected ? PEEK_ROUTE_PX : PEEK_DIRECTORY_PX)
  const { setSnap } = sheet
  useEffect(() => {
    if (entrySource === 'qr') setSnap('half')
  }, [setSnap])
  return sheet
}

/** The effective metres from where the visitor is to a store, or Infinity when there is no start. */
function useDistanceFromHere(source: VenueSource, origin: string | undefined, stepFree: boolean) {
  return useCallback((s: Store) => (origin ? distanceBetween(source, origin, s.target, { stepFree }) : Infinity), [origin, source, stepFree])
}

/** The walking time from where the visitor is to a store, at their pace, on the walk they can take. */
function useWalkLabelFromHere(source: VenueSource, origin: string | undefined, stepFree: boolean, speed: number) {
  return useCallback(
    (s: Store) => {
      const walk = origin ? source.walk(origin, s.target, { stepFree }) : undefined
      return walk ? formatWalkOf(walk, speed) : undefined
    },
    [source, origin, stepFree, speed],
  )
}

/** Every piece of state and behaviour the wayfinder screen draws, in one place for its components. */
export function useWayfinder(runtime: VenueRuntime) {
  const { source } = runtime
  const viewport = useViewport()
  const stores = useMemo(() => buildDirectory(source), [source])
  const ui = useScreenState()
  const { settings, selected, arrivedAt, setArrivedAt, activeStep, setActiveStep, goAnywayId, accessible } = ui
  // Measurement: the holdout (`nudged` false) gets no Discover, loop, tier weighting or quiet-biased plans.
  const { nudged, track } = useMeasure()
  // Where the visitor was sent from: the surface of the current selection, and of the trip being walked.
  const sourceRef = useRef<Source>('search')
  const tripSourceRef = useRef<Source>('planner')
  const mapActions = useRef<MapActions | null>(null)
  const forgetArrival = useCallback(() => setArrivedAt(undefined), [setArrivedAt])
  const parkedState = useParkedLocation(source, forgetArrival)
  const { parked, parkedPlace } = parkedState
  const here = useMemo(() => makeHere(arrivedAt, parked.label, parkedPlace, parked.kind), [arrivedAt, parked.label, parkedPlace, parked.kind])
  const origin = here ? hereTarget(here) : undefined
  const sheet = useWayfinderSheet(selected)
  const { visits, setVisits, shopped } = useVisits(stores)
  const tripsState = useTrips()
  const { activeTrip } = tripsState
  const { now, source: clockSource } = useNow()
  const { intent, setIntent } = useIntent(now)
  const { setDealsOpen } = ui
  const checkin = useCheckin(now, settings.variant, () => setDealsOpen(true))
  const walkSpeed = useWalkSpeed()
  const respectHours = settings.respectHours

  const view = useRouteView({ source, stores, origin, here, selected, arrivedAt, goAnywayId, accessible, nudged, track, now, respectHours })
  const { directions, steps } = view
  useEffect(() => setActiveStep(null), [directions, setActiveStep])
  useVisitOnArrival(selected, activeStep, steps.length, view.onList, setVisits)
  const nearby = useNearbyViews({ source, stores, arrivedAt, selected, closedGated: view.closedGated, respectHours, now, nudged, accessible })
  const browseLoop = useBrowseLoop({ nudged, intent, origin, source, stores, respectHours, now, walkSpeed, parkedPlace, arrivedAt, accessible })
  const otw = useOnTheWaySuggestion({ source, stores, origin, hasRoute: !!directions, selected, arrivedAt, activeTrip, respectHours, now, accessible })
  const planner = usePlanner({ stores, now, useAi: settings.planner === 'ai', respectHours, quietBias: nudged })

  const deps: JourneyDeps = {
    source, stores, parked, parkedPlace, arrivedAt, setArrivedAt, selected, setSelected: ui.setSelected, setActiveStep, setCollapsed: ui.setCollapsed,
    setNearbyOpen: ui.setNearbyOpen, setShowShopped: ui.setShowShopped, setShowTrips: ui.setShowTrips, setGoAnywayId: ui.setGoAnywayId,
    setFarewell: ui.setFarewell, setConfirmReset: ui.setConfirmReset, setRecenterKey: ui.setRecenterKey, setSnap: sheet.setSnap, track,
    activeTrip, setActiveTrip: tripsState.setActiveTrip, persistTrip: tripsState.persistTrip, finishTrip: tripsState.finishTrip,
    visits, setVisits, sourceRef, tripSourceRef,
  }
  const { pick, select, detour } = useSelect(deps)
  const startTrip = useStartTrip(deps, pick)
  const startLoop = useStartLoop(deps, browseLoop, startTrip)
  const addOnTheWay = useAddOnTheWay(deps, otw.onTheWay, otw.onTheWayDest, pick)
  const acceptPlan = useAcceptPlan(planner, startTrip)
  const arrive = useArrive(deps)
  const { continueTrip, skipStop } = useTripNav(deps, pick)
  const tripProgress = useTripProgress(deps, continueTrip)
  const controls = useJourneyControls(deps, select, parkedState.changeParked, settings.defaultEntrance)
  const { scenicOffer, changeStep } = useScenicOffer(view, walkSpeed, activeStep, setActiveStep)
  const inset = useInset(viewport.isDesktop, sheet.snappedPx, viewport.width)
  /** Where the active trip stands, for the route panel's strip. */
  const tripStrip = useMemo(() => tripStripFor(activeTrip, stores), [activeTrip, stores])
  // Guest services from the About dialog: the directory place with that name, if the map has it.
  const guestServices = useMemo(() => stores.find((s) => (about.guestServices.placeId ? s.id === about.guestServices.placeId : s.displayName === about.guestServices.placeName)), [stores])
  const distanceFromHere = useDistanceFromHere(source, origin, accessible)
  const walkLabelFromHere = useWalkLabelFromHere(source, origin, accessible, walkSpeed)

  return {
    runtime, source, viewport, stores, ...ui, ...parkedState, ...tripsState, ...view, ...nearby, ...otw, ...controls, nudged, mapActions, sheet, visits, setVisits, shopped,
    now, clockSource, intent, setIntent, checkin, walkSpeed, planner, browseLoop, here, origin, pick, select, detour, startTrip, startLoop, addOnTheWay,
    acceptPlan, arrive, continueTrip, skipStop, tripProgress, scenicOffer, changeStep, inset, tripStrip, guestServices, distanceFromHere, walkLabelFromHere,
  }
}

export type Wayfinder = ReturnType<typeof useWayfinder>
