import type { Store } from './stores'

/**
 * How often the browsing loop recently showed each store on this device, so the next loop rotates
 * to stores it has shown less. Only started loops count. Entries older than WINDOW_MS are dropped.
 */
const KEY = 'greenfield.loopExposure'
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000

type Log = Record<string, number[]>
type Backing = Pick<Storage, 'getItem' | 'setItem'>

const backing = (): Backing | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

const read = (store: Backing | undefined, now: number): Log => {
  try {
    const raw: unknown = JSON.parse(store?.getItem(KEY) ?? 'null')
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
    const out: Log = {}
    for (const [id, times] of Object.entries(raw)) {
      const recent = Array.isArray(times) ? times.filter((t): t is number => typeof t === 'number' && now - t < WINDOW_MS) : []
      if (recent.length > 0) out[id] = recent
    }
    return out
  } catch {
    return {}
  }
}

/** Impressions in the last week by store id. */
export function recentExposure(now: number = Date.now(), store: Backing | undefined = backing()): Record<string, number> {
  return Object.fromEntries(Object.entries(read(store, now)).map(([id, times]) => [id, times.length]))
}

/** Count one impression for each store of a loop that was just started. */
export function recordExposure(stops: readonly Pick<Store, 'id'>[], now: number = Date.now(), store: Backing | undefined = backing()): void {
  try {
    const log = read(store, now)
    for (const s of stops) log[s.id] = [...(log[s.id] ?? []), now]
    store?.setItem(KEY, JSON.stringify(log))
  } catch {
    // Storage blocked: rotation then relies on need alone.
  }
}
