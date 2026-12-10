/**
 * Foot-traffic tier per tenant: the customer's real problem is that visits pile up at the anchors
 * while smaller tenants churn, so the app needs to know which stores are quiet before it can send
 * people to them.
 *
 * Invented for the demo. In production this comes from the mall's door counters, Wi-Fi analytics or
 * leasing data, refreshed weekly, so a store that recovers stops being boosted.
 */
export type TrafficTier = 'high' | 'medium' | 'low'

const TIERS: Readonly<Record<string, TrafficTier>> = {
  // Anchors and destination stores: busy without help.
  'Grocery Store': 'high',
  'Drug Store': 'high',
  Gamespot: 'high',
  'Electronics Lab': 'high',
  "Bob's Burger Club": 'high',
  'Fill Your Closets': 'high',
  // Steady.
  'Discount Shop': 'medium',
  'Pancake Stack': 'medium',
  'Taco Tuesday': 'medium',
  'The Calzone Zone': 'medium',
  'Sun Restaurant': 'medium',
  "Ron's Construction Depot": 'medium',
  'Mediterranean Tonite': 'medium',
  // Quiet: the tenants at risk of leaving, and the ones the app should send people to.
  'Bead Boutique': 'low',
  'Soap Stop': 'low',
  'Paper and Stationary': 'low',
  "Vanessa's Craft Store": 'low',
  'Confectionary Goods': 'low',
  "Dan's Thrift Shop": 'low',
  "Lyn's Bakery": 'low',
  'The Korean BBQ Corner': 'low',
}

/** Unknown stores count as medium: never boosted, never buried. */
export function trafficTier(displayName: string): TrafficTier {
  return TIERS[displayName] ?? 'medium'
}

const RANK: Readonly<Record<TrafficTier, number>> = { low: 0, medium: 1, high: 2 }

/** For sorting: quieter stores first. */
export function trafficRank(displayName: string): number {
  return RANK[trafficTier(displayName)]
}

/**
 * How many metres of extra walk a busier store "costs" when ranking what's nearby: the ranking
 * sorts by walking distance plus this penalty. So a quiet (low) store up to 40 m further than a busy
 * (high) one next door still outranks it, a steady (medium) one up to 15 m further outranks a
 * high, and a quiet store across the mall never does. Pinned by `src/lib/here.test.ts`.
 */
export const TIER_PENALTY_M: Readonly<Record<TrafficTier, number>> = { low: 0, medium: 15, high: 40 }
