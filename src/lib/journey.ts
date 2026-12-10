import { useCallback, useMemo, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import { ENTRANCE_IDS } from '../hooks/useParkedLocation'
import { trafficTier } from '../config/traffic'
import type { FarewellTrip } from '../components/FarewellDialog'
import type { VenueSource } from '../map/types'
import type { EntryKind } from '../venues/types'
import { pack } from '../config/pack'
import { recordVisit } from './history'
import { LOOP_TRIP_TEXT, noteSource, resolveSource, takeSource, type Source, type TrackedEvent } from './metrics'
import { canAddStop, withDetourStop, type OnTheWay } from './onTheWay'
import { headBackLabel } from './entryWording'
import { parkingDestination } from './here'
import { firstPendingStore, isTripTarget, newTripId } from './trips'
import type { Trip } from './plan'
import type { Store } from './stores'
import type { Loop } from './loop'
import { recordExposure } from './exposure'

type Setter<T> = Dispatch<SetStateAction<T>>

/** Everything the visitor's journey (select, trip, arrive, reset) reads and writes. */
export type JourneyDeps = {
  source: VenueSource
  stores: Store[]
  parked: { label: string; detail: string; kind?: EntryKind }
  parkedPlace?: string
  arrivedAt?: Store
  setArrivedAt: Setter<Store | undefined>
  selected?: Store
  setSelected: Setter<Store | undefined>
  setActiveStep: Setter<number | null>
  setCollapsed: Setter<boolean>
  setNearbyOpen: Setter<boolean>
  setShowShopped: Setter<boolean>
  setShowTrips: Setter<boolean>
  setGoAnywayId: Setter<string | undefined>
  setFarewell: Setter<{ trip?: FarewellTrip } | undefined>
  setConfirmReset: Setter<boolean>
  setRecenterKey: Setter<number>
  setSnap: (snap: 'peek' | 'half' | 'full') => void
  track: (e: TrackedEvent) => void
  activeTrip?: Trip
  setActiveTrip: (t: Trip | undefined) => void
  persistTrip: (t: Trip) => void
  finishTrip: (t: Trip, status: 'done' | 'abandoned') => void
  visits: ReturnType<typeof recordVisit>
  setVisits: (v: ReturnType<typeof recordVisit>) => void
  sourceRef: MutableRefObject<Source>
  tripSourceRef: MutableRefObject<Source>
}

/** Show a store as the current route (`pick`, no trip rules), or as a manual choice (`select`) or detour. */
export function useSelect(d: JourneyDeps) {
  const { sourceRef, tripSourceRef, activeTrip, track, setSelected, setActiveStep, setCollapsed, setNearbyOpen, setShowShopped, setShowTrips, setGoAnywayId, setSnap, finishTrip } = d
  const pick = useCallback((s: Store) => {
    // The surface that noted itself just before this call; a trip's later stops keep the trip's surface.
    sourceRef.current = resolveSource(takeSource(), activeTrip ? tripSourceRef.current : undefined)
    if (s.kind !== 'parking') track({ type: 'selection', source: sourceRef.current, store: s.slug })
    setSelected(s)
    // A new selection starts at the overview, so the visit effect can't fire for the previous route's last step.
    setActiveStep(null)
    setCollapsed(false)
    setNearbyOpen(false)
    setShowShopped(false)
    setShowTrips(false)
    setGoAnywayId(undefined)
    setSnap('half')
    ;(document.activeElement as HTMLElement | null)?.blur()
  }, [sourceRef, tripSourceRef, setSelected, setActiveStep, setCollapsed, setNearbyOpen, setShowShopped, setShowTrips, setGoAnywayId, setSnap, track, activeTrip])
  // A manual pick that isn't the trip's current stop (or its car) abandons the trip.
  const select = useCallback((s: Store) => {
    if (activeTrip && !isTripTarget(activeTrip, s)) finishTrip(activeTrip, 'abandoned')
    pick(s)
  }, [activeTrip, finishTrip, pick])
  // A store chosen from a list or the map: on a trip it is a detour (the trip stays active), else a plain selection.
  const detour = useCallback((s: Store) => (activeTrip ? pick(s) : select(s)), [activeTrip, pick, select])
  return { pick, select, detour }
}

/**
 * Start a trip: route to its first stop not yet done, and save it. Returns false, changing
 * nothing, when no stop resolves to a store on the map.
 */
export function useStartTrip(d: JourneyDeps, pick: (s: Store) => void) {
  const { activeTrip, arrivedAt, finishTrip, persistTrip, stores, parkedPlace, parked, setActiveTrip, source, tripSourceRef } = d
  return useCallback((planned: Trip): boolean => {
    // Whoever started the trip (the loop card, the planner) is the source of all its stops.
    const src = takeSource() ?? (planned.text === LOOP_TRIP_TEXT ? 'loop' : 'planner')
    tripSourceRef.current = src
    const resolves = planned.stops.some((s) => !s.done && stores.some((x) => x.id === s.id))
    if (!resolves) return false
    if (activeTrip && activeTrip.id !== planned.id) finishTrip(activeTrip, 'abandoned')
    // A stop where the visitor already is counts as done: routing a store to itself has no steps.
    const trip: Trip = { ...planned, stops: planned.stops.map((s) => (s.id === arrivedAt?.id ? { ...s, done: true } : s)) }
    const first = firstPendingStore(trip.stops, stores)
    const target = first ?? (trip.home && parkedPlace ? parkingDestination(source, parked.label, parked.detail, parkedPlace, parked.kind) : undefined)
    if (!target) {
      finishTrip(trip, 'done')
      return true
    }
    setActiveTrip(trip)
    persistTrip(trip)
    noteSource(src)
    pick(target)
    return true
  }, [activeTrip, arrivedAt, finishTrip, persistTrip, pick, stores, parkedPlace, parked, setActiveTrip, source, tripSourceRef])
}

/** The loop card's Start: the browse loop becomes a trip. */
export function useStartLoop(d: JourneyDeps, browseLoop: Loop | undefined, startTrip: (t: Trip) => boolean) {
  const { track, parkedPlace } = d
  return useCallback(() => {
    if (!browseLoop) return
    track({ type: 'loop_started' })
    for (const s of browseLoop.stops) track({ type: 'impression', store: s.slug })
    recordExposure(browseLoop.stops)
    noteSource('loop')
    startTrip({
      id: newTripId(),
      at: Date.now(),
      text: LOOP_TRIP_TEXT,
      source: 'device',
      home: !!parkedPlace,
      status: 'active',
      stops: browseLoop.stops.map((s) => ({ id: s.id, need: 'browse', done: false })),
    })
  }, [browseLoop, parkedPlace, startTrip, track])
}

/** The "On your way" card's Add: the detour store joins the trip (a new one if there is none). */
export function useAddOnTheWay(d: JourneyDeps, onTheWay: OnTheWay | undefined, destination: Store | undefined, pick: (s: Store) => void) {
  const { activeTrip, parkedPlace, setActiveTrip, persistTrip } = d
  return useCallback(() => {
    if (!onTheWay || !destination || !canAddStop(activeTrip)) return
    const trip = withDetourStop(activeTrip, onTheWay.store, destination, { id: newTripId(), at: Date.now(), home: !!parkedPlace })
    setActiveTrip(trip)
    persistTrip(trip)
    noteSource('nearby')
    pick(onTheWay.store)
  }, [onTheWay, destination, activeTrip, parkedPlace, setActiveTrip, persistTrip, pick])
}

/** Arriving at the car: the trip ends (done only if every stop was), and the thank-you card opens. */
function useArriveAtCar(d: JourneyDeps) {
  const { activeTrip, finishTrip, setFarewell, setArrivedAt, setSelected, setSnap } = d
  return useCallback(() => {
    // Reaching the car finishes the trip only if every stop was done; otherwise it was stopped early.
    if (activeTrip) finishTrip(activeTrip, activeTrip.stops.every((s) => s.done) ? 'done' : 'abandoned')
    const trip = activeTrip ? { done: activeTrip.stops.filter((s) => s.done).length, total: activeTrip.stops.length } : undefined
    setFarewell({ trip })
    setArrivedAt(undefined)
    setSelected(undefined)
    setSnap('peek')
  }, [activeTrip, finishTrip, setFarewell, setArrivedAt, setSelected, setSnap])
}

/** Arriving at a store: it becomes the starting point, and on a trip the stop is done. */
function useArriveAtStore(d: JourneyDeps) {
  const { stores, activeTrip, persistTrip, setActiveTrip, setArrivedAt, setSelected, setSnap, setNearbyOpen, setVisits, track, sourceRef } = d
  return useCallback((selected: Store) => {
    setArrivedAt(selected)
    if (stores.some((s) => s.id === selected.id)) {
      track({ type: 'arrival', source: sourceRef.current, quiet: trafficTier(selected) === 'low', store: selected.slug })
      setVisits(recordVisit(selected.id))
    }
    if (activeTrip) {
      // On a trip: this stop is done. Show the "Stop done" card with what's nearby; its Continue
      // routes on to the next stop (or home), so every stop surfaces the tenants around it.
      const stops = activeTrip.stops.map((s) => (s.id === selected.id ? { ...s, done: true } : s))
      const trip: Trip = { ...activeTrip, stops }
      setActiveTrip(trip)
      persistTrip(trip)
    }
    setSelected(undefined)
    setSnap('peek')
    setNearbyOpen(true)
  }, [stores, activeTrip, persistTrip, setSnap, setActiveTrip, setVisits, track, sourceRef, setArrivedAt, setSelected, setNearbyOpen])
}

/** Arrived: you are now at the destination, so it becomes the starting point. */
export function useArrive(d: JourneyDeps) {
  const { selected } = d
  const atCar = useArriveAtCar(d)
  const atStore = useArriveAtStore(d)
  return useCallback(() => {
    if (!selected) return
    if (selected.kind === 'parking') atCar()
    else atStore(selected)
  }, [selected, atCar, atStore])
}

/** The trip's Continue and Skip: on to the next stop, then the car if the trip ends there, else finish. */
export function useTripNav(d: JourneyDeps, pick: (s: Store) => void) {
  const { stores, parkedPlace, parked, source, finishTrip, setNearbyOpen, setSelected, activeTrip, selected, setActiveTrip, persistTrip, tripSourceRef } = d
  const advanceFrom = useCallback((trip: Trip) => {
    setNearbyOpen(false)
    const next = firstPendingStore(trip.stops, stores)
    const home = trip.home && parkedPlace ? parkingDestination(source, parked.label, parked.detail, parkedPlace, parked.kind) : undefined
    const target = next ?? home
    if (!target) {
      setSelected(undefined)
      finishTrip(trip, 'done')
      return
    }
    noteSource(tripSourceRef.current)
    pick(target)
  }, [stores, pick, parkedPlace, parked, finishTrip, source, setNearbyOpen, setSelected, tripSourceRef])
  const continueTrip = useCallback(() => {
    if (activeTrip) advanceFrom(activeTrip)
    else setNearbyOpen(false)
  }, [activeTrip, advanceFrom, setNearbyOpen])
  /** The closed gate's "Skip this stop": the current stop is done (skipped), then on to the next. */
  const skipStop = useCallback(() => {
    if (!activeTrip || !selected) return
    const trip: Trip = { ...activeTrip, stops: activeTrip.stops.map((s) => (!s.done && s.id === selected.id ? { ...s, done: true, skipped: true } : s)) }
    setActiveTrip(trip)
    persistTrip(trip)
    advanceFrom(trip)
  }, [activeTrip, selected, setActiveTrip, persistTrip, advanceFrom])
  return { continueTrip, skipStop }
}

/** The "Stop done" card's trip strip: how far along, and what Continue does. */
export function useTripProgress(d: JourneyDeps, continueTrip: () => void) {
  const { activeTrip, stores, parkedPlace, parked } = d
  return useMemo(() => {
    if (!activeTrip) return undefined
    const next = firstPendingStore(activeTrip.stops, stores)
    let continueLabel = 'Finish trip'
    if (next) continueLabel = `Continue to ${next.displayName}`
    else if (activeTrip.home && parkedPlace) continueLabel = headBackLabel(parked.kind, parked.label)
    return { done: activeTrip.stops.filter((s) => s.done).length, total: activeTrip.stops.length, continueLabel, onContinue: continueTrip }
  }, [activeTrip, stores, parkedPlace, parked, continueTrip])
}

/** Closing a route, starting over, going back to the car and the demo's sample visit. */
export function useJourneyControls(d: JourneyDeps, select: (s: Store) => void, changeParked: (id: string) => void, defaultEntrance: string) {
  const { activeTrip, finishTrip, setArrivedAt, setSelected, setNearbyOpen, setSnap, arrivedAt, selected, setConfirmReset, setRecenterKey, parkedPlace, parked, source, stores, visits, setVisits } = d
  // Back out of a route without arriving: you are still where you were. A trip stays active.
  const close = useCallback(() => {
    setSelected(undefined)
    setSnap('peek')
  }, [setSelected, setSnap])
  const reset = useCallback(() => {
    if (activeTrip) finishTrip(activeTrip, 'abandoned')
    setArrivedAt(undefined)
    setSelected(undefined)
    setNearbyOpen(false)
    setSnap('peek')
  }, [activeTrip, finishTrip, setSnap, setArrivedAt, setSelected, setNearbyOpen])
  const startOver = useCallback(() => {
    if (arrivedAt || selected) setConfirmReset(true)
    else {
      reset()
      setRecenterKey((k) => k + 1)
    }
  }, [arrivedAt, selected, reset, setConfirmReset, setRecenterKey])
  const backToCar = useCallback(() => {
    if (parkedPlace) select(parkingDestination(source, parked.label, parked.detail, parkedPlace, parked.kind))
  }, [parkedPlace, parked, select, source])
  const simulateVisit = useCallback(() => {
    const sample = ENTRANCE_IDS.find((id) => id !== defaultEntrance) ?? ENTRANCE_IDS[0]
    changeParked(sample)
    const picks = pack.simulatedVisit.map((id) => stores.find((s) => s.id === id)).filter((s): s is Store => !!s)
    let v = visits
    const t = Date.now()
    picks.forEach((s, i) => {
      v = recordVisit(s.id, t - (picks.length - i) * 20 * 60_000)
    })
    setVisits(v)
  }, [changeParked, defaultEntrance, stores, visits, setVisits])
  return { close, reset, startOver, backToCar, simulateVisit }
}

/** The planner sheet's Accept: the proposal becomes a trip. */
export function useAcceptPlan(planner: { toTrip: () => Trip | undefined; close: () => void }, startTrip: (t: Trip) => boolean) {
  return useCallback(() => {
    const trip = planner.toTrip()
    noteSource('planner')
    if (trip && startTrip(trip)) planner.close()
  }, [planner, startTrip])
}
