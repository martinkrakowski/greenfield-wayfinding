import { useEffect, useMemo, useState } from 'react'
import type { Door, MapData, Space } from '@mappedin/mappedin-js'
import { firstWithPath, onTheWayCandidates, type OnTheWay } from './onTheWay'
import type { Store } from './stores'

/**
 * The one "On your way" suggestion for the current route, or undefined. On a step-free route a
 * candidate only counts when both legs (origin to it, it to the destination) have a step-free path.
 */
export function useOnTheWay(
  mapData: MapData,
  stores: readonly Store[],
  origin: Door | Space | undefined,
  destination: Store | undefined,
  isOpen: (s: Store) => boolean,
  accessible: boolean,
  exclude: ReadonlySet<string>,
): OnTheWay | undefined {
  const candidates = useMemo(
    () => (origin && destination ? onTheWayCandidates(mapData, stores, origin, destination, isOpen, exclude) : []),
    [mapData, stores, origin, destination, isOpen, exclude],
  )
  const [found, setFound] = useState<{ from: readonly OnTheWay[]; pick?: OnTheWay }>()
  useEffect(() => {
    if (!accessible || !origin || !destination || candidates.length === 0) return
    let stale = false
    const leg = async (a: Door | Space, b: Door | Space) => !!(await mapData.getDirections(a, b, { accessible: true }))
    firstWithPath(candidates, async (c) => (await leg(origin, c.store.space)) && (await leg(c.store.space, destination.space)))
      .then((pick) => {
        if (!stale) setFound({ from: candidates, pick })
      })
      // A failed directions lookup means no step-free suggestion, never an unhandled rejection.
      .catch(() => {
        if (!stale) setFound({ from: candidates, pick: undefined })
      })
    return () => {
      stale = true
    }
  }, [accessible, candidates, mapData, origin, destination])
  if (!accessible) return candidates[0]
  return found?.from === candidates ? found.pick : undefined
}
