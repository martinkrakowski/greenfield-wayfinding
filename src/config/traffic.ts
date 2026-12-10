/**
 * Foot-traffic tier per tenant: the customer's real problem is that visits pile up at the anchors
 * while smaller tenants churn, so the app needs to know which stores are quiet before it can send
 * people to them.
 *
 * Invented for the demo. In production this comes from the mall's door counters, Wi-Fi analytics or
 * leasing data, refreshed weekly, so a store that recovers stops being boosted. The data lives in
 * src/data/tenants.json (keyed by Mappedin store id); this file is a thin reader.
 */
import type { Store } from '../lib/stores'
import { tenantRecord, type TrafficTier } from './tenants'

export type { TrafficTier }

const warned = new Set<string>()

/** Accepts a Store (looked up by id) or a bare display name (looked up by name, as before). */
type StoreRef = Pick<Store, 'id' | 'displayName'> | string

function recordFor(ref: StoreRef) {
  if (typeof ref === 'string') return tenantRecord('', ref)
  const hit = tenantRecord(ref.id, ref.displayName)
  if (hit?.viaName && import.meta.env.DEV && !warned.has(ref.displayName)) {
    warned.add(ref.displayName)
    console.warn(`traffic: no tenant record for store id "${ref.id}"; matched "${ref.displayName}" by name`)
  }
  return hit
}

/** Unknown stores count as medium: never boosted, never buried. */
export function trafficTier(store: StoreRef): TrafficTier {
  return recordFor(store)?.record.need.tier ?? 'medium'
}

const RANK: Readonly<Record<TrafficTier, number>> = { low: 0, medium: 1, high: 2 }

/** For sorting: quieter stores first. */
export function trafficRank(store: StoreRef): number {
  return RANK[trafficTier(store)]
}

const TIER_SCORE: Readonly<Record<TrafficTier, number>> = { low: 0.9, medium: 0.5, high: 0.1 }

/** Scores fetched from GET /api/needs, by store id. Empty until a fetch succeeds; the bundled file covers the gap. */
let live: Readonly<Record<string, number>> = {}

/** Replace the live scores (an empty object returns every store to its bundled score). */
export function setLiveNeeds(scores: Readonly<Record<string, number>>): void {
  live = scores
}

/**
 * How much a store needs visits, 0 (busy without help) to 1 (needs them most). The live score for
 * the store id wins; else the bundled record's score; else its tier's score (so a missing input
 * falls back to the bundled tier).
 */
export function needScore(store: StoreRef): number {
  if (typeof store !== 'string') {
    const fresh = live[store.id]
    if (typeof fresh === 'number' && Number.isFinite(fresh)) return fresh
  }
  return recordFor(store)?.record.need.score ?? TIER_SCORE[trafficTier(store)]
}

/** Discover and the loop send people only to stores scoring at least this. */
export const NEED_THRESHOLD = 0.7
/** An intent's Discover ("fits my visit") also takes steadier stores, but never the anchors: at least this. */
export const NEED_FLOOR = 0.3

/** Does the store need visits enough for Discover, the loop and "on your way"? */
export const isHighNeed = (store: StoreRef): boolean => needScore(store) >= NEED_THRESHOLD

/**
 * Metres of extra walk that a store's lack of need "costs" when ranking what's nearby: the ranking
 * sorts by `distance + (1 - score) * NEED_PENALTY_K`. With the bundled scores (0.9, 0.5, 0.1) a quiet
 * store up to 40 m further than a busy one next door still outranks it, and a quiet store across
 * the mall never does. Pinned by `src/lib/here.test.ts`.
 */
export const NEED_PENALTY_K = 50
