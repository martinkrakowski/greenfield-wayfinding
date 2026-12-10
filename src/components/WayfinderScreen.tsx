import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { inDateWindow, listings } from '../config/promotions'
import { hoursLineFor, opensLabel } from '../lib/hours'
import { clearVisits } from '../lib/history'
import { followedLevel, useShownLevel } from '../lib/level'
import { LevelNamesContext, levelNames } from '../lib/levelNames'
import { backLabel } from '../lib/entryWording'
import { hereTarget } from '../lib/here'
import { noteSource } from '../lib/metrics'
import { canAddStop } from '../lib/onTheWay'
import { viaConnectors } from '../lib/steps'
import { clearTrips, newTripId } from '../lib/trips'
import type { Store } from '../lib/stores'
import type { Wayfinder } from '../lib/useWayfinder'
import { AboutDialog } from './AboutDialog'
import { ArrivedBanner } from './ArrivedBanner'
import { ConfirmDialog } from './ConfirmDialog'
import { DealsDialog } from './DealsDialog'
import { DemoFooter } from './DemoFooter'
import { Directory } from './Directory'
import { FarewellDialog } from './FarewellDialog'
import { LevelSwitcher } from './LevelSwitcher'
import { LoopCard } from './LoopCard'
import { MapBrand } from './MapBrand'
import { MapControls } from './MapControls'
import { NearbyDialog } from './NearbyDialog'
import { PanelShell } from './PanelShell'
import { PlanSheet } from './PlanSheet'
import { RoutePanel } from './RoutePanel'
import { SettingsDialog } from './SettingsDialog'
import { ShoppedList } from './ShoppedList'
import { TripsList } from './TripsList'

type Props = Readonly<{ w: Wayfinder }>

/** The "closed right now" gate of the route panel: navigate anyway, pick an alternative, or skip the stop. */
function closedGateFor(w: Wayfinder) {
  const { closedGated, selectedStatus, selected, activeTrip, closedAlternatives, setGoAnywayId, detour, skipStop } = w
  if (!closedGated || !selectedStatus || !selected) return undefined
  const skippable = activeTrip?.stops.some((s) => !s.done && s.id === selected.id)
  return {
    opensText: opensLabel(selectedStatus),
    onNavigateAnyway: () => setGoAnywayId(selected.id),
    alternatives: closedAlternatives,
    onPickAlternative: (s: Store) => {
      noteSource('nearby')
      detour(s)
    },
    onSkipStop: skippable ? skipStop : undefined,
  }
}

/** The "On your way" offer, for a nudged device with room for one more stop. */
function onTheWayFor(w: Wayfinder) {
  const { nudged, onTheWay, activeTrip, addOnTheWay } = w
  if (!nudged || !onTheWay || !canAddStop(activeTrip)) return undefined
  return { name: onTheWay.store.displayName, detour: onTheWay.detour, onAdd: addOnTheWay }
}

/** What sits above the directory: where the visitor arrived, or why routes from the car are unavailable. */
function bannerFor(w: Wayfinder): ReactNode {
  const { arrivedAt, parkedPlace, backToCar, parkedNotice } = w
  if (arrivedAt) return <ArrivedBanner store={arrivedAt} onBackToCar={parkedPlace ? backToCar : undefined} backText={backLabel(w.parked.kind, w.parked.label)} />
  if (!parkedNotice) return undefined
  return <output className="mx-2 mb-2 block rounded-md bg-surface-2 p-2 text-[13px] text-text-secondary">{parkedNotice}</output>
}

function RouteBody({ w }: Props) {
  const { selected, here, parked, viewport, sheet } = w
  if (!selected) return null
  return (
    <RoutePanel
      store={selected}
      now={w.now}
      originLabel={here?.label ?? parked.label}
      fromParking={here?.kind !== 'store'}
      steps={w.steps}
      totalDistance={w.route.distance}
      totalTransferS={w.route.transferS}
      via={viaConnectors(w.directions)}
      activeStep={w.activeStep}
      accessible={w.accessible}
      routeError={w.routeError}
      onAccessibleChange={w.setAccessible}
      onStepChange={w.changeStep}
      scenic={w.scenicOffer}
      compact={!viewport.isDesktop && sheet.snap === 'peek'}
      hoursLine={hoursLineFor(w.selectedStatus)}
      closedGate={closedGateFor(w)}
      onClose={w.close}
      onArrive={w.arrive}
      tripStrip={w.tripStrip}
      onTheWay={onTheWayFor(w)}
    />
  )
}

function DirectoryBody({ w }: Props) {
  const { viewport, setCollapsed, setShowShopped, setShowTrips, sheet, activeTrip, tripStrip, nearbyOpen, browseLoop, parked, parkedPlace } = w
  const { isDesktop } = viewport
  const openList = (show: 'shopped' | 'trips') => {
    setShowShopped(show === 'shopped')
    setShowTrips(show === 'trips')
    setCollapsed(false)
    sheet.setSnap('half')
  }
  const resumable = activeTrip && tripStrip && !nearbyOpen
  return (
    <Directory
      venueName={w.runtime.source.name}
      now={w.now}
      hoursOn={w.settings.respectHours}
      footer={<DemoFooter now={w.now} source={w.clockSource} onOpen={() => w.setSettingsOpen(true)} />}
      stores={w.stores}
      intent={w.intent}
      onIntentChange={w.setIntent}
      distanceOf={w.origin ? w.distanceFromHere : undefined}
      walkLabelOf={w.origin ? w.walkLabelFromHere : undefined}
      loopCard={browseLoop ? <LoopCard loop={browseLoop} endLabel={parkedPlace ? parked.label : undefined} onStart={w.startLoop} /> : undefined}
      onSelect={w.detour}
      tripResume={resumable ? { ...tripStrip, onResume: w.continueTrip, onEnd: () => w.finishTrip(activeTrip, 'abandoned') } : undefined}
      onSearchFocus={() => (isDesktop ? setCollapsed(false) : sheet.setSnap('full'))}
      shoppedCount={w.shopped.length}
      onOpenShopped={() => openList('shopped')}
      tripsCount={w.trips.length}
      onOpenPlanner={w.planner.openSheet}
      onOpenTrips={() => openList('trips')}
      parkedId={w.parkedId}
      onParkedChange={w.changeParked}
      collapsed={isDesktop && w.collapsed}
      onToggleCollapsed={isDesktop ? () => setCollapsed((c) => !c) : undefined}
      banner={bannerFor(w)}
    />
  )
}

function TripsBody({ w }: Props) {
  const { startTrip, setTrips, setActiveTrip, setShowTrips } = w
  return (
    <TripsList
      trips={w.trips}
      stores={w.stores}
      onReplan={(trip) => startTrip({ ...trip, id: newTripId(), at: Date.now(), status: 'active', stops: trip.stops.map((s) => ({ ...s, done: false })) })}
      onClear={() => {
        setTrips(clearTrips())
        setActiveTrip(undefined)
      }}
      onBack={() => setShowTrips(false)}
    />
  )
}

/** The panel's content: the route, the list of shopped stores, the planned trips, or the directory. */
function PanelBody({ w }: Props) {
  if (w.selected) return <RouteBody w={w} />
  if (w.showShopped) return <ShoppedList items={w.shopped} onSelect={w.select} onClear={() => w.setVisits(clearVisits())} onBack={() => w.setShowShopped(false)} />
  if (w.showTrips) return <TripsBody w={w} />
  return <DirectoryBody w={w} />
}

/** Deals, About, the planner and the demo settings. */
function InfoDialogs({ w }: Props) {
  const { dealsOpen, aboutOpen, settingsOpen, planner, guestServices, setAboutOpen } = w
  const openGuestServices = guestServices
    ? () => {
        setAboutOpen(false)
        w.select(guestServices)
      }
    : undefined
  return (
    <>
      {dealsOpen ? (
        <DealsDialog
          stores={w.stores}
          now={w.now}
          hoursOn={w.settings.respectHours}
          onGo={(s) => {
            noteSource('deals')
            w.detour(s)
          }}
          onClose={() => w.setDealsOpen(false)}
          checkin={w.checkin.result}
          redeemedStore={w.checkin.store}
        />
      ) : null}
      {aboutOpen ? <AboutDialog onGuestServices={openGuestServices} onClose={() => setAboutOpen(false)} /> : null}
      {planner.open ? (
        <PlanSheet
          busy={planner.busy}
          streamed={planner.streamed}
          proposal={planner.proposal(w.parked.label)}
          onSubmit={(t) => void planner.submit(t)}
          onSwap={planner.swap}
          onRemove={planner.remove}
          onAccept={w.acceptPlan}
          onClose={planner.close}
        />
      ) : null}
      {settingsOpen ? (
        <SettingsDialog
          now={w.now}
          source={w.clockSource}
          onClearParked={w.clearParked}
          onClearVisits={() => w.setVisits(clearVisits())}
          onSimulate={w.simulateVisit}
          onClose={() => w.setSettingsOpen(false)}
        />
      ) : null}
    </>
  )
}

/** Start over, the thank-you card and the "Stop done" card. */
function FlowDialogs({ w }: Props) {
  const { confirmReset, farewell, nearbyOpen, arrivedAt, parked, parkedPlace, nearbyFromHere } = w
  return (
    <>
      {confirmReset ? (
        <ConfirmDialog
          title="Start over?"
          confirmLabel="Start over"
          cancelLabel="Keep going"
          onConfirm={() => {
            w.setConfirmReset(false)
            w.reset()
          }}
          onCancel={() => w.setConfirmReset(false)}
        >
          We’ll take you back to <strong className="font-semibold text-text-primary">{parked.label}</strong> and clear your current directions. Your parking spot and the places you’ve shopped stay saved.
        </ConfirmDialog>
      ) : null}
      {farewell ? <FarewellDialog visited={w.shopped.map((v) => v.store)} trip={farewell.trip} venueName={w.runtime.source.name} entry={parked.kind} entryLabel={parked.label} onClose={() => w.setFarewell(undefined)} /> : null}
      {nearbyOpen && arrivedAt ? (
        <NearbyDialog
          hereLabel={arrivedAt.displayName}
          now={w.now}
          restroom={nearbyFromHere.restroom}
          nearby={nearbyFromHere.nearby}
          parkedLabel={parkedPlace ? parked.label : undefined}
          backText={backLabel(parked.kind, parked.label)}
          // On a trip, a nearby store is a detour: the trip stays active and its card returns on arrival.
          onGo={(s) => {
            noteSource('nearby')
            w.detour(s)
          }}
          onBackToCar={w.backToCar}
          onClose={() => w.setNearbyOpen(false)}
          trip={w.tripProgress}
        />
      ) : null}
    </>
  )
}

/** The level the map shows: where the visit points it, until the visitor taps another. */
function useMapLevel(w: Wayfinder) {
  const { source } = w.runtime
  const herePlace = w.here ? hereTarget(w.here) : undefined
  const hereLevelId = herePlace ? source.pointOf(herePlace)?.levelId : undefined
  const followed = followedLevel({
    hereLevelId,
    routeLevelIds: w.directions?.levelIds,
    steps: w.steps,
    activeStep: w.activeStep,
    selectedLevelId: w.selected?.levelId,
    fallbackLevelId: source.defaultLevelId,
  })
  const shown = useShownLevel(followed, { route: w.directions, activeStep: w.activeStep, selectedId: w.selected?.id, herePlace })
  return { ...shown, hereLevelId }
}

/** The map, the panel over it, and every dialog. */
export function WayfinderScreen({ w }: Props) {
  const { MapCanvas } = w.runtime
  const { sheet, viewport, settings } = w
  const level = useMapLevel(w)
  const { levels } = w.runtime.source
  const names = useMemo(() => levelNames(levels), [levels])
  return (
    <LevelNamesContext.Provider value={names}>
    <div className="relative h-full w-full overflow-hidden bg-surface">
      <div className="absolute inset-0" style={{ '--gf-attribution-bottom': `${viewport.isDesktop ? 0 : sheet.snappedPx}px` } as CSSProperties}>
        <MapCanvas
          stores={w.stores}
          here={w.here}
          selected={w.selected}
          route={w.directions}
          steps={w.steps}
          activeStep={w.activeStep}
          onSelectStore={(s) => {
            noteSource('map')
            w.detour(s)
          }}
          inset={w.inset}
          recenterKey={w.recenterKey}
          actionsRef={w.mapActions}
          tilt3d={settings.tilt3d}
          walkingView={settings.walkingView}
          showProgress={settings.showProgress}
          levelId={level.levelId}
          onLevelChange={level.choose}
        />
      </div>

      {/* Panel: left column on desktop, bottom sheet on phones. */}
      <PanelShell isDesktop={viewport.isDesktop} collapsed={w.collapsed} sheet={sheet}>
        <PanelBody w={w} />
      </PanelShell>

      <MapBrand name={w.runtime.source.name} onOpen={() => w.setAboutOpen(true)} onOpenDeals={() => w.setDealsOpen(true)} dealsCount={listings().filter((l) => inDateWindow(l, w.now)).length} />

      <MapControls
        isDesktop={viewport.isDesktop}
        dragging={sheet.dragging}
        snap={sheet.snap}
        sheetPx={sheet.snappedPx}
        onZoom={(delta) => w.mapActions.current?.zoom(delta)}
        onRecenter={() => w.setRecenterKey((k) => k + 1)}
        onStartOver={w.startOver}
        levels={
          levels.length > 1 ? (
            <LevelSwitcher
              levels={levels}
              shownId={level.levelId}
              hereLevelId={level.hereLevelId}
              destinationLevelId={w.selected?.levelId}
              routeLevelIds={w.directions?.levelIds}
              onChoose={level.choose}
            />
          ) : undefined
        }
      />

      <InfoDialogs w={w} />
      <FlowDialogs w={w} />
    </div>
    </LevelNamesContext.Provider>
  )
}
