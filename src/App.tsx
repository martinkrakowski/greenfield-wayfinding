import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { MapView, useMapData } from '@mappedin/react-sdk'
import type { Door, MapData, Space } from '@mappedin/mappedin-js'
import { venue } from './config/venue'
import { buildDirectory, type Store } from './lib/stores'
import { buildSteps } from './lib/steps'
import { MapLayer, type MapActions } from './components/MapLayer'
import { Directory } from './components/Directory'
import { RoutePanel } from './components/RoutePanel'
import { NearbyDialog, type NearbyItem } from './components/NearbyDialog'
import { ShoppedList, type ShoppedItem } from './components/ShoppedList'
import { ConfirmDialog } from './components/ConfirmDialog'
import { AboutDialog } from './components/AboutDialog'
import { about } from './config/about'
import { clearParkedAt, hereTarget, loadParkedAt, makeHere, nearbyStores, nearestRestroom, parkingDestination, saveParkedAt } from './lib/here'
import { Button, CarIcon, MinusIcon, PinIcon, PlusIcon, RecenterIcon, ResetIcon, Skeleton, cn } from './ui'
import { useViewport } from './lib/useViewport'
import { useRoute } from './lib/useRoute'
import { useSheet } from './lib/useSheet'
import { useNow, type ClockSource } from './lib/useNow'
import { clockLabel, openStatus, opensLabel, type OpenStatus } from './lib/hours'
import { clearVisits, loadVisits, recordVisit, type Visit } from './lib/history'
import { clearTrips, loadTripsAfterReload, saveTrip } from './lib/trips'
import type { Trip } from './lib/plan'
import { SettingsProvider, useSettings } from './lib/settings'
import { SettingsDialog } from './components/SettingsDialog'
import { TripsList } from './components/TripsList'
import { PlanSheet } from './components/PlanSheet'
import { usePlanner } from './lib/usePlanner'

const PANEL_W = 400
/** Collapsed sheet height on phones: the grip, the search row and the "You're at" strip; the next step during a route. */
const PEEK_DIRECTORY_PX = 196
const PEEK_ROUTE_PX = 264
const SNAP_LABEL = { peek: 'collapsed', half: 'half open', full: 'expanded' } as const
const ENTRANCE_IDS: readonly string[] = venue.parkingEntrances.map((e) => e.id)

/** Is this store the stop a trip is waiting for, or the car it ends at? Anything else abandons the trip. */
function isTripTarget(trip: Trip, s: Store): boolean {
  if (s.kind === 'parking') return trip.home
  return trip.stops.some((x) => !x.done && x.id === s.id)
}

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

  // "Where I parked": remembered on this device, so it survives a reload and the walk back.
  // With nothing saved, the default entrance from Demo settings.
  const { settings } = useSettings()
  const [savedParkedId, setSavedParkedId] = useState<string | undefined>(() => loadParkedAt(ENTRANCE_IDS))
  const parkedId = savedParkedId ?? settings.defaultEntrance
  const parked = venue.parkingEntrances.find((e) => e.id === parkedId)!
  const parkedDoor = doors.get(parked.doorId)

  // Where the visitor is now: the parking entrance, or the store they last arrived at.
  const [arrivedAt, setArrivedAt] = useState<Store>()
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
  const [confirmReset, setConfirmReset] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [recenterKey, setRecenterKey] = useState(0)
  const mapActions = useRef<MapActions | null>(null)
  const sheet = useSheet(viewportH, selected ? PEEK_ROUTE_PX : PEEK_DIRECTORY_PX)
  const { setSnap } = sheet
  const [visits, setVisits] = useState<Visit[]>(() => loadVisits())
  const shopped = useMemo<ShoppedItem[]>(
    () => visits.flatMap((v) => {
      const store = stores.find((s) => s.id === v.id)
      return store ? [{ store, at: v.at }] : []
    }),
    [visits, stores],
  )
  const [showShopped, setShowShopped] = useState(false)
  // "My planned trips": accepted trips on this device, and the one being walked now.
  // A trip still active from before a reload is not resumed: it is saved as abandoned.
  const [trips, setTrips] = useState<Trip[]>(() => loadTripsAfterReload())
  const [showTrips, setShowTrips] = useState(false)
  const [activeTrip, setActiveTrip] = useState<Trip>()
  const persistTrip = useCallback((trip: Trip) => setTrips(saveTrip(trip)), [])
  /** Save a trip with its final status (done or abandoned) and stop walking it. */
  const finishTrip = useCallback((trip: Trip, status: Trip['status']) => {
    persistTrip({ ...trip, status })
    setActiveTrip(undefined)
  }, [persistTrip])

  // Route whenever destination, start or accessibility changes; each new route starts at the overview.
  // Opening hours: a closed store asks before routing ("Navigate anyway"); open ones show when they close.
  const { now, source: clockSource } = useNow()
  const [goAnywayId, setGoAnywayId] = useState<string>()
  const selectedStatus = settings.respectHours && selected && stores.some((s) => s.id === selected.id) ? openStatus(selected.displayName, now) : undefined
  // A closed store, trip stop or not, asks first ("Navigate anyway"); the trip stays active through the gate.
  const closedGated = !!selectedStatus && !selectedStatus.open && goAnywayId !== selected?.id
  // Picking the store the visitor is standing in: say so rather than route it to itself (no steps).
  const alreadyHere = !!selected && !!arrivedAt && selected.id === arrivedAt.id
  const route = useRoute(mapData, origin, closedGated || alreadyHere ? undefined : selected, accessible)
  const directions = route.directions
  const routeError = alreadyHere ? `You’re already at ${selected.displayName}.` : route.error
  useEffect(() => setActiveStep(null), [directions])

  // Reaching the arrival step counts as a visit, so history isn't lost if Done is skipped.
  useEffect(() => {
    if (!selected || activeStep === null || activeStep !== steps.length - 1) return
    if (stores.some((s) => s.id === selected.id)) setVisits(recordVisit(selected.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- steps is derived from selected/directions
  }, [activeStep, selected, stores])

  const steps = useMemo(() => {
    if (!directions || !selected || !here) return []
    const startText = here.kind === 'entrance' ? `Enter the mall from ${here.label}` : `Leave ${here.label}`
    const arriveText = selected.kind === 'parking' ? `Exit to ${selected.displayName}` : `${selected.displayName} is ahead of you`
    const exclude = [selected.space, here.kind === 'store' ? here.store.space : undefined].filter((x): x is Space => !!x && 'locationProfiles' in x)
    return buildSteps(directions, mapData, { startText, arriveText, exclude })
  }, [directions, selected, mapData, here])

  // "What's nearby" from where the visitor now is: the nearest restroom, and the closest other
  // stores, which points people past the anchors at smaller tenants (the customer's problem).
  const nearbyFromHere = useMemo(
    () => (arrivedAt ? { nearby: nearbyStores(mapData, stores, arrivedAt), restroom: nearestRestroom(mapData, arrivedAt.space) } : { nearby: [] as NearbyItem[], restroom: undefined }),
    [arrivedAt, stores, mapData],
  )

  /** Show a store as the current route, without trip rules. */
  const pick = useCallback((s: Store) => {
    setSelected(s)
    // A new selection starts at the overview, so the visit effect can't fire for the previous route's last step.
    setActiveStep(null)
    setCollapsed(false)
    setNearbyOpen(false)
    setShowShopped(false)
    setShowTrips(false)
    setSnap('half')
    ;(document.activeElement as HTMLElement | null)?.blur()
  }, [setSnap])
  // A manual pick that isn't the trip's current stop (or its car) abandons the trip.
  const select = useCallback((s: Store) => {
    if (activeTrip && !isTripTarget(activeTrip, s)) finishTrip(activeTrip, 'abandoned')
    pick(s)
  }, [activeTrip, finishTrip, pick])
  /**
   * Start a trip: route to its first stop not yet done, and save it. Returns false, changing
   * nothing, when no stop resolves to a store on the map.
   */
  const startTrip = useCallback((planned: Trip): boolean => {
    const resolves = planned.stops.some((s) => !s.done && stores.some((x) => x.id === s.id))
    if (!resolves) return false
    if (activeTrip && activeTrip.id !== planned.id) finishTrip(activeTrip, 'abandoned')
    // A stop where the visitor already is counts as done: routing a store to itself has no steps.
    const trip: Trip = { ...planned, stops: planned.stops.map((s) => (s.id === arrivedAt?.id ? { ...s, done: true } : s)) }
    const first = trip.stops.filter((s) => !s.done).map((s) => stores.find((x) => x.id === s.id)).find((x): x is Store => !!x)
    if (first) {
      setActiveTrip(trip)
      persistTrip(trip)
      pick(first)
      return true
    }
    if (trip.home && parkedDoor) {
      setActiveTrip(trip)
      persistTrip(trip)
      pick(parkingDestination(parked.label, parked.detail, parkedDoor))
      return true
    }
    finishTrip(trip, 'done')
    return true
  }, [activeTrip, arrivedAt, finishTrip, persistTrip, pick, stores, parkedDoor, parked])

  // "Plan my trip": the AI planner (or on-device), its proposal, and Accept -> a trip.
  const planner = usePlanner({ stores, now, useAi: settings.planner === 'ai', respectHours: settings.respectHours })
  const acceptPlan = useCallback(() => {
    const trip = planner.toTrip()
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
      setArrivedAt(undefined)
      setSelected(undefined)
      setSnap('peek')
      return
    }
    setArrivedAt(selected)
    if (stores.some((s) => s.id === selected.id)) setVisits(recordVisit(selected.id))
    if (activeTrip) {
      // On a trip: this stop is done; route on to the next one (or home), never the Nearby dialog.
      const stops = activeTrip.stops.map((s) => (s.id === selected.id ? { ...s, done: true } : s))
      const trip: Trip = { ...activeTrip, stops }
      const next = stops.filter((s) => !s.done).map((s) => stores.find((x) => x.id === s.id)).find((x): x is Store => !!x)
      if (next) {
        setActiveTrip(trip)
        persistTrip(trip)
        // pick() clears the step first, so the arrival-step visit effect can't fire for the previous leg.
        pick(next)
        return
      }
      if (trip.home && parkedDoor) {
        setActiveTrip(trip)
        persistTrip(trip)
        pick(parkingDestination(parked.label, parked.detail, parkedDoor))
        return
      }
      finishTrip(trip, 'done')
      setSelected(undefined)
      setSnap('peek')
      return
    }
    setSelected(undefined)
    setSnap('peek')
    setNearbyOpen(true)
  }, [selected, stores, activeTrip, finishTrip, persistTrip, pick, parkedDoor, parked, setSnap])
  const reset = useCallback(() => {
    if (activeTrip) finishTrip(activeTrip, 'abandoned')
    setArrivedAt(undefined)
    setSelected(undefined)
    setNearbyOpen(false)
    setSnap('peek')
  }, [activeTrip, finishTrip, setSnap])
  /** Where the active trip stands, for the route panel's strip. */
  const tripStrip = useMemo(() => {
    if (!activeTrip) return undefined
    const total = activeTrip.stops.length
    const pending = activeTrip.stops.filter((s) => !s.done)
    if (pending.length === 0) return { index: total, total, next: 'Back to your car' }
    const index = total - pending.length + 1
    const following = pending.slice(1).map((s) => stores.find((x) => x.id === s.id)).find((x): x is Store => !!x)
    const next = following ? `Next: ${following.displayName}` : activeTrip.home ? 'Then back to your car' : 'Last stop'
    return { index, total, next }
  }, [activeTrip, stores])
  // Guest services from the About dialog: the directory place with that name, if the map has it.
  const guestServices = useMemo(() => stores.find((s) => s.displayName === about.guestServices.placeName), [stores])

  const startOver = useCallback(() => {
    if (arrivedAt || selected) setConfirmReset(true)
    else {
      reset()
      setRecenterKey((k) => k + 1)
    }
  }, [arrivedAt, selected, reset])
  const changeParked = useCallback((id: string) => {
    setSavedParkedId(id)
    saveParkedAt(id, ENTRANCE_IDS)
    setArrivedAt(undefined)
  }, [])
  // Demo settings: visitor memory.
  const clearParked = useCallback(() => {
    clearParkedAt()
    setSavedParkedId(undefined)
    setArrivedAt(undefined)
  }, [])
  // "Default parking entrance" changed in Demo settings (or Restore demo defaults): start from it now.
  // Without this, a parking spot remembered earlier keeps overriding the new default, on screen and after reload.
  const defaultEntranceRef = useRef(settings.defaultEntrance)
  useEffect(() => {
    if (defaultEntranceRef.current === settings.defaultEntrance) return
    defaultEntranceRef.current = settings.defaultEntrance
    clearParked()
  }, [settings.defaultEntrance, clearParked])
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
  }, [changeParked, settings.defaultEntrance, stores, visits])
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

  let panelBody: ReactNode
  if (selected) {
    panelBody = (
      <RoutePanel
        store={selected}
        originLabel={here?.label ?? parked.label}
        fromParking={here?.kind !== 'store'}
        steps={steps}
        totalDistance={directions?.distance ?? 0}
        activeStep={activeStep}
        accessible={accessible}
        routeError={routeError}
        onAccessibleChange={setAccessible}
        onStepChange={setActiveStep}
        compact={!isDesktop && sheet.snap === 'peek'}
        hoursLine={hoursLineFor(selectedStatus)}
        closedGate={closedGated && selectedStatus ? { opensText: opensLabel(selectedStatus), onNavigateAnyway: () => setGoAnywayId(selected.id) } : undefined}
        onClose={close}
        onArrive={arrive}
        tripStrip={tripStrip}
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
        onSelect={select}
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
        banner={arrivedAt ? <ArrivedBanner store={arrivedAt} onBackToCar={parkedDoor ? backToCar : undefined} /> : undefined}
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
            onSelectStore={select}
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
      <section
        aria-label="Wayfinding"
        className={cn(
          'absolute z-10 flex flex-col bg-background shadow-lg',
          isDesktop ? cn('top-4 left-4 rounded-xl', !collapsed && 'bottom-4') : 'inset-x-0 bottom-0 overflow-hidden rounded-t-xl',
          !isDesktop && !sheet.dragging && 'transition-[height] duration-300 ease-default',
        )}
        style={isDesktop ? { width: PANEL_W } : { height: sheet.heightPx }}
      >
        {/* The grip moves the sheet on phones. */}
        {isDesktop ? (
          <div className="h-3 shrink-0" />
        ) : (
          <div {...sheet.handlers} className="shrink-0 touch-none select-none">
            <button
              type="button"
              data-grip
              onClick={sheet.onGripClick}
              aria-label={`Panel ${SNAP_LABEL[sheet.snap]}. Tap to resize`}
              className="flex h-7 w-full cursor-grab items-center justify-center active:cursor-grabbing"
            >
              <span className="h-1.5 w-10 rounded-full bg-border-hover" />
            </button>
          </div>
        )}

        {panelBody}
      </section>

      <MapBrand onOpen={() => setAboutOpen(true)} />

      {/* Map controls: zoom (desktop), recentre, and start over. */}
      <div
        role="group"
        aria-label="Map controls"
        // Under the shelf (z-5 vs z-10), so a shelf dragged or snapped over them always covers them.
        // Hidden by class, not the hidden attribute: `flex` would override the attribute's display:none.
        className={cn(
          'absolute right-4 z-[5] flex flex-col overflow-hidden rounded-xl bg-background shadow-md',
          !isDesktop && !sheet.dragging && 'transition-[bottom] duration-300 ease-default',
          !isDesktop && sheet.snap === 'full' && 'hidden',
        )}
        style={{ bottom: isDesktop ? 16 : sheetPx + 16 }}
      >
        {isDesktop ? (
          <>
            <MapButton label="Zoom in" onClick={() => mapActions.current?.zoom(1)}><PlusIcon /></MapButton>
            <MapButton label="Zoom out" onClick={() => mapActions.current?.zoom(-1)}><MinusIcon /></MapButton>
          </>
        ) : null}
        <MapButton label="Recentre map" onClick={() => setRecenterKey((k) => k + 1)}><RecenterIcon /></MapButton>
        {/* Always visible. With a route or an arrival to lose it asks first; with nothing to
            lose it just returns to the starting view. */}
        <MapButton label="Start over" onClick={startOver}><ResetIcon /></MapButton>
      </div>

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

      {nearbyOpen && arrivedAt ? (
        <NearbyDialog
          hereLabel={arrivedAt.displayName}
          restroom={nearbyFromHere.restroom}
          nearby={nearbyFromHere.nearby}
          parkedLabel={parkedDoor ? parked.label : undefined}
          onGo={select}
          onBackToCar={backToCar}
          onClose={() => setNearbyOpen(false)}
        />
      ) : null}
    </div>
  )
}

/** A fresh id for a re-planned trip; ids must match the trips store's pattern. */
function newTripId(): string {
  return `trip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function MapButton({ label, onClick, children }: Readonly<{ label: string; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-11 place-items-center text-text-secondary transition-colors not-first:border-t not-first:border-border hover:bg-surface-2 hover:text-text-emphasis"
    >
      {children}
    </button>
  )
}

/** Bottom of the main panel: says when the clock is not real time, and opens Demo settings. */
function DemoFooter({ now, source, onOpen }: Readonly<{ now: Date; source: ClockSource; onOpen: () => void }>) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-[13px]">
      <span className="text-text-muted">
        {source === 'real' ? 'Real time' : 'Demo time'} · <span className="font-medium text-text-secondary">{clockLabel(now)}</span>
      </span>
      <button type="button" onClick={onOpen} aria-haspopup="dialog" className="flex h-9 items-center rounded-md px-2 font-semibold text-brand-primary hover:bg-surface-2">
        Demo settings
      </button>
    </div>
  )
}

function ArrivedBanner({ store, onBackToCar }: Readonly<{ store: Store; onBackToCar?: () => void }>) {
  return (
    <div className="mx-4 mt-2 flex items-center gap-2 rounded-lg bg-brand-tint px-3 py-2 text-[15px] text-brand-on-tint">
      <PinIcon size={16} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">
        You’re at <span className="font-bold">{store.displayName}</span>
      </span>
      {onBackToCar ? (
        <button type="button" onClick={onBackToCar} className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-background px-3 text-sm font-semibold text-brand-primary shadow-sm">
          <CarIcon size={14} /> Back to my car
        </button>
      ) : null}
    </div>
  )
}

/** Time after mount before the brand card fades in: after the map has settled and the first camera
 *  move has begun (MapLayer waits 750 ms), so it doesn't compete with the loading animation. */
const BRAND_DELAY_MS = 900

/** "Greenfield Mall" in the map's top-right corner; opens the About dialog. Fades in once the map settles. */
function hoursLineFor(s: OpenStatus | undefined): { open: boolean; text: string } | undefined {
  if (!s) return undefined
  if (s.open) return { open: true, text: `Open · closes ${s.closes}` }
  return { open: false, text: s.opens ? `Closed · ${opensLabel(s).replace(/^Opens/, 'opens')}` : 'Closed' }
}

function MapBrand({ onOpen }: Readonly<{ onOpen: () => void }>) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShown(true), BRAND_DELAY_MS)
    return () => clearTimeout(t)
  }, [])
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="About Greenfield Mall"
      aria-haspopup="dialog"
      tabIndex={shown ? 0 : -1}
      className={cn(
        'absolute top-4 right-4 z-10 flex items-center gap-2.5 rounded-xl bg-background/90 py-2.5 pr-4 pl-2.5 shadow-md backdrop-blur-sm transition-[opacity,transform,box-shadow] duration-500 ease-default hover:shadow-lg',
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-1 opacity-0',
      )}
    >
      <img src="/favicon.svg" alt="" className="size-7" />
      <span className="text-[15px] font-bold tracking-tight text-text-emphasis">Greenfield Mall</span>
    </button>
  )
}

function Loading() {
  return (
    <div role="status" className="grid h-full place-items-center bg-surface p-6">
      <div className="w-full max-w-xs text-center">
        <img src="/favicon.svg" alt="" className="mx-auto size-14" />
        <p className="mt-4 text-lg font-bold text-text-emphasis">Greenfield Mall</p>
        <p className="mt-1 text-sm text-text-muted">Loading the mall map…</p>
        <div className="mt-6 space-y-2">
          <Skeleton className="h-3" />
          <Skeleton className="mx-auto h-3 w-2/3" />
        </div>
      </div>
    </div>
  )
}

function LoadError({ message }: { message: string }) {
  return (
    <div role="alert" className="grid h-full place-items-center bg-surface p-6">
      <div className="max-w-sm text-center">
        <p className="text-lg font-bold text-text-emphasis">We couldn’t load the map</p>
        <p className="mt-2 text-sm text-text-muted">Check your connection and try again. If you’re in the mall, directories are by every entrance.</p>
        <Button className="mt-5" onClick={() => location.reload()}>Try again</Button>
        <p className="mt-4 text-xs text-text-muted">{message}</p>
      </div>
    </div>
  )
}
