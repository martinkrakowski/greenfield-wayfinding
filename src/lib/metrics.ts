import type { IntentId } from '../config/intents'

/**
 * Visit counts kept on this phone only, so the demo can show what the mall would measure. In
 * production the same events go to the mall's analytics; the number to watch is the share of
 * arrivals that are at a quiet store, compared with a version without intent chips.
 */
export type Metrics = {
  intents: Partial<Record<IntentId, number>>
  discoverTaps: number
  loopsStarted: number
  arrivals: number
  quietArrivals: number
}

const KEY = 'greenfield.metrics'
const EMPTY: Metrics = { intents: {}, discoverTaps: 0, loopsStarted: 0, arrivals: 0, quietArrivals: 0 }
const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)

export function readMetrics(): Metrics {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Record<string, unknown> | null
    if (!raw || typeof raw !== 'object') return EMPTY
    const intents: Metrics['intents'] = {}
    if (raw.intents && typeof raw.intents === 'object') {
      for (const id of ['browse', 'bite', 'gift', 'kids', 'errand'] as const) {
        const v = n((raw.intents as Record<string, unknown>)[id])
        if (v) intents[id] = v
      }
    }
    return { intents, discoverTaps: n(raw.discoverTaps), loopsStarted: n(raw.loopsStarted), arrivals: n(raw.arrivals), quietArrivals: n(raw.quietArrivals) }
  } catch {
    return EMPTY
  }
}

function update(change: (m: Metrics) => Metrics): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(change(readMetrics())))
  } catch {
    // Storage blocked: counts are a demo aid, never required.
  }
}

export const countIntent = (id: IntentId) => update((m) => ({ ...m, intents: { ...m.intents, [id]: (m.intents[id] ?? 0) + 1 } }))
export const countDiscoverTap = () => update((m) => ({ ...m, discoverTaps: m.discoverTaps + 1 }))
export const countLoopStart = () => update((m) => ({ ...m, loopsStarted: m.loopsStarted + 1 }))
export const countArrival = (quiet: boolean) => update((m) => ({ ...m, arrivals: m.arrivals + 1, quietArrivals: m.quietArrivals + (quiet ? 1 : 0) }))
export function clearMetrics(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
