import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MapView, useMapData } from '@mappedin/react-sdk'
import type { Door, MapData } from '@mappedin/mappedin-js'
import { venue } from './config/venue'
import { buildDirectory, type Store } from './lib/stores'
import { routeSteps } from './lib/steps'
import { MapLayer, type MapActions } from './components/MapLayer'
import { Directory } from './components/Directory'
import { RoutePanel } from './components/RoutePanel'
import { FarewellDialog, type FarewellTrip } from './components/FarewellDialog'
import { NearbyDialog, type NearbyItem } from './components/NearbyDialog'
import { ShoppedList } from './components/ShoppedList'
import { ConfirmDialog } from './components/ConfirmDialog'
import { AboutDialog } from './components/AboutDialog'
import { DealsDialog } from './components/DealsDialog'
import { useCheckin } from './hooks/useCheckin'
import { useIntent } from './hooks/useIntent'
import { buildLoop } from './lib/loop'
import { recentExposure, recordExposure } from './lib/exposure'
import { LOOP_TRIP_TEXT, noteSource, resolveSource, takeSource, type Source } from './lib/metrics'
import { useMeasure } from './lib/useMeasure'
import { trafficTier } from './config/traffic'
import { canAddStop, withDetourStop } from './lib/onTheWay'
import { useOnTheWay } from './lib/useOnTheWay'
import { LoopCard } from './components/LoopCard'
import { inDateWindow, listings } from './config/promotions'
import { about } from './config/about'
import { alternativesTo, distanceBetween, hereTarget, makeHere, nearbyStores, nearestRestroom, parkingDestination } from './lib/here'
import { useViewport } from './lib/useViewport'
import { useRoute } from './lib/useRoute'
import { useScenic } from './lib/useScenic'
import { scenicLabel } from './lib/scenic'
import { useSheet } from './lib/useSheet'
import { useNow } from './lib/useNow'
import { hoursLineFor, mallDay, openStatus, opensLabel } from './lib/hours'
import { clearVisits, recordVisit } from './lib/history'
import { clearTrips, firstPendingStore, isTripTarget, newTripId, tripStripFor } from './lib/trips'
import { storeSlug, type Trip } from './lib/plan'
import { SettingsProvider, useSettings, useWalkSpeed } from './lib/settings'
import { SettingsDialog } from './components/SettingsDialog'
import { TripsList } from './components/TripsList'
import { PlanSheet } from './components/PlanSheet'
import { usePlanner } from './lib/usePlanner'
import { useParkedLocation, ENTRANCE_IDS, entrySource } from './hooks/useParkedLocation'
import { useVisits } from './hooks/useVisits'
import { useTrips } from './hooks/useTrips'
import { MapControls } from './components/MapControls'
import { PanelShell, PANEL_W } from './components/PanelShell'
import { DemoFooter } from './components/DemoFooter'
import { ArrivedBanner } from './components/ArrivedBanner'
import { MapBrand } from './components/MapBrand'
import { Loading, LoadError } from './components/LoadScreens'

/** The browsing loop's walking budget, in minutes. */
const LOOP_BUDGET_MIN = 15
/** Collapsed sheet height on phones: the grip, the search row and the "You're at" strip; the next step during a route. */
const PEEK_DIRECTORY_PX = 196
const PEEK_ROUTE_PX = 264

export default function App() {
  const { mapData, isLoading, error } = useMapData({
    key: import.meta.env.VITE_MAPPEDIN_KEY,
    secret: import.meta.env.VITE_MAPPEDIN_SECRET,
    mapId: venue.mapId,
  })

  if (error) return <LoadError message={error.message} />
  if (isLoading || !mapData) return <Loading />
  return (
    <SettingsProvider>
      <Wayfinder mapData={mapData} />
    </SettingsProvider>
  )
}

function Wayfinder({ mapData }: { mapData: MapData }) {
  const { isDesktop, width: viewportW, height: viewportH } = useViewport()
  const stores = useMemo(() => buildDirectory(mapData), [mapData])
  const doors = useMemo(() => new Map((mapData.getByType('door') as Door[]).map((d) => [d.id, d])), [mapData])

  const { settings } = useSettings()
  // Measurement: the holdout (`nudged` false) gets no Discover, loop, tier weighting or quiet-biased plans.
  const { nudged, track } = useMeasure()
  // Where the visitor was sent from: the surface of the current selection, and of the trip being walked.
  const sourceRef = useRef<Source>('search')
  const tripSourceRef = useRef<Source>('planner')
  // Where the visitor is now: the parking entrance, or the store they last arrived at.
  const [arrivedAt, setArrivedAt] = useState<Store>()
  const forgetArrival = useCallback(() => setArrivedAt(undefined), [])
  const { parkedId, parked, parkedDoor, parkedNotice, changeParked, clearParked } = useParkedLocation(doors, forgetArrival)
  const here = useMemo(() => makeHere(arrivedAt, parked.label, parkedDoor), [arrivedAt, parked.label, parkedDoor])
  const origin = here ? hereTarget(here) : undefined

  const [selected, setSelected] = useState<Store>()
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
  const mapActions = useRef<MapActions | null>(null)
  const sheet = useSheet(viewportH, selected ? PEEK_ROUTE_PX : PEEK_DIRECTORY_PX)
  const { setSnap } = sheet
  // An entry QR opens the sheet at half height, so the intent chips and Discover are visible at once.
  useEffect(() => {
    if (entrySource === 'qr') setSnap('half')
  }, [setSnap])
  const { visits, setVisits, shopped } = useVisits(stores)
  const [showShopped, setShowShopped] = useState(false)
  const { trips, setTrips, activeTrip, setActiveTrip, persistTrip, finishTrip } = useTrips()
  const [showTrips, setShowTrips] = useState(false)

  // Route whenever destination, start or accessibility changes; each new route starts at the overview.
  // Opening hours: a closed store asks before routing ("Navigate anyway"); open ones show when they close.
  const { now, source: clockSource } = useNow()
  const { intent, setIntent } = useIntent(now)
  const checkin = useCheckin(now, settings.variant, () => setDealsOpen(true))
  const [goAnywayId, setGoAnywayId] = useState<string>()
  const selectedStatus = settings.respectHours && selected && stores.some((s) => s.id === selected.id) ? openStatus(selected.displayName, now) : undefined
  // A closed store, trip stop or not, asks first ("Navigate anyway"); the trip stays active through the gate.
  const closedGated = !!selectedStatus && !selectedStatus.open && goAnywayId !== selected?.id
  // Picking the store the visitor is standing in: say so rather than route it to itself (no steps).
  const alreadyHere = !!selected && !!arrivedAt && selected.id === arrivedAt.id
  const scenic = useScenic(mapData, stores, origin, selected, nudged, track)
  const route = useRoute(mapData, origin, closedGated || alreadyHere ? undefined : selected, accessible, scenic.via)
  const directions = route.legs
  const routeError = alreadyHere ? `You’re already at ${selected.displayName}.` : route.error
  useEffect(() => setActiveStep(null), [directions])

  // Reaching the arrival step counts as a visit, so history isn't lost if Done is skipped.
  useEffect(() => {
    if (!selected || activeStep === null || activeStep !== steps.length - 1) return
    if (stores.some((s) => s.id === selected.id)) setVisits(recordVisit(selected.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- steps is derived from selected/directions
  }, [activeStep, selected, stores])

  const steps = useMemo(() => routeSteps(directions, selected, here, mapData, route.scenicVia), [directions, selected, here, mapData, route.scenicVia])

  // "What's nearby" from where the visitor now is: the nearest restroom, and the closest other
  // stores, which points people past the anchors at smaller tenants (the customer's problem).
  const nearbyFromHere = useMemo(
    () => (arrivedAt ? { nearby: nearbyStores(mapData, stores, arrivedAt, (s) => !settings.respectHours || openStatus(s.displayName, now).open, 4, nudged), restroom: nearestRestroom(mapData, arrivedAt.space) } : { nearby: [] as NearbyItem[], restroom: undefined }),
    [arrivedAt, stores, mapData, settings.respectHours, now, nudged],
  )

  // A closed destination: open stores of the same kind near it, a sponsored one pinned first.
  const closedAlternatives = useMemo(
    () => (closedGated && selected ? alternativesTo(mapData, stores, selected, (s) => openStatus(s.displayName, now).open, 3, nudged) : []),
    [closedGated, selected, mapData, stores, now, nudged],
  )

  /** Show a store as the current route, without trip rules. */
  const pick = useCallback((s: Store) => {
    // The surface that noted itself just before this call; a trip's later stops keep the trip's surface.
    sourceRef.current = resolveSource(takeSource(), activeTrip ? tripSourceRef.current : undefined)
    if (s.kind !== 'parking') track({ type: 'selection', source: sourceRef.current, store: storeSlug(s.displayName) })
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
  }, [setSnap, track, activeTrip])
  // A manual pick that isn't the trip's current stop (or its car) abandons the trip.
  const select = useCallback((s: Store) => {
    if (activeTrip && !isTripTarget(activeTrip, s)) finishTrip(activeTrip, 'abandoned')
    pick(s)
  }, [activeTrip, finishTrip, pick])
  // A store chosen from a list or the map: on a trip it is a detour (the trip stays active), else a plain selection.
  const detour = useCallback((s: Store) => (activeTrip ? pick(s) : select(s)), [activeTrip, pick, select])
  /**
   * Start a trip: route to its first stop not yet done, and save it. Returns false, changing
   * nothing, when no stop resolves to a store on the map.
   */
  const startTrip = useCallback((planned: Trip): boolean => {
    // Whoever started the trip (the loop card, the planner) is the source of all its stops.
    const src = takeSource() ?? (planned.text === LOOP_TRIP_TEXT ? 'loop' : 'planner')
    tripSourceRef.current = src
    const resolves = planned.stops.some((s) => !s.done && stores.some((x) => x.id === s.id))
    if (!resolves) return false
    if (activeTrip && activeTrip.id !== planned.id) finishTrip(activeTrip, 'abandoned')
    // A stop where the visitor already is counts as done: routing a store to itself has no steps.
    const trip: Trip = { ...planned, stops: planned.stops.map((s) => (s.id === arrivedAt?.id ? { ...s, done: true } : s)) }
    const first = firstPendingStore(trip.stops, stores)
    if (first) {
      setActiveTrip(trip)
      persistTrip(trip)
      noteSource(src)
      pick(first)
      return true
    }
    if (trip.home && parkedDoor) {
      setActiveTrip(trip)
      persistTrip(trip)
      noteSource(src)
      pick(parkingDestination(parked.label, parked.detail, parkedDoor))
      return true
    }
    finishTrip(trip, 'done')
    return true
  }, [activeTrip, arrivedAt, finishTrip, persistTrip, pick, stores, parkedDoor, parked, setActiveTrip])

  // "Just browsing": a walk past the quiet shops, about LOOP_BUDGET_MIN of walking, from where the visitor is.
  const walkSpeed = useWalkSpeed()
  const browseLoop = useMemo(() => {
    if (!nudged || intent?.id !== 'browse' || !origin) return undefined
    const isOpen = (s: Store) => !settings.respectHours || openStatus(s.displayName, now).open
    return buildLoop(mapData, stores, origin, isOpen, LOOP_BUDGET_MIN * 60 * walkSpeed, parkedDoor, { exclude: arrivedAt?.id, seed: mallDay(now), exposure: recentExposure() })
  }, [nudged, intent, origin, mapData, stores, settings.respectHours, now, walkSpeed, parkedDoor, arrivedAt])
  const distanceFromHere = useCallback((s: Store) => (origin ? distanceBetween(mapData, origin, s.space) : Infinity), [origin, mapData])
  const startLoop = useCallback(() => {
    if (!browseLoop) return
    track({ type: 'loop_started' })
    for (const s of browseLoop.stops) track({ type: 'impression', store: storeSlug(s.displayName) })
    recordExposure(browseLoop.stops)
    noteSource('loop')
    startTrip({
      id: newTripId(),
      at: Date.now(),
      text: LOOP_TRIP_TEXT,
      source: 'device',
      home: !!parkedDoor,
      status: 'active',
      stops: browseLoop.stops.map((s) => ({ id: s.id, need: 'browse', done: false })),
    })
  }, [browseLoop, parkedDoor, startTrip, track])

  // "On your way": one open, high-need store a short detour off this route, offered on the overview.
  const onTheWayExclude = useMemo(() => new Set([...(arrivedAt ? [arrivedAt.id] : []), ...(activeTrip?.stops.map((s) => s.id) ?? [])]), [arrivedAt, activeTrip])
  const isOpenNow = useCallback((s: Store) => !settings.respectHours || openStatus(s.displayName, now).open, [settings.respectHours, now])
  const onTheWayDest = directions && selected && stores.some((s) => s.id === selected.id) ? selected : undefined
  const onTheWay = useOnTheWay(mapData, stores, origin, onTheWayDest, isOpenNow, accessible, onTheWayExclude)
  const addOnTheWay = useCallback(() => {
    if (!onTheWay || !onTheWayDest || !canAddStop(activeTrip)) return
    const trip = withDetourStop(activeTrip, onTheWay.store, onTheWayDest, { id: newTripId(), at: Date.now(), home: !!parkedDoor })
    setActiveTrip(trip)
    persistTrip(trip)
    noteSource('nearby')
    pick(onTheWay.store)
  }, [onTheWay, onTheWayDest, activeTrip, parkedDoor, setActiveTrip, persistTrip, pick])

  // "Plan my trip": the AI planner (or on-device), its proposal, and Accept -> a trip.
  const planner = usePlanner({ stores, now, useAi: settings.planner === 'ai', respectHours: settings.respectHours, quietBias: nudged })
  const acceptPlan = useCallback(() => {
    const trip = planner.toTrip()
    noteSource('planner')
    if (trip && startTrip(trip)) planner.close()
  }, [planner, startTrip])
  // Back out of a route without arriving: you are still where you were. A trip stays active.
  const close = useCallback(() => {
    setSelected(undefined)
    setSnap('peek')
  }, [setSnap])
  // Arrived: you are now at the destination, so it becomes the starting point.
  const arrive = useCallback(() => {
    if (!selected) return
    if (selected.kind === 'parking') {
      // Reaching the car finishes the trip only if every stop was done; otherwise it was stopped early.
      if (activeTrip) finishTrip(activeTrip, activeTrip.stops.every((s) => s.done) ? 'done' : 'abandoned')
      const trip = activeTrip ? { done: activeTrip.stops.filter((s) => s.done).length, total: activeTrip.stops.length } : undefined
      setFarewell({ trip })
      setArrivedAt(undefined)
      setSelected(undefined)
      setSnap('peek')
      return
    }
    setArrivedAt(selected)
    if (stores.some((s) => s.id === selected.id)) track({ type: 'arrival', source: sourceRef.current, quiet: trafficTier(selected) === 'low', store: storeSlug(selected.displayName) })
    if (stores.some((s) => s.id === selected.id)) setVisits(recordVisit(selected.id))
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
  }, [selected, stores, activeTrip, finishTrip, persistTrip, setSnap, setActiveTrip, setVisits, track])
  /** The "Stop done" card's Continue: on to the next stop, then the car if the trip ends there, else finish. */
  const advanceFrom = useCallback((trip: Trip) => {
    setNearbyOpen(false)
    const next = firstPendingStore(trip.stops, stores)
    if (next || (trip.home && parkedDoor)) noteSource(tripSourceRef.current)
    if (next) return pick(next)
    if (trip.home && parkedDoor) return pick(parkingDestination(parked.label, parked.detail, parkedDoor))
    setSelected(undefined)
    finishTrip(trip, 'done')
  }, [stores, pick, parkedDoor, parked, finishTrip])
  const continueTrip = useCallback(() => {
    if (activeTrip) advanceFrom(activeTrip)
    else setNearbyOpen(false)
  }, [activeTrip, advanceFrom])
  /** The closed gate's "Skip this stop": the current stop is done (skipped), then on to the next. */
  const skipStop = useCallback(() => {
    if (!activeTrip || !selected) return
    const trip: Trip = { ...activeTrip, stops: activeTrip.stops.map((s) => (!s.done && s.id === selected.id ? { ...s, done: true, skipped: true } : s)) }
    setActiveTrip(trip)
    persistTrip(trip)
    advanceFrom(trip)
  }, [activeTrip, selected, setActiveTrip, persistTrip, advanceFrom])
  const tripProgress = useMemo(() => {
    if (!activeTrip) return undefined
    const next = firstPendingStore(activeTrip.stops, stores)
    let continueLabel = 'Finish trip'
    if (next) continueLabel = `Continue to ${next.displayName}`
    else if (activeTrip.home && parkedDoor) continueLabel = 'Head back to my car'
    return { done: activeTrip.stops.filter((s) => s.done).length, total: activeTrip.stops.length, continueLabel, onContinue: continueTrip }
  }, [activeTrip, stores, parkedDoor, continueTrip])
  const reset = useCallback(() => {
    if (activeTrip) finishTrip(activeTrip, 'abandoned')
    setArrivedAt(undefined)
    setSelected(undefined)
    setNearbyOpen(false)
    setSnap('peek')
  }, [activeTrip, finishTrip, setSnap])
  /** Where the active trip stands, for the route panel's strip. */
  const tripStrip = useMemo(() => tripStripFor(activeTrip, stores), [activeTrip, stores])
  // Guest services from the About dialog: the directory place with that name, if the map has it.
  const guestServices = useMemo(() => stores.find((s) => s.displayName === about.guestServices.placeName), [stores])

  const startOver = useCallback(() => {
    if (arrivedAt || selected) setConfirmReset(true)
    else {
      reset()
      setRecenterKey((k) => k + 1)
    }
  }, [arrivedAt, selected, reset])
  const simulateVisit = useCallback(() => {
    const sample = ['north', ...ENTRANCE_IDS].find((id) => id !== settings.defaultEntrance) ?? ENTRANCE_IDS[0]
    changeParked(sample)
    const picks = ['Taco Tuesday', 'Gamespot', 'Soap Stop']
      .map((n) => stores.find((s) => s.displayName === n))
      .filter((s): s is Store => !!s)
    let v = visits
    const t = Date.now()
    picks.forEach((s, i) => {
      v = recordVisit(s.id, t - (picks.length - i) * 20 * 60_000)
    })
    setVisits(v)
  }, [changeParked, settings.defaultEntrance, stores, visits, setVisits])
  const backToCar = useCallback(() => {
    if (parkedDoor) select(parkingDestination(parked.label, parked.detail, parkedDoor))
  }, [parkedDoor, parked, select])

  // Keep the route framed inside the part of the map the panel doesn't cover. A new
  // object on every viewport change makes the camera refit on resize and rotation.
  const sheetPx = sheet.snappedPx
  const inset = useMemo(
    () => (isDesktop ? { top: 80, right: 48, bottom: 48, left: PANEL_W + 64 } : { top: 72, right: 24, bottom: sheetPx + 24, left: 24 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- viewportW is a deliberate refit trigger
    [isDesktop, sheetPx, viewportW],
  )

  const scenicOffer = scenic.offer && !route.scenicFailed ? { label: scenicLabel(scenic.offer.extraM, walkSpeed), via: scenic.offer.via.displayName, on: scenic.on, onToggle: scenic.setOn } : undefined
  const changeStep = (i: number | null) => {
    if (i === 0 && activeStep === null) scenic.noteStart(!!route.scenicVia)
    setActiveStep(i)
  }

  let panelBody: ReactNode
  if (selected) {
    panelBody = (
      <RoutePanel
        store={selected}
        now={now}
        originLabel={here?.label ?? parked.label}
        fromParking={here?.kind !== 'store'}
        steps={steps}
        totalDistance={route.distance}
        activeStep={activeStep}
        accessible={accessible}
        routeError={routeError}
        onAccessibleChange={setAccessible}
        onStepChange={changeStep}
        scenic={scenicOffer}
        compact={!isDesktop && sheet.snap === 'peek'}
        hoursLine={hoursLineFor(selectedStatus)}
        closedGate={
          closedGated && selectedStatus
            ? {
                opensText: opensLabel(selectedStatus),
                onNavigateAnyway: () => setGoAnywayId(selected.id),
                alternatives: closedAlternatives,
                onPickAlternative: (s: Store) => {
                  noteSource('nearby')
                  detour(s)
                },
                onSkipStop: activeTrip?.stops.some((s) => !s.done && s.id === selected.id) ? skipStop : undefined,
              }
            : undefined
        }
        onClose={close}
        onArrive={arrive}
        tripStrip={tripStrip}
        onTheWay={nudged && onTheWay && canAddStop(activeTrip) ? { name: onTheWay.store.displayName, detour: onTheWay.detour, onAdd: addOnTheWay } : undefined}
      />
    )
  } else if (showShopped) {
    panelBody = <ShoppedList items={shopped} onSelect={select} onClear={() => setVisits(clearVisits())} onBack={() => setShowShopped(false)} />
  } else if (showTrips) {
    panelBody = (
      <TripsList
        trips={trips}
        stores={stores}
        onReplan={(trip) => startTrip({ ...trip, id: newTripId(), at: Date.now(), status: 'active', stops: trip.stops.map((s) => ({ ...s, done: false })) })}
        onClear={() => {
          setTrips(clearTrips())
          setActiveTrip(undefined)
        }}
        onBack={() => setShowTrips(false)}
      />
    )
  } else {
    panelBody = (
      <Directory
        now={now}
        hoursOn={settings.respectHours}
        footer={<DemoFooter now={now} source={clockSource} onOpen={() => setSettingsOpen(true)} />}
        stores={stores}
        intent={intent}
        onIntentChange={setIntent}
        distanceOf={origin ? distanceFromHere : undefined}
        loopCard={browseLoop ? <LoopCard loop={browseLoop} endLabel={parkedDoor ? parked.label : undefined} onStart={startLoop} /> : undefined}
        onSelect={detour}
        tripResume={activeTrip && tripStrip && !nearbyOpen ? { ...tripStrip, onResume: continueTrip, onEnd: () => finishTrip(activeTrip, 'abandoned') } : undefined}
        onSearchFocus={() => (isDesktop ? setCollapsed(false) : setSnap('full'))}
        shoppedCount={shopped.length}
        onOpenShopped={() => {
          setShowShopped(true)
          setShowTrips(false)
          setCollapsed(false)
          setSnap('half')
        }}
        tripsCount={trips.length}
        onOpenPlanner={planner.openSheet}
        onOpenTrips={() => {
          setShowTrips(true)
          setShowShopped(false)
          setCollapsed(false)
          setSnap('half')
        }}
        parkedId={parkedId}
        onParkedChange={changeParked}
        collapsed={isDesktop && collapsed}
        onToggleCollapsed={isDesktop ? () => setCollapsed((c) => !c) : undefined}
        banner={arrivedAt ? <ArrivedBanner store={arrivedAt} onBackToCar={parkedDoor ? backToCar : undefined} /> : parkedNotice ? <p role="status" className="mx-2 mb-2 rounded-md bg-surface-2 p-2 text-[13px] text-text-secondary">{parkedNotice}</p> : undefined}
      />
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-surface">
      <div className="absolute inset-0">
        <MapView mapData={mapData} options={{ outdoorView: { enabled: true } }} style={{ width: '100%', height: '100%' }}>
          <MapLayer
            stores={stores}
            here={here}
            selected={selected}
            directions={directions}
            steps={steps}
            activeStep={activeStep}
            onSelectStore={(s) => {
              noteSource('map')
              detour(s)
            }}
            inset={inset}
            recenterKey={recenterKey}
            actionsRef={mapActions}
            tilt3d={settings.tilt3d}
            walkingView={settings.walkingView}
            showProgress={settings.showProgress}
          />
        </MapView>
      </div>

      {/* Panel: left column on desktop, bottom sheet on phones. */}
      <PanelShell isDesktop={isDesktop} collapsed={collapsed} sheet={sheet}>
        {panelBody}
      </PanelShell>

      <MapBrand onOpen={() => setAboutOpen(true)} onOpenDeals={() => setDealsOpen(true)} dealsCount={listings.filter((l) => inDateWindow(l, now)).length} />

      <MapControls
        isDesktop={isDesktop}
        dragging={sheet.dragging}
        snap={sheet.snap}
        sheetPx={sheetPx}
        onZoom={(delta) => mapActions.current?.zoom(delta)}
        onRecenter={() => setRecenterKey((k) => k + 1)}
        onStartOver={startOver}
      />

      {dealsOpen ? <DealsDialog stores={stores} now={now} hoursOn={settings.respectHours} onGo={(s) => {
        noteSource('deals')
        detour(s)
      }} onClose={() => setDealsOpen(false)} checkin={checkin.result} redeemedStore={checkin.store} /> : null}

      {aboutOpen ? (
        <AboutDialog
          onGuestServices={guestServices ? () => {
            setAboutOpen(false)
            select(guestServices)
          } : undefined}
          onClose={() => setAboutOpen(false)}
        />
      ) : null}

      {planner.open ? (
        <PlanSheet
          busy={planner.busy}
          streamed={planner.streamed}
          proposal={planner.proposal(parked.label)}
          onSubmit={(t) => void planner.submit(t)}
          onSwap={planner.swap}
          onRemove={planner.remove}
          onAccept={acceptPlan}
          onClose={planner.close}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsDialog
          now={now}
          source={clockSource}
          onClearParked={clearParked}
          onClearVisits={() => setVisits(clearVisits())}
          onSimulate={simulateVisit}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}

      {confirmReset ? (
        <ConfirmDialog
          title="Start over?"
          confirmLabel="Start over"
          cancelLabel="Keep going"
          onConfirm={() => {
            setConfirmReset(false)
            reset()
          }}
          onCancel={() => setConfirmReset(false)}
        >
          We’ll take you back to <strong className="font-semibold text-text-primary">{parked.label}</strong> and clear your current directions. Your parking spot and the places you’ve shopped stay saved.
        </ConfirmDialog>
      ) : null}

      {farewell ? (
        <FarewellDialog visited={shopped.map((v) => v.store)} trip={farewell.trip} onClose={() => setFarewell(undefined)} />
      ) : null}

      {nearbyOpen && arrivedAt ? (
        <NearbyDialog
          hereLabel={arrivedAt.displayName}
          now={now}
          restroom={nearbyFromHere.restroom}
          nearby={nearbyFromHere.nearby}
          parkedLabel={parkedDoor ? parked.label : undefined}
          // On a trip, a nearby store is a detour: the trip stays active and its card returns on arrival.
          onGo={(s) => {
            noteSource('nearby')
            detour(s)
          }}
          onBackToCar={backToCar}
          onClose={() => setNearbyOpen(false)}
          trip={tripProgress}
        />
      ) : null}
    </div>
  )
}
