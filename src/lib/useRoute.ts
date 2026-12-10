import { useEffect, useState } from 'react'
import type { RouteFailure, VenueSource, WalkRoute } from '../map/types'
import type { Store } from './stores'

/**
 * `walk` is the route on screen. `scenicVia` is set when it passes through a corridor waypoint,
 * and `scenicFailed` when a scenic route was asked for but had no path, so the direct route is shown.
 */
export type RouteState = { walk?: WalkRoute; distance: number; transferS: number; scenicVia?: Store; scenicFailed?: boolean; error?: string }

const EMPTY: RouteState = { distance: 0, transferS: 0 }

const MESSAGES: Readonly<Record<RouteFailure, string>> = {
  'no-origin': 'This parking entrance is not on the map. Please choose another entrance.',
  'no-step-free': 'No step-free route found from here. Try turning off step-free.',
  'no-route': 'We could not find a route there. Please ask at Guest Services.',
  failed: 'Something went wrong finding a route. Please try again.',
}

type Request = { origin: string; destination: Store; accessible: boolean; via?: Store }

async function findRoute(source: VenueSource, { origin, destination, accessible, via }: Request): Promise<RouteState> {
  if (via) {
    const scenic = await source.route({ origin, destination: destination.target, via: via.target, stepFree: accessible })
    if (scenic.ok) return { walk: scenic.route, distance: scenic.route.distanceM, transferS: scenic.route.transferS, scenicVia: via }
    if (scenic.reason === 'failed') return { ...EMPTY, error: MESSAGES.failed }
  }
  const direct = await source.route({ origin, destination: destination.target, stepFree: accessible })
  if (direct.ok) return { walk: direct.route, distance: direct.route.distanceM, transferS: direct.route.transferS, scenicFailed: !!via }
  return { ...EMPTY, error: MESSAGES[direct.reason] }
}

/** The route from where the visitor is to the selected place; re-routes when any input changes. */
export function useRoute(source: VenueSource, origin: string | undefined, destination: Store | undefined, accessible: boolean, via?: Store): RouteState {
  const [state, setState] = useState<RouteState>(EMPTY)

  useEffect(() => {
    if (!destination) {
      setState(EMPTY)
      return
    }
    if (!origin) {
      setState({ ...EMPTY, error: MESSAGES['no-origin'] })
      return
    }
    let stale = false
    setState(EMPTY)
    findRoute(source, { origin, destination, accessible, via })
      .then((r) => {
        if (!stale) setState(r)
      })
      .catch(() => {
        if (!stale) setState({ ...EMPTY, error: MESSAGES.failed })
      })
    return () => {
      stale = true
    }
  }, [source, origin, destination, accessible, via])

  return state
}
