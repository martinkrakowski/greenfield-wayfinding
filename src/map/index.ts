import type { VenueRuntime } from './types'

let loading: Promise<VenueRuntime> | undefined

/**
 * The venue runtime the app runs on: its data source and the canvas that draws it. Loaded once.
 * Until the new SDK is wired (M3), the only runtime is the legacy adapter.
 */
export function loadRuntime(): Promise<VenueRuntime> {
  loading ??= import('./legacy').then((m) => m.createLegacyRuntime())
  loading.catch(() => {
    loading = undefined
  })
  return loading
}
