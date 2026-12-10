/**
 * Demo merchandising data: which tenants pay to be featured near shoppers, and current offers or
 * events. Invented for the demo; in production this comes from the mall's leasing or marketing
 * system, so leasing can sell "featured nearby" placements and tenants can post their own promos.
 */
import { DAY_NAMES, formatTime, mallClock, mallDay } from '../lib/hours'

/**
 * When an offer or event is on. Every field is optional and they combine: `days` (0 = Sunday),
 * `from` and `until` (24h "HH:MM", mall-local, `until` exclusive), and `starts` and `ends`
 * (ISO dates "YYYY-MM-DD", mall-local, both inclusive). No fields means always on.
 */
export type Schedule = { days?: readonly number[]; from?: string; until?: string; starts?: string; ends?: string }
export type Promo = { kind: 'offer' | 'event'; text: string } & Schedule
export type TenantPromo = { sponsored?: boolean; promo?: Promo }

export const promotions: Readonly<Record<string, TenantPromo>> = {
  'Bead Boutique': { sponsored: true, promo: { kind: 'event', text: 'Bracelet workshop, Sat 1 pm', days: [6] } },
  'Soap Stop': { sponsored: true, promo: { kind: 'offer', text: '2 for 1 on bath bombs', days: [1, 6] } },
  "Vanessa's Craft Store": { promo: { kind: 'event', text: 'Kids’ craft hour, Sun 11 am', days: [0] } },
  "Lyn's Bakery": { sponsored: true, promo: { kind: 'offer', text: 'Free cookie with any coffee', until: '11:00' } },
  'Paper and Stationary': { promo: { kind: 'offer', text: '20% off notebooks', ends: '2027-06-30' } },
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
} & Schedule

export const listings: readonly Listing[] = [
  { id: 'ev-beads', store: 'Bead Boutique', kind: 'event', title: 'Bracelet-making workshop', detail: 'All materials included. Ages 8 and up.', day: 6, time: '13:00' },
  { id: 'ev-craft', store: "Vanessa's Craft Store", kind: 'event', title: 'Kids’ craft hour', detail: 'Drop in, free. A grown-up stays with under-6s.', day: 0, time: '11:00' },
  { id: 'ev-bbq', store: 'The Korean BBQ Corner', kind: 'event', title: 'Kimchi tasting', detail: 'Three house kimchis, free while they last.', day: 5, time: '17:00' },
  { id: 'of-soap', store: 'Soap Stop', kind: 'offer', title: '2 for 1 on bath bombs', days: [1, 6] },
  { id: 'of-lyn', store: "Lyn's Bakery", kind: 'offer', title: 'Free cookie with any coffee', until: '11:00' },
  { id: 'of-paper', store: 'Paper and Stationary', kind: 'offer', title: '20% off notebooks', ends: '2027-06-30' },
  { id: 'of-candy', store: 'Confectionary Goods', kind: 'offer', title: 'Free sample at the counter' },
  { id: 'cp-thrift', store: "Dan's Thrift Shop", kind: 'coupon', title: '$5 off a $25 purchase', detail: 'One per visit. Not valid with other offers.', code: 'GREEN5', ends: '2027-06-30' },
  { id: 'cp-taco', store: 'Taco Tuesday', kind: 'coupon', title: 'Free drink with any combo', detail: 'Dine-in or takeaway.', code: 'TACODRINK', ends: '2027-06-30' },
  { id: 'cp-tools', store: "Ron's Construction Depot", kind: 'coupon', title: '15% off paint', detail: 'Excludes sale items.', code: 'PAINT15', ends: '2027-06-30' },
]

/** Sponsored merchants, in the order leasing sold them. */
export function sponsoredStores(): string[] {
  return Object.entries(promotions).filter(([, p]) => p.sponsored).map(([name]) => name)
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
