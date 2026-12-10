import type { Listing, TenantPromo, TenantRecord } from '../venues/types'
import type { TrafficTier, WeekHours } from '../map/types'
import { MALL_HOURS } from '../config/tenants'

/** Venue-neutral tenants for tests: names say nothing about any real venue. Ids equal names. */
type TestTenant = { name: string; tier: TrafficTier; hours?: WeekHours | null; sells?: string[] }

const SCORE: Readonly<Record<TrafficTier, number>> = { low: 0.9, medium: 0.5, high: 0.1 }
const FULL_WEEK: WeekHours = [...MALL_HOURS]
/** Closed on Mondays. */
const NO_MONDAY: WeekHours = [{ open: '11:00', close: '17:00' }, null, ...FULL_WEEK.slice(2)] as WeekHours

const TENANTS: readonly TestTenant[] = [
  { name: 'Alder Beads', tier: 'low', sells: ['jewelry', 'beads', 'gifts'] },
  { name: 'Birch Soap', tier: 'low', sells: ['soap', 'bath bombs'] },
  { name: 'Cedar Paper', tier: 'low', sells: ['notebooks', 'pens'] },
  { name: 'Dune Crafts', tier: 'low', hours: NO_MONDAY, sells: ['yarn', 'craft supplies'] },
  { name: 'Elm Sweets', tier: 'low', sells: ['candy', 'sweets'] },
  { name: 'Fir Thrift', tier: 'low', sells: ['clothing', 'second hand'] },
  { name: 'Gum Bakery', tier: 'low', sells: ['bread', 'pastries'] },
  { name: 'Hazel Grill', tier: 'low', sells: ['lunch', 'dinner'] },
  { name: 'Iron Grocery', tier: 'high', sells: ['groceries'] },
  { name: 'Jade Games', tier: 'high', sells: ['video games'] },
  { name: 'Kite Tacos', tier: 'medium', sells: ['tacos', 'lunch'] },
]

/** The tenants as venue-pack records, each with an explicit tier. */
export const TEST_RECORDS: readonly TenantRecord[] = TENANTS.map((t) => ({
  id: t.name,
  name: t.name,
  sells: t.sells ?? [],
  hours: t.hours ?? null,
  need: { tier: t.tier, score: SCORE[t.tier], asOf: '2026-01-01', source: 'test' },
}))

/** Sponsored tenants (all quiet) and offers, keyed by store id. */
export const TEST_PROMOTIONS: Readonly<Record<string, TenantPromo>> = {
  'Alder Beads': { sponsored: true, promo: { kind: 'event', text: 'Bracelet workshop, Sat 1 pm', days: [6] } },
  'Birch Soap': { sponsored: true, promo: { kind: 'offer', text: '2 for 1 on bath bombs', days: [1, 6] } },
  'Dune Crafts': { promo: { kind: 'event', text: 'Craft hour, Sun 11 am', days: [0] } },
  'Gum Bakery': { sponsored: true, promo: { kind: 'offer', text: 'Free cookie with any coffee', until: '11:00' } },
  'Cedar Paper': { promo: { kind: 'offer', text: '20% off notebooks', ends: '2027-06-30' } },
}

export const TEST_LISTINGS: readonly Listing[] = [
  { id: 'ev-beads', store: 'Alder Beads', kind: 'event', title: 'Bracelet workshop', day: 6, time: '13:00' },
  { id: 'of-soap', store: 'Birch Soap', kind: 'offer', title: '2 for 1 on bath bombs', days: [1, 6] },
  { id: 'cp-thrift', store: 'Fir Thrift', kind: 'coupon', title: '$5 off', code: 'TEST5', ends: '2027-06-30' },
]
