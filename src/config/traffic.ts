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

/** How much a store needs visits, 0 (busy without help) to 1 (needs them most): quiet tiers score high. */
export function needScore(store: StoreRef): number {
  return recordFor(store)?.record.need.score ?? TIER_SCORE[trafficTier(store)]
}

/**
 * How many metres of extra walk a busier store "costs" when ranking what's nearby: the ranking
 * sorts by walking distance plus this penalty. So a quiet (low) store up to 40 m further than a busy
 * (high) one next door still outranks it, a steady (medium) one up to 15 m further outranks a
 * high, and a quiet store across the mall never does. Pinned by `src/lib/here.test.ts`.
 */
export const TIER_PENALTY_M: Readonly<Record<TrafficTier, number>> = { low: 0, medium: 15, high: 40 }
