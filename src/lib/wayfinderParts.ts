import { useCallback, useEffect, useMemo } from 'react'
import type { NearbyItem } from '../components/NearbyDialog'
import type { VenueSource } from '../map/types'
import { PANEL_W } from '../components/PanelShell'
import { alternativesTo, nearbyStores, nearestRestroom } from './here'
import { recordVisit } from './history'
import { openStatus } from './hours'
import { recentExposure } from './exposure'
import { buildLoop } from './loop'
import { mallDay } from './hours'
import type { Trip } from './plan'
import { routeSteps } from './steps'
import { scenicLabel } from './scenic'
import type { Here } from './here'
import type { Store } from './stores'
import type { TrackedEvent } from './metrics'
import { useOnTheWay } from './useOnTheWay'
import { useRoute } from './useRoute'
import { useScenic } from './useScenic'
import type { Intent } from '../config/intents'

/** The browsing loop's walking budget, in minutes. */
const LOOP_BUDGET_MIN = 15

type RouteViewArgs = {
  source: VenueSource
  stores: Store[]
  origin?: string
  here?: Here
  selected?: Store
  arrivedAt?: Store
  goAnywayId?: string
  accessible: boolean
  nudged: boolean
  track: (e: TrackedEvent) => void
  now: Date
  respectHours: boolean
}

/** The route on screen for the selection, with the opening-hours gate and the scenic offer. */
export function useRouteView(a: RouteViewArgs) {
  const { source, stores, origin, here, selected, arrivedAt, goAnywayId, accessible, nudged, track, now, respectHours } = a
  const onList = !!selected && stores.some((s) => s.id === selected.id)
  const selectedStatus = respectHours && selected && onList ? openStatus(selected, now) : undefined
  // A closed store, trip stop or not, asks first ("Navigate anyway"); the trip stays active through the gate.
  const closedGated = !!selectedStatus && !selectedStatus.open && goAnywayId !== selected?.id
  // Picking the store the visitor is standing in: say so rather than route it to itself (no steps).
  const alreadyHere = !!selected && !!arrivedAt && selected.id === arrivedAt.id
  const scenic = useScenic(source, stores, origin, selected, nudged, track, accessible)
  const skipRoute = closedGated || alreadyHere
  const route = useRoute(source, origin, skipRoute ? undefined : selected, accessible, scenic.via)
  const directions = route.walk
  const routeError = alreadyHere ? `You’re already at ${selected.displayName}.` : route.error
  const steps = useMemo(() => routeSteps(directions, selected, here, route.scenicVia, source.levels.length > 1 ? source.levels : []), [directions, selected, here, route.scenicVia, source])
  return { selectedStatus, closedGated, alreadyHere, scenic, route, directions, routeError, steps, onList }
}

/** The label and toggle of the scenic offer, and the step changer that records which variant is walked. */
export function useScenicOffer(view: ReturnType<typeof useRouteView>, walkSpeed: number, activeStep: number | null, setActiveStep: (i: number | null) => void) {
  const { scenic, route } = view
  const { offer } = scenic
  const scenicOffer = offer && !route.scenicFailed ? { label: scenicLabel(offer.extraM, walkSpeed), via: offer.via.displayName, on: scenic.on, onToggle: scenic.setOn } : undefined
  const changeStep = (i: number | null) => {
    if (i === 0 && activeStep === null) scenic.noteStart(!!route.scenicVia)
    setActiveStep(i)
  }
  return { scenicOffer, changeStep }
}

/** Reaching the arrival step counts as a visit, so history isn't lost if Done is skipped. */
export function useVisitOnArrival(selected: Store | undefined, activeStep: number | null, stepCount: number, onList: boolean, setVisits: (v: ReturnType<typeof recordVisit>) => void) {
  useEffect(() => {
    if (!selected || activeStep === null || activeStep !== stepCount - 1) return
    if (onList) setVisits(recordVisit(selected.id))
  }, [activeStep, selected, stepCount, onList, setVisits])
}

type NearbyArgs = { source: VenueSource; stores: Store[]; arrivedAt?: Store; selected?: Store; closedGated: boolean; respectHours: boolean; now: Date; nudged: boolean; accessible: boolean }

/**
 * "What's nearby" from where the visitor now is (the nearest restroom and the closest other stores,
 * which points people past the anchors at smaller tenants), and, for a closed destination, open
 * stores of the same kind near it with a sponsored one pinned first.
 */
export function useNearbyViews(a: NearbyArgs) {
  const { source, stores, arrivedAt, selected, closedGated, respectHours, now, nudged, accessible } = a
  const nearbyFromHere = useMemo(() => {
    if (!arrivedAt) return { nearby: [] as NearbyItem[], restroom: undefined }
    const isOpen = (s: Store) => !respectHours || openStatus(s, now).open
    return { nearby: nearbyStores(source, stores, arrivedAt, isOpen, 4, nudged, undefined, accessible), restroom: nearestRestroom(source, arrivedAt.target, undefined, accessible) }
  }, [arrivedAt, stores, source, respectHours, now, nudged, accessible])
  const closedAlternatives = useMemo(
    () => (closedGated && selected ? alternativesTo(source, stores, selected, (s) => openStatus(s, now).open, 3, nudged, undefined, accessible) : []),
    [closedGated, selected, source, stores, now, nudged, accessible],
  )
  return { nearbyFromHere, closedAlternatives }
}

type LoopArgs = { nudged: boolean; intent?: Intent; origin?: string; source: VenueSource; stores: Store[]; respectHours: boolean; now: Date; walkSpeed: number; parkedPlace?: string; arrivedAt?: Store; accessible: boolean }

/** "Just browsing": a walk past the quiet shops, about LOOP_BUDGET_MIN of walking, from where the visitor is. */
export function useBrowseLoop(a: LoopArgs) {
  const { nudged, intent, origin, source, stores, respectHours, now, walkSpeed, parkedPlace, arrivedAt, accessible } = a
  return useMemo(() => {
    if (!nudged || intent?.id !== 'browse' || !origin) return undefined
    const isOpen = (s: Store) => !respectHours || openStatus(s, now).open
    return buildLoop(source, stores, origin, isOpen, LOOP_BUDGET_MIN * 60 * walkSpeed, parkedPlace, { exclude: arrivedAt?.id, seed: mallDay(now), exposure: recentExposure(), stepFree: accessible })
  }, [nudged, intent, origin, source, stores, respectHours, now, walkSpeed, parkedPlace, arrivedAt, accessible])
}

type OnTheWayArgs = { source: VenueSource; stores: Store[]; origin?: string; hasRoute: boolean; selected?: Store; arrivedAt?: Store; activeTrip?: Trip; respectHours: boolean; now: Date; accessible: boolean }

/** "On your way": one open, high-need store a short detour off this route, offered on the overview. */
export function useOnTheWaySuggestion(a: OnTheWayArgs) {
  const { source, stores, origin, hasRoute, selected, arrivedAt, activeTrip, respectHours, now, accessible } = a
  const exclude = useMemo(() => {
    const ids = new Set(activeTrip?.stops.map((s) => s.id))
    if (arrivedAt) ids.add(arrivedAt.id)
    return ids
  }, [arrivedAt, activeTrip])
  const isOpenNow = useCallback((s: Store) => !respectHours || openStatus(s, now).open, [respectHours, now])
  const onList = !!selected && stores.some((s) => s.id === selected.id)
  const destination = hasRoute && onList ? selected : undefined
  const onTheWay = useOnTheWay(source, stores, origin, destination, isOpenNow, accessible, exclude)
  return { onTheWay, onTheWayDest: destination }
}

/** Keep the route framed inside the part of the map the panel doesn't cover. */
export function useInset(isDesktop: boolean, sheetPx: number, viewportW: number) {
  return useMemo(
    () => (isDesktop ? { top: 80, right: 48, bottom: 48, left: PANEL_W + 64 } : { top: 72, right: 24, bottom: sheetPx + 24, left: 24 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- viewportW is a deliberate refit trigger
    [isDesktop, sheetPx, viewportW],
  )
}
