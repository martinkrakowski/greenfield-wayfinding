import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapView, useMapData } from '@mappedin/react-sdk'
import type { Directions, Door, MapData } from '@mappedin/mappedin-js'
import { venue } from './config/venue'
import { buildDirectory, type Store } from './lib/stores'
import { buildSteps } from './lib/steps'
import { MapLayer } from './components/MapLayer'
import { Directory } from './components/Directory'
import { RoutePanel } from './components/RoutePanel'
import { EntrancePicker } from './components/EntrancePicker'
import { Button, Skeleton, cn } from './ui'
import { useViewport } from './lib/useViewport'

const PANEL_W = 400
/** Bottom-sheet heights on phones, as a fraction of the viewport. The camera insets use the same values. */
const SHEET_PEEK = 0.42
const SHEET_OPEN = 0.62

export default function App() {
  const { mapData, isLoading, error } = useMapData({
    key: import.meta.env.VITE_MAPPEDIN_KEY,
    secret: import.meta.env.VITE_MAPPEDIN_SECRET,
    mapId: venue.mapId,
  })

  if (error) return <LoadError message={error.message} />
  if (isLoading || !mapData) return <Loading />
  return <Wayfinder mapData={mapData} />
}

function Wayfinder({ mapData }: { mapData: MapData }) {
  const { isDesktop, width: viewportW, height: viewportH } = useViewport()
  const stores = useMemo(() => buildDirectory(mapData), [mapData])
  const doors = useMemo(() => new Map((mapData.getByType('door') as Door[]).map((d) => [d.id, d])), [mapData])

  const [entranceId, setEntranceId] = useState<string>(venue.parkingEntrances[0].id)
  const entrance = venue.parkingEntrances.find((e) => e.id === entranceId)!
  const entranceDoor = doors.get(entrance.doorId)

  const [selected, setSelected] = useState<Store>()
  const [accessible, setAccessible] = useState(false)
  const [directions, setDirections] = useState<Directions>()
  const [routeError, setRouteError] = useState<string>()
  const [activeStep, setActiveStep] = useState<number | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  // Route whenever destination, start or accessibility changes.
  useEffect(() => {
    setActiveStep(null)
    setDirections(undefined)
    setRouteError(undefined)
    if (!selected) return
    if (!entranceDoor) {
      setRouteError('This parking entrance is not on the map. Please choose another entrance.')
      return
    }
    let stale = false
    Promise.resolve(mapData.getDirections(entranceDoor, selected.space, { accessible }))
      .then((d) => {
        if (stale) return
        if (d) setDirections(d)
        else setRouteError(accessible ? 'No step-free route found from this entrance. Try another entrance or turn off step-free.' : 'We could not find a route to this store. Please ask at Guest Services.')
      })
      .catch(() => !stale && setRouteError('Something went wrong finding a route. Please try again.'))
    return () => {
      stale = true
    }
  }, [mapData, entranceDoor, selected, accessible])

  const steps = useMemo(
    () => (directions && selected ? buildSteps(directions, mapData, { startLabel: entrance.label, destination: selected.displayName, exclude: [selected.space] }) : []),
    [directions, selected, mapData, entrance.label],
  )

  // "Also nearby": the closest other stores to the destination. Points people past the
  // anchor at smaller tenants (the customer's foot-traffic problem).
  const nearby = useMemo(() => {
    if (!selected) return []
    return stores
      .filter((s) => s.id !== selected.id && s.group !== 'Services')
      .map((s) => ({ s, d: mapData.getDistance(selected.space, s.space) ?? Infinity }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map((x) => x.s)
  }, [selected, stores, mapData])

  const select = useCallback((s: Store) => {
    setSelected(s)
    setSheetOpen(true)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }, [])
  const close = useCallback(() => {
    setSelected(undefined)
    setSheetOpen(false)
  }, [])

  // Keep the route framed inside the part of the map the panel doesn't cover. A new
  // object on every viewport change makes the camera refit on resize and rotation.
  const sheetPx = Math.round(viewportH * (sheetOpen || selected ? SHEET_OPEN : SHEET_PEEK))
  const inset = useMemo(
    () => (isDesktop ? { top: 80, right: 48, bottom: 48, left: PANEL_W + 64 } : { top: 72, right: 24, bottom: sheetPx + 24, left: 24 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- viewportW is a deliberate refit trigger
    [isDesktop, sheetPx, viewportW],
  )

  return (
    <div className="relative h-full w-full overflow-hidden bg-surface">
      <div className="absolute inset-0">
        <MapView mapData={mapData} options={{ outdoorView: { enabled: true } }} style={{ width: '100%', height: '100%' }}>
          <MapLayer
            stores={stores}
            entranceDoor={entranceDoor}
            entranceLabel={entrance.label}
            selected={selected}
            directions={directions}
            steps={steps}
            activeStep={activeStep}
            onSelectStore={select}
            inset={inset}
          />
        </MapView>
      </div>

      {/* Panel: left column on desktop, bottom sheet on phones. */}
      <section
        aria-label="Wayfinding"
        className={cn(
          'absolute z-10 flex flex-col bg-background shadow-lg',
          isDesktop
            ? 'top-4 bottom-4 left-4 rounded-xl'
            : cn('inset-x-0 bottom-0 rounded-t-xl transition-[height] duration-300 ease-default', ),
        )}
        style={isDesktop ? { width: PANEL_W } : { height: `${(sheetOpen || selected ? SHEET_OPEN : SHEET_PEEK) * 100}%` }}
      >
        {!isDesktop ? (
          <button type="button" aria-label={sheetOpen ? 'Collapse panel' : 'Expand panel'} onClick={() => setSheetOpen((o) => !o)} className="flex h-6 w-full shrink-0 items-center justify-center">
            <span className="h-1.5 w-10 rounded-full bg-border-hover" />
          </button>
        ) : null}

        <header className={cn('flex shrink-0 items-center justify-between gap-3 px-4', isDesktop ? 'pt-4 pb-3' : 'pb-3')}>
          <Brand />
          <EntrancePicker value={entranceId} onChange={setEntranceId} />
        </header>

        {selected ? (
          <RoutePanel
            store={selected}
            entranceLabel={entrance.label}
            steps={steps}
            totalDistance={directions?.distance ?? 0}
            activeStep={activeStep}
            accessible={accessible}
            routeError={routeError}
            onAccessibleChange={setAccessible}
            onStepChange={setActiveStep}
            onClose={close}
            nearby={nearby}
            onSelectNearby={select}
          />
        ) : (
          <Directory stores={stores} onSelect={select} onSearchFocus={() => setSheetOpen(true)} />
        )}
      </section>
    </div>
  )
}

function Brand() {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <img src="/favicon.svg" alt="" className="size-8" />
      <div className="min-w-0 leading-tight">
        <div className="truncate text-[15px] font-bold text-text-emphasis">Greenfield Mall</div>
        <div className="text-[12px] text-text-muted">Find your way</div>
      </div>
    </div>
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
