/**
 * Demo merchandising data: which tenants pay to be featured near shoppers, and current offers or
 * events. Invented for the demo; in production this comes from the mall's leasing or marketing
 * system, so leasing can sell "featured nearby" placements and tenants can post their own promos.
 */
export type Promo = { kind: 'offer' | 'event'; text: string }
export type TenantPromo = { sponsored?: boolean; promo?: Promo }

export const promotions: Readonly<Record<string, TenantPromo>> = {
  'Bead Boutique': { sponsored: true, promo: { kind: 'event', text: 'Bracelet workshop, Sat 1 pm' } },
  'Soap Stop': { sponsored: true, promo: { kind: 'offer', text: '2 for 1 on bath bombs today' } },
  "Vanessa's Craft Store": { promo: { kind: 'event', text: 'Kids’ craft hour, Sun 11 am' } },
  "Lyn's Bakery": { sponsored: true, promo: { kind: 'offer', text: 'Free cookie with any coffee' } },
  'Paper and Stationary': { promo: { kind: 'offer', text: '20% off notebooks this week' } },
  'Confectionary Goods': { promo: { kind: 'offer', text: 'Free sample at the counter' } },
}

/** The directory's one sponsored slot, above the A–Z list (sold by leasing; one tenant at a time). */
export const DIRECTORY_SPONSOR = 'Soap Stop'

/** A sponsored tenant is featured only when it is genuinely close: placement can't override the walk. */
export const FEATURED_RADIUS_M = 60

export function promoFor(displayName: string): TenantPromo | undefined {
  return promotions[displayName]
}

/**
 * Everything in "Deals & events": one entry per event, offer or coupon. A store may have several.
 * Demo data; in production the mall's marketing team publishes these, each with a start and end.
 */
export type Listing = {
  id: string
  store: string
  kind: 'event' | 'offer' | 'coupon'
  title: string
  /** One line of detail or fine print. */
  detail?: string
  /** Events: day of week (0 = Sunday) and 24h start time, so they sort and show as a date block. */
  day?: number
  time?: string
  /** Coupons: the code shown at the till. */
  code?: string
  /** "Ends Sunday", "Today only". */
  ends?: string
}

export const listings: readonly Listing[] = [
  { id: 'ev-beads', store: 'Bead Boutique', kind: 'event', title: 'Bracelet-making workshop', detail: 'All materials included. Ages 8 and up.', day: 6, time: '13:00' },
  { id: 'ev-craft', store: "Vanessa's Craft Store", kind: 'event', title: 'Kids’ craft hour', detail: 'Drop in, free. A grown-up stays with under-6s.', day: 0, time: '11:00' },
  { id: 'ev-bbq', store: 'The Korean BBQ Corner', kind: 'event', title: 'Kimchi tasting', detail: 'Three house kimchis, free while they last.', day: 5, time: '17:00' },
  { id: 'of-soap', store: 'Soap Stop', kind: 'offer', title: '2 for 1 on bath bombs', ends: 'Today only' },
  { id: 'of-lyn', store: "Lyn's Bakery", kind: 'offer', title: 'Free cookie with any coffee', ends: 'Until 11 am daily' },
  { id: 'of-paper', store: 'Paper and Stationary', kind: 'offer', title: '20% off notebooks', ends: 'Ends Sunday' },
  { id: 'of-candy', store: 'Confectionary Goods', kind: 'offer', title: 'Free sample at the counter', ends: 'Every day' },
  { id: 'cp-thrift', store: "Dan's Thrift Shop", kind: 'coupon', title: '$5 off a $25 purchase', detail: 'One per visit. Not valid with other offers.', code: 'GREEN5', ends: 'Ends Dec 31' },
  { id: 'cp-taco', store: 'Taco Tuesday', kind: 'coupon', title: 'Free drink with any combo', detail: 'Dine-in or takeaway.', code: 'TACODRINK', ends: 'Ends Sunday' },
  { id: 'cp-tools', store: "Ron's Construction Depot", kind: 'coupon', title: '15% off paint', detail: 'Excludes sale items.', code: 'PAINT15', ends: 'Ends Jan 15' },
]

/** Sponsored merchants, in the order leasing sold them. */
export function sponsoredStores(): string[] {
  return Object.entries(promotions).filter(([, p]) => p.sponsored).map(([name]) => name)
}
