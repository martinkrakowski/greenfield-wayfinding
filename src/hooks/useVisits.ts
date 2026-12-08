import { useMemo, useState } from 'react'
import type { ShoppedItem } from '../components/ShoppedList'
import { loadVisits, type Visit } from '../lib/history'
import type { Store } from '../lib/stores'

/** "Places I've shopped": the visit history on this device, joined to the stores on the map. */
export function useVisits(stores: Store[]) {
  const [visits, setVisits] = useState<Visit[]>(() => loadVisits())
  const shopped = useMemo<ShoppedItem[]>(
    () => visits.flatMap((v) => {
      const store = stores.find((s) => s.id === v.id)
      return store ? [{ store, at: v.at }] : []
    }),
    [visits, stores],
  )
  return { visits, setVisits, shopped }
}
