import { MALL_HOURS, tenantRecord, type WeekHours } from '../config/tenants'
import { venue } from '../config/venue'

export type OpenStatus =
  | { open: true; closes: string }
  | { open: false; opens?: { day: 'today' | 'tomorrow' | string; time: string } }

/** What the hours lookups need of a store. The id is tried first, then the display name. */
type HoursRef = { id: string; displayName: string; hours?: WeekHours }

/** The store's weekly hours: the venue's own for it, else its tenant record's, else the mall's. */
export function hoursFor(store: HoursRef): WeekHours {
  return store.hours ?? tenantRecord(store.id, store.displayName)?.record.hours ?? MALL_HOURS
}

/** The mall-local weekday (0 = Sunday) and minutes since midnight for an instant. */
export function mallClock(now: Date): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: venue.timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
  return { day, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

/** The mall-local calendar day as a whole number (days since 1970-01-01), so it turns over at mall midnight, not UTC midnight. */
export function mallDay(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: venue.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  return Math.floor(Date.UTC(get('year'), get('month') - 1, get('day')) / 86_400_000)
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "10:00" -> "10 am", "21:30" -> "9:30 pm". */
export function formatTime(hhmm: string): string {
  const m = toMinutes(hhmm)
  const hour = Math.floor(m / 60)
  const min = m % 60
  const suffix = hour < 12 ? 'am' : 'pm'
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return min === 0 ? `${h12} ${suffix}` : `${h12}:${String(min).padStart(2, '0')} ${suffix}`
}

/** Is the store open at `now` (mall-local time)? If closed, when does it next open (within a week)? */
export function openStatus(store: HoursRef, now: Date): OpenStatus {
  const week = hoursFor(store)
  const { day, minutes } = mallClock(now)
  const today = week[day]
  if (today && minutes >= toMinutes(today.open) && minutes < toMinutes(today.close)) {
    return { open: true, closes: formatTime(today.close) }
  }
  if (today && minutes < toMinutes(today.open)) return { open: false, opens: { day: 'today', time: formatTime(today.open) } }
  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7
    const next = week[d]
    if (next) return { open: false, opens: { day: i === 1 ? 'tomorrow' : DAY_NAMES[d], time: formatTime(next.open) } }
  }
  return { open: false }
}

/** "Opens today at 10 am" / "Opens tomorrow at 8 am" / "Opens Tuesday at 10 am". */
export function opensLabel(s: OpenStatus): string {
  if (s.open || !s.opens) return ''
  return `Opens ${s.opens.day} at ${s.opens.time}`
}

/**
 * The instant at which the mall's clock reads `time` on `day` (default: today), nearest to `real`
 * within the current week. Used for the demo clock and the `?at=` URL override.
 */
export function shiftedNow(time: string, day?: number, real: Date = new Date()): Date {
  const { day: today, minutes } = mallClock(real)
  const wantDay = day ?? today
  const deltaMin = (wantDay - today) * 1440 + (toMinutes(time) - minutes)
  return new Date(real.getTime() + deltaMin * 60_000)
}

/** "Mon 2:00 pm" for the demo-time badge. */
export function clockLabel(now: Date): string {
  const { day, minutes } = mallClock(now)
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0')
  const mm = String(minutes % 60).padStart(2, '0')
  const t = formatTime(`${hh}:${mm}`)
  return `${DAY_NAMES[day].slice(0, 3)} ${t.includes(':') ? t : t.replace(' ', ':00 ')}`
}

export { DAY_NAMES }

/** The open/closed line shown under a store's name on its route panel. */
export function hoursLineFor(s: OpenStatus | undefined): { open: boolean; text: string } | undefined {
  if (!s) return undefined
  if (s.open) return { open: true, text: `Open · closes ${s.closes}` }
  return { open: false, text: s.opens ? `Closed · ${opensLabel(s).replace(/^Opens/, 'opens')}` : 'Closed' }
}
