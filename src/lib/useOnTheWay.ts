import { useMemo } from 'react'
import type { VenueSource } from '../map/types'
import { onTheWayCandidates, type OnTheWay } from './onTheWay'
import type { Store } from './stores'

/**
 * The one "On your way" suggestion for the current route, or undefined. On a step-free route the
 * candidates are measured on step-free walks, so one with no step-free walk on either leg never appears.
 */
export function useOnTheWay(
  source: VenueSource,
  stores: readonly Store[],
  origin: string | undefined,
  destination: Store | undefined,
  isOpen: (s: Store) => boolean,
  accessible: boolean,
  exclude: ReadonlySet<string>,
): OnTheWay | undefined {
  return useMemo(
    () => (origin && destination ? onTheWayCandidates(source, stores, origin, destination, isOpen, exclude, undefined, accessible)[0] : undefined),
    [source, stores, origin, destination, isOpen, exclude, accessible],
  )
}
