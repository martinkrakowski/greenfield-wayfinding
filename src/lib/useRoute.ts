import { useEffect, useState } from 'react'
import type { Directions, Door, MapData, Space } from '@mappedin/mappedin-js'
import type { Store } from './stores'

export type RouteState = { directions?: Directions; error?: string }

const MESSAGES = {
  noOrigin: 'This parking entrance is not on the map. Please choose another entrance.',
  noStepFree: 'No step-free route found from here. Try turning off step-free.',
  noRoute: 'We could not find a route there. Please ask at Guest Services.',
  failed: 'Something went wrong finding a route. Please try again.',
}

/** Directions from where the visitor is to the selected place; re-routes when any input changes. */
export function useRoute(mapData: MapData, origin: Door | Space | undefined, destination: Store | undefined, accessible: boolean): RouteState {
  const [state, setState] = useState<RouteState>({})

  useEffect(() => {
    if (!destination) {
      setState({})
      return
    }
    if (!origin) {
      setState({ error: MESSAGES.noOrigin })
      return
    }
    let stale = false
    setState({})
    Promise.resolve(mapData.getDirections(origin, destination.space, { accessible }))
      .then((d) => {
        if (stale) return
        if (d) setState({ directions: d })
        else setState({ error: accessible ? MESSAGES.noStepFree : MESSAGES.noRoute })
      })
      .catch(() => {
        if (!stale) setState({ error: MESSAGES.failed })
      })
    return () => {
      stale = true
    }
  }, [mapData, origin, destination, accessible])

  return state
}
