import type { VenueRuntime } from './types'

let loading: Promise<VenueRuntime> | undefined

/** Imported on demand, so the map library ships as its own chunk. */
async function createRuntime(): Promise<VenueRuntime> {
  return (await import('./wayfind')).createWayfindRuntime()
}

/** The venue runtime the app runs on: its data source and the canvas that draws it. Loaded once. */
export function loadRuntime(): Promise<VenueRuntime> {
  loading ??= createRuntime()
  loading.catch(() => {
    loading = undefined
  })
  return loading
}
