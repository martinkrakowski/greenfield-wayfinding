import type { IntentId } from '../config/intents'

/**
 * Measurement for the nudges (Discover, the browsing loop, nearby tier weighting, the planner's
 * quiet bias). Each device gets a random session id and a variant, `holdout` (10%: no nudges) or
 * `nudged`, both kept on the device. Selections, arrivals and a few counts go to POST /api/events
 * as an enum-only batch, with no free text, no name and no location. The same events are counted
 * on this device, which is what Insights shows when the API is unavailable.
 *
 * The number to read is the lift: the quiet-arrival share of `nudged` minus that of `holdout`.
 */

export type Variant = 'nudged' | 'holdout'
/** The surface a store was chosen from. Must match SOURCES in server/routes/events.js. */
export type Source = 'discover' | 'loop' | 'nearby' | 'sponsored' | 'deals' | 'planner' | 'search' | 'map'
export const SOURCES: readonly Source[] = ['discover', 'loop', 'nearby', 'sponsored', 'deals', 'planner', 'search', 'map']
export const SOURCE_LABEL: Record<Source, string> = {
  discover: 'Discover',
  loop: 'Browsing loop',
  nearby: 'Nearby',
  sponsored: 'Sponsored',
  deals: 'Deals',
  planner: 'Trip planner',
  search: 'Search and list',
  map: 'Map',
}

/** Share of devices held out of every nudge. */
export const HOLDOUT_SHARE = 0.1
/** The trip text of a browsing loop, so finishing one counts as a completed loop. */
export const LOOP_TRIP_TEXT = 'Browsing loop'

/** Which route a visitor walked: the direct default, or the scenic one they switched on. */
export type RouteKind = 'direct' | 'scenic'

export type Counts = { arrivals: number; quietArrivals: number }
export type Metrics = {
  intents: Partial<Record<IntentId, number>>
  discoverTaps: number
  loopsStarted: number
  loopsCompleted: number
  tripsAbandoned: number
  /** Routes started, by kind (F4). */
  routes: Record<RouteKind, number>
  selections: Partial<Record<Source, number>>
  /** Arrivals by source, for the variant this device was in when it arrived. */
  bySource: Partial<Record<Source, Counts>>
  byVariant: Record<Variant, Counts>
}

/** What `GET /api/events/summary` returns, and the shape local counts are converted to. */
export type Summary = {
  variants: Record<Variant, { sessions: number; arrivals: number; quietArrivals: number }>
  sources: Record<Source, { selections: number; arrivals: number; quietArrivals: number }>
  loop: { started: number; completed: number }
  tripsAbandoned: number
  discoverTaps: number
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const deviceStorage = (): Store | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

const SID_KEY = 'greenfield.sid'
const VARIANT_KEY = 'greenfield.variant'
const KEY = 'greenfield.metrics'
const SID_RE = /^[A-Za-z0-9-]{16,40}$/

const randomId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
}

let memorySid: string | undefined
let memoryVariant: Variant | undefined

/** The random id of this device's session, made once and kept on the device. It identifies no one. */
export function sessionId(store: Store | undefined = deviceStorage()): string {
  try {
    const saved = store?.getItem(SID_KEY)
    if (saved && SID_RE.test(saved)) return saved
    const id = randomId()
    store?.setItem(SID_KEY, id)
    return id
  } catch {
    memorySid ??= randomId()
    return memorySid
  }
}

/**
 * This device's variant: drawn once (10% holdout) and kept, so the same device always gets the
 * same experience. When storage is blocked it lasts for the page's life.
 */
export function deviceVariant(store: Store | undefined = deviceStorage(), rng: () => number = Math.random): Variant {
  try {
    const saved = store?.getItem(VARIANT_KEY)
    if (saved === 'nudged' || saved === 'holdout') return saved
    const v: Variant = rng() < HOLDOUT_SHARE ? 'holdout' : 'nudged'
    store?.setItem(VARIANT_KEY, v)
    return v
  } catch {
    memoryVariant ??= rng() < HOLDOUT_SHARE ? 'holdout' : 'nudged'
    return memoryVariant
  }
}

/** The Demo setting's override, or the device's own variant. `forced` is true when overridden. */
export function effectiveVariant(override: 'auto' | Variant): { variant: Variant; forced: boolean } {
  if (override === 'nudged' || override === 'holdout') return { variant: override, forced: true }
  return { variant: deviceVariant(), forced: false }
}

// The surface of the next selection. A surface notes itself just before calling the selection
// callback, and `takeSource` (called once per selection) consumes it.
let pending: Source | undefined
export const noteSource = (s: Source): void => {
  pending = s
}
export const peekSource = (): Source | undefined => pending
export function takeSource(): Source | undefined {
  const s = pending
  pending = undefined
  return s
}

/** The source of a selection: the surface that noted itself, else the trip's source while on a trip, else the list. */
export const resolveSource = (noted: Source | undefined, tripSource: Source | undefined): Source => noted ?? tripSource ?? 'search'

const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
const emptyCounts = (): Counts => ({ arrivals: 0, quietArrivals: 0 })
const empty = (): Metrics => ({
  intents: {},
  discoverTaps: 0,
  loopsStarted: 0,
  loopsCompleted: 0,
  tripsAbandoned: 0,
  routes: { direct: 0, scenic: 0 },
  selections: {},
  bySource: {},
  byVariant: { nudged: emptyCounts(), holdout: emptyCounts() },
})
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

export function readMetrics(store: Store | undefined = deviceStorage()): Metrics {
  try {
    const raw: unknown = JSON.parse(store?.getItem(KEY) ?? 'null')
    if (!isObj(raw)) return empty()
    const m = empty()
    if (isObj(raw.intents)) {
      for (const id of ['browse', 'bite', 'gift', 'kids', 'errand'] as const) {
        const v = n(raw.intents[id])
        if (v) m.intents[id] = v
      }
    }
    for (const s of SOURCES) {
      const sel = isObj(raw.selections) ? n(raw.selections[s]) : 0
      if (sel) m.selections[s] = sel
      const c = isObj(raw.bySource) && isObj(raw.bySource[s]) ? (raw.bySource[s] as Record<string, unknown>) : undefined
      if (c && (n(c.arrivals) || n(c.quietArrivals))) m.bySource[s] = { arrivals: n(c.arrivals), quietArrivals: n(c.quietArrivals) }
    }
    for (const v of ['nudged', 'holdout'] as const) {
      const c = isObj(raw.byVariant) && isObj(raw.byVariant[v]) ? (raw.byVariant[v] as Record<string, unknown>) : {}
      m.byVariant[v] = { arrivals: n(c.arrivals), quietArrivals: n(c.quietArrivals) }
    }
    m.discoverTaps = n(raw.discoverTaps)
    m.loopsStarted = n(raw.loopsStarted)
    m.loopsCompleted = n(raw.loopsCompleted)
    m.tripsAbandoned = n(raw.tripsAbandoned)
    const r = isObj(raw.routes) ? raw.routes : {}
    m.routes = { direct: n(r.direct), scenic: n(r.scenic) }
    return m
  } catch {
    return empty()
  }
}

/** One event as the API takes it. No free text: every field is an enum or a flag. */
export type TrackedEvent =
  | { type: 'selection'; source: Source; store?: string }
  | { type: 'arrival'; source: Source; quiet: boolean; store?: string }
  | { type: 'impression'; store: string }
  | { type: 'discover_tap' | 'loop_started' | 'loop_completed' | 'trip_abandoned' }
  | { type: 'intent'; intent: IntentId }
  | { type: 'route_variant'; route: RouteKind }

/** Apply one event to the local counts. Pure, so it can be tested without storage. */
export function applyEvent(m: Metrics, e: TrackedEvent, variant: Variant): Metrics {
  const next: Metrics = { ...m, intents: { ...m.intents }, routes: { ...m.routes }, selections: { ...m.selections }, bySource: { ...m.bySource }, byVariant: { nudged: { ...m.byVariant.nudged }, holdout: { ...m.byVariant.holdout } } }
  switch (e.type) {
    case 'selection':
      next.selections[e.source] = (next.selections[e.source] ?? 0) + 1
      break
    case 'arrival': {
      const q = e.quiet ? 1 : 0
      next.byVariant[variant] = { arrivals: next.byVariant[variant].arrivals + 1, quietArrivals: next.byVariant[variant].quietArrivals + q }
      const c = next.bySource[e.source] ?? emptyCounts()
      next.bySource[e.source] = { arrivals: c.arrivals + 1, quietArrivals: c.quietArrivals + q }
      break
    }
    case 'discover_tap':
      next.discoverTaps += 1
      break
    case 'loop_started':
      next.loopsStarted += 1
      break
    case 'loop_completed':
      next.loopsCompleted += 1
      break
    case 'trip_abandoned':
      next.tripsAbandoned += 1
      break
    case 'intent':
      next.intents[e.intent] = (next.intents[e.intent] ?? 0) + 1
      break
    case 'route_variant':
      next.routes[e.route] += 1
      break
  }
  return next
}

// ---- Sending ----------------------------------------------------------------------------

const EVENTS_URL = '/api/events'
const FLUSH_MS = 2000
const MAX_BATCH = 20
const MAX_QUEUE = 100
let queue: { e: TrackedEvent; variant: Variant; forced: boolean }[] = []
let timer: ReturnType<typeof setTimeout> | undefined
let listening = false

/** Send what is queued, one batch per (variant, forced) pair. A failed send drops its batch: counts are a measurement aid, never required. */
export function flushEvents(): void {
  if (timer) clearTimeout(timer)
  timer = undefined
  const items = queue
  queue = []
  if (items.length === 0 || typeof fetch !== 'function') return
  const groups = new Map<string, typeof items>()
  for (const it of items) {
    const k = `${it.variant}|${it.forced}`
    groups.set(k, [...(groups.get(k) ?? []), it])
  }
  const sid = sessionId()
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i += MAX_BATCH) {
      const part = group.slice(i, i + MAX_BATCH)
      fetch(EVENTS_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sid, variant: part[0].variant, forced: part[0].forced, events: part.map((p) => p.e) }),
        keepalive: true,
      }).catch(() => undefined)
    }
  }
}

/** Count one event on this device and queue it for the API. */
export function track(e: TrackedEvent, v: { variant: Variant; forced: boolean }): void {
  try {
    deviceStorage()?.setItem(KEY, JSON.stringify(applyEvent(readMetrics(), e, v.variant)))
  } catch {
    // Storage blocked: counts are a demo aid, never required.
  }
  if (typeof window === 'undefined') return
  queue.push({ e, ...v })
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE)
  if (!listening) {
    listening = true
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushEvents())
  }
  if (queue.length >= MAX_BATCH) flushEvents()
  else timer ??= setTimeout(flushEvents, FLUSH_MS)
}

export function clearMetrics(store: Store | undefined = deviceStorage()): void {
  try {
    store?.removeItem(KEY)
  } catch {
    // ignore
  }
}

// ---- Reading ----------------------------------------------------------------------------

/** This device's counts in the API's summary shape, for when the API is unavailable. Only this device's own variant has data. */
export function summaryFromMetrics(m: Metrics, own: Variant): Summary {
  const sources = {} as Summary['sources']
  for (const s of SOURCES) sources[s] = { selections: m.selections[s] ?? 0, arrivals: m.bySource[s]?.arrivals ?? 0, quietArrivals: m.bySource[s]?.quietArrivals ?? 0 }
  const v = (k: Variant) => ({ sessions: k === own ? 1 : 0, ...m.byVariant[k] })
  return {
    variants: { nudged: v('nudged'), holdout: v('holdout') },
    sources,
    loop: { started: m.loopsStarted, completed: m.loopsCompleted },
    tripsAbandoned: m.tripsAbandoned,
    discoverTaps: m.discoverTaps,
  }
}

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0)

/** Read `GET /api/events/summary`; undefined when the API is unavailable or answers something else. */
export async function fetchSummary(signal?: AbortSignal): Promise<Summary | undefined> {
  try {
    const res = await fetch(`${EVENTS_URL}/summary`, { signal })
    if (!res.ok) return undefined
    const j: unknown = await res.json()
    if (!isObj(j) || j.ok !== true || !isObj(j.variants) || !isObj(j.sources) || !isObj(j.loop)) return undefined
    const variants = {} as Summary['variants']
    for (const k of ['nudged', 'holdout'] as const) {
      const c = isObj(j.variants[k]) ? (j.variants[k] as Record<string, unknown>) : {}
      variants[k] = { sessions: num(c.sessions), arrivals: num(c.arrivals), quietArrivals: num(c.quietArrivals) }
    }
    const sources = {} as Summary['sources']
    for (const s of SOURCES) {
      const c = isObj(j.sources[s]) ? (j.sources[s] as Record<string, unknown>) : {}
      sources[s] = { selections: num(c.selections), arrivals: num(c.arrivals), quietArrivals: num(c.quietArrivals) }
    }
    return { variants, sources, loop: { started: num(j.loop.started), completed: num(j.loop.completed) }, tripsAbandoned: num(j.tripsAbandoned), discoverTaps: num(j.discoverTaps) }
  } catch {
    return undefined
  }
}

export type Lift = {
  nudgedShare: number
  holdoutShare: number
  /** nudged share minus holdout share, in share points (0.05 = 5 points). */
  lift: number
  /** 95% interval for the lift (normal approximation). */
  low: number
  high: number
  nudgedArrivals: number
  holdoutArrivals: number
}

/** Lift = nudged quiet-arrival share minus holdout share; undefined until both groups have an arrival. */
export function liftOf(s: Summary): Lift | undefined {
  const a = s.variants.nudged
  const b = s.variants.holdout
  if (a.arrivals === 0 || b.arrivals === 0) return undefined
  const pa = a.quietArrivals / a.arrivals
  const pb = b.quietArrivals / b.arrivals
  const se = Math.sqrt((pa * (1 - pa)) / a.arrivals + (pb * (1 - pb)) / b.arrivals)
  const lift = pa - pb
  return { nudgedShare: pa, holdoutShare: pb, lift, low: lift - 1.96 * se, high: lift + 1.96 * se, nudgedArrivals: a.arrivals, holdoutArrivals: b.arrivals }
}
