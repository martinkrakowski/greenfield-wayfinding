import { useCallback, useMemo, useState } from 'react'
import type { VenueSource } from '../map/types'
import type { TrackedEvent } from './metrics'
import { pickScenic, type ScenicChoice } from './scenic'
import { useWalkSpeed } from './settings'
import type { Store } from './stores'

export type ScenicState = {
  /** The offer, only for a nudged device; the holdout never sees one. */
  offer?: ScenicChoice
  /** True when the visitor asked for the scenic route for the current destination. */
  on: boolean
  setOn: (v: boolean) => void
  /** The waypoint to route through, when asked for. */
  via?: Store
  /** Call when directions start: records which variant the visitor walks. */
  noteStart: (scenicApplied: boolean) => void
}

/**
 * The scenic-route toggle for the current destination. It is off by default and resets when the
 * destination changes. In the holdout there is no offer, so the route is always the direct one.
 */
export function useScenic(
  source: VenueSource,
  stores: readonly Store[],
  origin: string | undefined,
  destination: Store | undefined,
  nudged: boolean,
  track: (e: TrackedEvent) => void,
  stepFree = false,
): ScenicState {
  const speed = useWalkSpeed()
  const [askedFor, setAskedFor] = useState<string>()
  const offer = useMemo(
    () => (nudged && origin && destination && destination.kind !== 'parking' ? pickScenic(source, stores, origin, destination, speed, undefined, undefined, stepFree) : undefined),
    [nudged, source, stores, origin, destination, speed, stepFree],
  )
  const on = !!offer && !!destination && askedFor === destination.id
  const setOn = useCallback((v: boolean) => setAskedFor(v ? destination?.id : undefined), [destination])
  const noteStart = useCallback((applied: boolean) => track({ type: 'route_variant', route: applied ? 'scenic' : 'direct' }), [track])
  return { offer, on, setOn, via: offer && on ? offer.via : undefined, noteStart }
}
