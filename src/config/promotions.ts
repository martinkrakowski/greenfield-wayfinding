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
