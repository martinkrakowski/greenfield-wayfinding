import { useEffect, useState } from 'react'
import type { Directions, Door, MapData, Space } from '@mappedin/mappedin-js'
import type { Store } from './stores'

/**
 * `legs` is one Directions for a direct route, two for a scenic one (origin to the corridor
 * waypoint, waypoint to the destination). `scenicFailed` is set when a scenic route was asked for
 * but a leg had no path, so the direct route is shown instead.
 */
export type RouteState = { legs?: Directions[]; distance: number; scenicVia?: Store; scenicFailed?: boolean; error?: string }

const EMPTY: RouteState = { distance: 0 }

const MESSAGES = {
  noOrigin: 'This parking entrance is not on the map. Please choose another entrance.',
  noStepFree: 'No step-free route found from here. Try turning off step-free.',
  noRoute: 'We could not find a route there. Please ask at Guest Services.',
  failed: 'Something went wrong finding a route. Please try again.',
}

/**
 * Spike (SDK 6.33): getDirections takes `zones` (cost polygons) but no waypoints, and an array of
 * targets means alternatives, not a sequence. Zones need corridor polygons, which we have no data
 * for, so a scenic route is two legs chained through a corridor waypoint.
 */
async function findRoute(mapData: MapData, origin: Door | Space, destination: Store, accessible: boolean, via?: Store): Promise<RouteState | undefined> {
  const opts = { accessible }
  if (via) {
    const [first, second] = await Promise.all([mapData.getDirections(origin, via.space, opts), mapData.getDirections(via.space, destination.space, opts)])
    if (first && second) return { legs: [first, second], distance: first.distance + second.distance, scenicVia: via }
  }
  const direct = await mapData.getDirections(origin, destination.space, opts)
  return direct ? { legs: [direct], distance: direct.distance, scenicFailed: !!via } : undefined
}

/** Directions from where the visitor is to the selected place; re-routes when any input changes. */
export function useRoute(mapData: MapData, origin: Door | Space | undefined, destination: Store | undefined, accessible: boolean, via?: Store): RouteState {
  const [state, setState] = useState<RouteState>(EMPTY)

  useEffect(() => {
    if (!destination) {
      setState(EMPTY)
      return
    }
    if (!origin) {
      setState({ ...EMPTY, error: MESSAGES.noOrigin })
      return
    }
    let stale = false
    setState(EMPTY)
    findRoute(mapData, origin, destination, accessible, via)
      .then((r) => {
        if (stale) return
        setState(r ?? { ...EMPTY, error: accessible ? MESSAGES.noStepFree : MESSAGES.noRoute })
      })
      .catch(() => {
        if (!stale) setState({ ...EMPTY, error: MESSAGES.failed })
      })
    return () => {
      stale = true
    }
  }, [mapData, origin, destination, accessible, via])

  return state
}
