import { useEffect, useState } from 'react'
import { loadRuntime } from '.'
import type { VenueRuntime } from './types'

export type RuntimeState = { runtime?: VenueRuntime; error?: Error }

/** Loads the venue runtime once and reports it, or why it could not be loaded. */
export function useRuntime(): RuntimeState {
  const [state, setState] = useState<RuntimeState>({})
  useEffect(() => {
    let stale = false
    loadRuntime().then(
      (runtime) => {
        if (!stale) setState({ runtime })
      },
      (e: unknown) => {
        if (!stale) setState({ error: e instanceof Error ? e : new Error(String(e)) })
      },
    )
    return () => {
      stale = true
    }
  }, [])
  return state
}
