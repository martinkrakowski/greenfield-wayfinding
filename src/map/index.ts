import type { VenueRuntime } from './types'

let loading: Promise<VenueRuntime> | undefined

/** Only the runtime the build asks for is imported, so one SDK ships per build. */
async function createRuntime(): Promise<VenueRuntime> {
  if (import.meta.env.VITE_VENUE === 'commons') return (await import('./wayfind')).createWayfindRuntime()
  return (await import('./legacy')).createLegacyRuntime()
}

/**
 * The venue runtime the app runs on: its data source and the canvas that draws it. Loaded once.
 * `VITE_VENUE=commons` builds on Greenfield Commons; anything else is the legacy adapter.
 */
export function loadRuntime(): Promise<VenueRuntime> {
  loading ??= createRuntime()
  loading.catch(() => {
    loading = undefined
  })
  return loading
}
