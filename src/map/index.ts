import type { VenueRuntime } from './types'

let loading: Promise<VenueRuntime> | undefined

/** Only the runtime the build asks for is imported, so one SDK ships per build. */
async function createRuntime(): Promise<VenueRuntime> {
  if (import.meta.env.VITE_VENUE === 'legacy') return (await import('./legacy')).createLegacyRuntime()
  return (await import('./wayfind')).createWayfindRuntime()
}

/**
 * The venue runtime the app runs on: its data source and the canvas that draws it. Loaded once.
 * Greenfield Commons by default; `VITE_VENUE=legacy` builds the old adapter until it is removed.
 */
export function loadRuntime(): Promise<VenueRuntime> {
  loading ??= createRuntime()
  loading.catch(() => {
    loading = undefined
  })
  return loading
}
