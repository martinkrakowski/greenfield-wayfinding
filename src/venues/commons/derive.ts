import { localize, type Occupant, type Venue } from '@wayfind-sdk/core'
import type { DayHours, TrafficTier, WeekHours } from '../../map/types'

/** Hand-written catalogue data per occupant, keyed by occupant id (tenant-extras.json). */
export type TenantExtras = Readonly<Record<string, { readonly sells: readonly string[]; readonly description: string }>>

export type CatalogueEntry = { id: string; slug: string; name: string; sells: readonly string[]; traffic: TrafficTier }

export type DirectoryGroup = 'Shopping' | 'Food' | 'Services'

const OCCUPANT_PREFIX = 'occ-'
/** Sunday-first, matching Date.getDay(). */
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
const TIERS: readonly TrafficTier[] = ['low', 'medium', 'high']
const GROUPS: Readonly<Record<string, DirectoryGroup>> = { shopping: 'Shopping', food: 'Food', services: 'Services' }

/** The bundled need score of each tier (unchanged from the previous venue). */
export const TIER_SCORE: Readonly<Record<TrafficTier, number>> = { low: 0.9, medium: 0.5, high: 0.1 }

/** The demo weekly-feed triple (footfall, sales trend, months to lease expiry) of each tier. */
export const TIER_FEED: Readonly<Record<TrafficTier, readonly [number, number, number]>> = {
  low: [700, -0.15, 5],
  medium: [2500, 0, 14],
  high: [5000, 0.12, 30],
}

/** The store slug shared by client, events, planner and report: the occupant id without `occ-`. */
export function slugOf(occupantId: string): string {
  return occupantId.startsWith(OCCUPANT_PREFIX) ? occupantId.slice(OCCUPANT_PREFIX.length) : occupantId
}

/** The directory group: `categories[0]`. */
export function groupOf(categories: readonly string[]): DirectoryGroup {
  return GROUPS[categories[0] ?? ''] ?? 'Shopping'
}

/** The category label: `categories[1]`, capitalised, hyphens to spaces. */
export function categoryLabel(categories: readonly string[]): string {
  const raw = (categories[1] ?? categories[0] ?? '').replaceAll('-', ' ')
  return raw.charAt(0).toUpperCase() + raw.slice(1)
}

export function displayNameOf(occupant: Occupant): string {
  return localize(occupant.name, ['en']) ?? occupant.id
}

type GreenfieldExt = { traffic?: unknown; hours?: unknown }

function extOf(occupant: Occupant): GreenfieldExt {
  const greenfield = occupant.ext?.greenfield
  return typeof greenfield === 'object' && greenfield !== null ? greenfield : {}
}

/** The traffic tier the venue reports for the occupant, if it is one the app knows. */
export function tierOf(occupant: Occupant): TrafficTier | undefined {
  const { traffic } = extOf(occupant)
  return TIERS.find((t) => t === traffic)
}

/** undefined: not a day's hours. null: closed all day. */
function parseDay(value: unknown): DayHours | undefined {
  if (value === null) return null
  if (!Array.isArray(value) || value.length !== 2) return undefined
  const [open, close] = value
  return typeof open === 'string' && typeof close === 'string' ? { open, close } : undefined
}

function isWeek(days: readonly (DayHours | undefined)[]): days is WeekHours {
  return days.length === DAY_KEYS.length && days.every((d) => d !== undefined)
}

/** `{ mon..sun: [open, close] | null }` as Sunday-first week hours; undefined when any day is malformed. */
export function weekHoursOf(occupant: Occupant): WeekHours | undefined {
  const { hours } = extOf(occupant)
  if (typeof hours !== 'object' || hours === null) return undefined
  const table = hours as Readonly<Record<string, unknown>>
  const days = DAY_KEYS.map((key) => parseDay(table[key]))
  return isWeek(days) ? days : undefined
}

/** One needs.csv row per occupant, keyed by the venue id, with the demo triple of the occupant's tier. */
export function needsRows(venue: Venue): string[] {
  return venue.occupants.map((o) => [venue.meta.id, o.id, ...TIER_FEED[tierOf(o) ?? 'medium']].join(','))
}

/** The server catalogue entries, one per occupant in venue order. */
export function catalogueEntries(venue: Venue, extras: TenantExtras): CatalogueEntry[] {
  return venue.occupants.map((o) => ({
    id: o.id,
    slug: slugOf(o.id),
    name: displayNameOf(o),
    sells: extras[o.id]?.sells ?? [],
    traffic: tierOf(o) ?? 'medium',
  }))
}
