import { describe, expect, it } from 'vitest'
import { HOLDOUT_SHARE, applyEvent, deviceVariant, effectiveVariant, liftOf, noteSource, readMetrics, resolveSource, sessionId, summaryFromMetrics, takeSource, type Metrics, type Summary } from './metrics'

/** A Storage stand-in, so the tests need no browser. */
const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), raw: m }
}
const fresh = (): Metrics => readMetrics(memory())

describe('variant', () => {
  it('variant is stable per device', () => {
    const store = memory()
    const first = deviceVariant(store, () => 0.01)
    expect(first).toBe('holdout')
    // A later draw would give the other variant, but the device keeps its own.
    expect(deviceVariant(store, () => 0.99)).toBe('holdout')
    const other = memory()
    expect(deviceVariant(other, () => 0.99)).toBe('nudged')
    expect(deviceVariant(other, () => 0.01)).toBe('nudged')
  })

  it('holds out 10% of draws', () => {
    expect(HOLDOUT_SHARE).toBe(0.1)
    expect(deviceVariant(memory(), () => 0.099)).toBe('holdout')
    expect(deviceVariant(memory(), () => 0.1)).toBe('nudged')
  })

  it('ignores a corrupted saved variant and draws again', () => {
    const store = memory()
    store.setItem('greenfield.variant', 'both')
    expect(deviceVariant(store, () => 0.5)).toBe('nudged')
    expect(store.getItem('greenfield.variant')).toBe('nudged')
  })

  it('the session id is random, kept on the device, and only a well-formed saved one is reused', () => {
    const store = memory()
    const id = sessionId(store)
    expect(id).toMatch(/^[A-Za-z0-9-]{16,40}$/)
    expect(sessionId(store)).toBe(id)
    store.setItem('greenfield.sid', 'free text with spaces')
    expect(sessionId(store)).not.toBe('free text with spaces')
    expect(sessionId(memory())).not.toBe(id)
  })

  it('the demo override wins, and is marked forced', () => {
    expect(effectiveVariant('holdout')).toEqual({ variant: 'holdout', forced: true })
    expect(effectiveVariant('nudged')).toEqual({ variant: 'nudged', forced: true })
    expect(effectiveVariant('auto').forced).toBe(false)
  })
})

describe('source', () => {
  it('arrival carries the selecting surface', () => {
    // Discover notes itself, the selection takes it, and the arrival reports it.
    noteSource('discover')
    const source = resolveSource(takeSource(), undefined)
    expect(source).toBe('discover')
    let m = applyEvent(fresh(), { type: 'selection', source }, 'nudged')
    m = applyEvent(m, { type: 'arrival', source, quiet: true }, 'nudged')
    expect(m.selections.discover).toBe(1)
    expect(m.bySource.discover).toEqual({ arrivals: 1, quietArrivals: 1 })
    expect(m.bySource.loop).toBeUndefined()
    expect(m.byVariant.nudged).toEqual({ arrivals: 1, quietArrivals: 1 })
    expect(m.byVariant.holdout).toEqual({ arrivals: 0, quietArrivals: 0 })
  })

  it('a note is used once; a later selection on a trip keeps the trip surface, else falls back to search', () => {
    noteSource('map')
    expect(takeSource()).toBe('map')
    expect(takeSource()).toBeUndefined()
    expect(resolveSource(undefined, 'loop')).toBe('loop')
    expect(resolveSource(undefined, undefined)).toBe('search')
    expect(resolveSource('nearby', 'loop')).toBe('nearby')
  })

  it('loop arrivals are counted apart from the others', () => {
    let m = applyEvent(fresh(), { type: 'arrival', source: 'loop', quiet: true }, 'nudged')
    m = applyEvent(m, { type: 'arrival', source: 'search', quiet: false }, 'nudged')
    expect(m.bySource.loop?.arrivals).toBe(1)
    expect(m.bySource.search?.arrivals).toBe(1)
  })

  it('does not change the counts it was given', () => {
    const before = fresh()
    applyEvent(before, { type: 'arrival', source: 'deals', quiet: true }, 'holdout')
    expect(before).toEqual(fresh())
  })
})

describe('local counts', () => {
  it('round-trips through the summary shape, with only this device in its own variant', () => {
    let m = applyEvent(fresh(), { type: 'arrival', source: 'discover', quiet: true }, 'holdout')
    m = applyEvent(m, { type: 'loop_started' }, 'holdout')
    m = applyEvent(m, { type: 'loop_completed' }, 'holdout')
    m = applyEvent(m, { type: 'trip_abandoned' }, 'holdout')
    m = applyEvent(m, { type: 'discover_tap' }, 'holdout')
    const s = summaryFromMetrics(m, 'holdout')
    expect(s.variants.holdout).toEqual({ sessions: 1, arrivals: 1, quietArrivals: 1 })
    expect(s.variants.nudged).toEqual({ sessions: 0, arrivals: 0, quietArrivals: 0 })
    expect(s.sources.discover.arrivals).toBe(1)
    expect(s.loop).toEqual({ started: 1, completed: 1 })
    expect(s.tripsAbandoned).toBe(1)
    expect(s.discoverTaps).toBe(1)
  })

  it('readMetrics survives garbage in storage', () => {
    const store = memory()
    store.setItem('greenfield.metrics', JSON.stringify({ intents: 5, selections: 'x', byVariant: [], discoverTaps: -3, bySource: { map: 7 } }))
    expect(readMetrics(store)).toEqual(fresh())
    store.setItem('greenfield.metrics', '{nope')
    expect(readMetrics(store)).toEqual(fresh())
  })
})

describe('liftOf', () => {
  const summary = (nudged: [number, number], holdout: [number, number]): Summary => ({
    variants: { nudged: { sessions: 1, arrivals: nudged[0], quietArrivals: nudged[1] }, holdout: { sessions: 1, arrivals: holdout[0], quietArrivals: holdout[1] } },
    sources: {} as Summary['sources'],
    loop: { started: 0, completed: 0 },
    tripsAbandoned: 0,
    discoverTaps: 0,
  })

  it('lift is nudged share minus holdout share', () => {
    const l = liftOf(summary([100, 60], [50, 20]))
    expect(l?.nudgedShare).toBeCloseTo(0.6)
    expect(l?.holdoutShare).toBeCloseTo(0.4)
    expect(l?.lift).toBeCloseTo(0.2)
  })

  it('is negative when the nudged group does worse', () => {
    expect(liftOf(summary([100, 30], [100, 50]))?.lift).toBeCloseTo(-0.2)
  })

  it('the interval is centred on the lift and narrows with more arrivals', () => {
    const small = liftOf(summary([20, 12], [10, 4]))
    const large = liftOf(summary([2000, 1200], [1000, 400]))
    expect(small && large).toBeTruthy()
    for (const l of [small, large]) {
      expect(l!.low).toBeLessThan(l!.lift)
      expect(l!.high).toBeGreaterThan(l!.lift)
      expect((l!.low + l!.high) / 2).toBeCloseTo(l!.lift)
    }
    expect(large!.high - large!.low).toBeLessThan(small!.high - small!.low)
  })

  it('is undefined until both groups have an arrival', () => {
    expect(liftOf(summary([10, 5], [0, 0]))).toBeUndefined()
    expect(liftOf(summary([0, 0], [10, 5]))).toBeUndefined()
  })
})

describe('route variants', () => {
  it('counts the route walked and reads it back', () => {
    const store = memory()
    let m = applyEvent(fresh(), { type: 'route_variant', route: 'scenic' }, 'nudged')
    m = applyEvent(m, { type: 'route_variant', route: 'direct' }, 'nudged')
    m = applyEvent(m, { type: 'route_variant', route: 'direct' }, 'nudged')
    expect(m.routes).toEqual({ direct: 2, scenic: 1 })
    store.setItem('greenfield.metrics', JSON.stringify(m))
    expect(readMetrics(store).routes).toEqual({ direct: 2, scenic: 1 })
    expect(fresh().routes).toEqual({ direct: 0, scenic: 0 })
  })
})
