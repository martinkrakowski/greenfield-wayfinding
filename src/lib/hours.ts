import { MALL_HOURS, tenants, type WeekHours } from '../config/tenants'
import { venue } from '../config/venue'

export type OpenStatus =
  | { open: true; closes: string }
  | { open: false; opens?: { day: 'today' | 'tomorrow' | string; time: string } }

/** The store's weekly hours (its own, or the mall's). */
export function hoursFor(displayName: string): WeekHours {
  return tenants[displayName]?.hours ?? MALL_HOURS
}

/** The mall-local weekday (0 = Sunday) and minutes since midnight for an instant. */
export function mallClock(now: Date): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: venue.timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
  return { day, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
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
export function openStatus(displayName: string, now: Date): OpenStatus {
  const week = hoursFor(displayName)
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
 * The time "now" for opening hours. A `?at=HH:MM` (and optional `&day=0-6`) URL parameter
 * overrides it, so the demo can show open and closed stores at any time of day.
 */
export function demoNow(search: string = typeof location === 'undefined' ? '' : location.search): Date {
  const p = new URLSearchParams(search)
  const at = p.get('at')
  if (!at || !/^\d{2}:\d{2}$/.test(at)) return new Date()
  const real = new Date()
  const { day, minutes } = mallClock(real)
  const wantDay = p.get('day') !== null && /^[0-6]$/.test(p.get('day')!) ? Number(p.get('day')) : day
  const deltaMin = (wantDay - day) * 1440 + (toMinutes(at) - minutes)
  return new Date(real.getTime() + deltaMin * 60_000)
}
