/**
 * Demo merchandising data: which tenants pay to be featured near shoppers, and current offers or
 * events. Invented for the demo; in production this comes from the mall's leasing or marketing
 * system, so leasing can sell "featured nearby" placements and tenants can post their own promos.
 */
import { DAY_NAMES, formatTime, mallClock, mallDay } from '../lib/hours'

import { pack } from './pack'
import type { Listing, Schedule, TenantPromo } from '../venues/types'

export type { Listing, Promo, Schedule, TenantPromo } from '../venues/types'

let promotions: Readonly<Record<string, TenantPromo>> = pack.promotions
let allListings: readonly Listing[] = pack.listings

/** Replace the merchandising data (tests register venue-neutral data). Keys are store ids. */
export function registerPromotions(promos: Readonly<Record<string, TenantPromo>>, list: readonly Listing[]): void {
  promotions = promos
  allListings = list
}

/** A sponsored tenant is featured only when it is genuinely close: placement can't override the walk. */
export const FEATURED_RADIUS_M = 60

export function promoFor(storeId: string): TenantPromo | undefined {
  return promotions[storeId]
}

/** Everything in "Deals & events": one entry per event, offer or coupon. A store may have several. */
export function listings(): readonly Listing[] {
  return allListings
}

/** Sponsored merchants (store ids), in the order leasing sold them. */
export function sponsoredStores(): string[] {
  return Object.entries(promotions).filter(([, p]) => p.sponsored).map(([id]) => id)
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const isoDay = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Is `now` (mall-local) inside the schedule's start and end dates? Ignores days and times of day. */
export function inDateWindow(s: Schedule, now: Date): boolean {
  const today = mallDay(now)
  return (!s.starts || today >= isoDay(s.starts)) && (!s.ends || today <= isoDay(s.ends))
}

/** Is the promo on at `now`: inside its dates, on one of its days, and inside its hours? */
export function activeAt(s: Schedule, now: Date): boolean {
  if (!inDateWindow(s, now)) return false
  const { day, minutes } = mallClock(now)
  if (s.days && !s.days.includes(day)) return false
  if (s.from && minutes < toMinutes(s.from)) return false
  if (s.until && minutes >= toMinutes(s.until)) return false
  return true
}

/** "Today only", "Ends Sunday", "Ends Dec 31", "Saturdays", "Until 11 am daily": the words come from the fields. */
export function windowLabel(s: Schedule, now: Date): string {
  const parts: string[] = []
  const today = mallDay(now)
  if (s.ends) {
    const end = isoDay(s.ends)
    const ahead = end - today
    if (s.starts === s.ends) parts.push('Today only')
    else if (ahead === 0) parts.push('Ends today')
    else if (ahead > 0 && ahead < 7) parts.push(`Ends ${DAY_NAMES[new Date(end * 86_400_000).getUTCDay()]}`)
    else {
      const d = new Date(end * 86_400_000)
      parts.push(`Ends ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`)
    }
  }
  if (s.days && s.days.length > 0) parts.push(s.days.map((d) => `${DAY_NAMES[d]}s`).join(' and '))
  if (s.from && s.until) parts.push(`${formatTime(s.from)} to ${formatTime(s.until)}`)
  else if (s.until) parts.push(`Until ${formatTime(s.until)}${s.days ? '' : ' daily'}`)
  else if (s.from) parts.push(`From ${formatTime(s.from)}${s.days ? '' : ' daily'}`)
  return parts.join(', ')
}
