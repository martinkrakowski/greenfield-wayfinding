import { useCallback, useState } from 'react'
import type { Trip } from '../lib/plan'
import { loadTripsAfterReload, saveTrip } from '../lib/trips'

/**
 * "My planned trips": accepted trips on this device, and the one being walked now.
 * A trip still active from before a reload is not resumed: it is saved as abandoned.
 */
export function useTrips() {
  const [trips, setTrips] = useState<Trip[]>(() => loadTripsAfterReload())
  const [activeTrip, setActiveTrip] = useState<Trip>()
  const persistTrip = useCallback((trip: Trip) => setTrips(saveTrip(trip)), [])
  /** Save a trip with its final status (done or abandoned) and stop walking it. */
  const finishTrip = useCallback((trip: Trip, status: Trip['status']) => {
    persistTrip({ ...trip, status })
    setActiveTrip(undefined)
  }, [persistTrip])
  return { trips, setTrips, activeTrip, setActiveTrip, persistTrip, finishTrip }
}
