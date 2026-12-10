import { useCallback, useState } from 'react'
import type { Trip } from '../lib/plan'
import { loadTripsAfterReload, saveTrip } from '../lib/trips'
import { LOOP_TRIP_TEXT } from '../lib/metrics'
import { useMeasure } from '../lib/useMeasure'

/**
 * "My planned trips": accepted trips on this device, and the one being walked now.
 * A trip still active from before a reload is not resumed: it is saved as abandoned.
 */
export function useTrips() {
  const [trips, setTrips] = useState<Trip[]>(() => loadTripsAfterReload())
  const [activeTrip, setActiveTrip] = useState<Trip>()
  const { track } = useMeasure()
  const persistTrip = useCallback((trip: Trip) => setTrips(saveTrip(trip)), [])
  /** Save a trip with its final status (done or abandoned) and stop walking it. */
  const finishTrip = useCallback((trip: Trip, status: Trip['status']) => {
    persistTrip({ ...trip, status })
    setActiveTrip(undefined)
    if (status === 'abandoned') track({ type: 'trip_abandoned' })
    else if (status === 'done' && trip.text === LOOP_TRIP_TEXT) track({ type: 'loop_completed' })
  }, [persistTrip, track])
  return { trips, setTrips, activeTrip, setActiveTrip, persistTrip, finishTrip }
}
