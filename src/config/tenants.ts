/**
 * Per-tenant data the map doesn't carry: opening hours and what each store sells.
 *
 * Greenfield Mall is the fictional customer from the brief, so this is invented demo data. The
 * records live in src/data/tenants.json, nested under the map id and keyed by Mappedin location-profile
 * id (the `Store.id` the app derives at runtime). This file is a thin reader. In production it would come
 * from Greenfield's leasing / tenant system (or Mappedin's location profiles), not from code.
 */
import data from '../data/tenants.json'
import { venue } from './venue'

/** Opening hours for one day, in 24h "HH:MM" mall-local time; null means closed all day. */
export type DayHours = { open: string; close: string } | null
/** Sunday-first, matching Date.getDay(). */
export type WeekHours = [DayHours, DayHours, DayHours, DayHours, DayHours, DayHours, DayHours]

const h = (open: string, close: string): DayHours => ({ open, close })

/** The mall's own hours (also shown in the About dialog). */
export const MALL_HOURS: WeekHours = [h('11:00', '18:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00')]

export type TrafficTier = 'high' | 'medium' | 'low'

/** How much a store needs visits: tier plus a 0 to 1 score, with provenance so a real feed can replace it. */
export type Need = { tier: TrafficTier; score: number; asOf: string; source: string }

export type Tenant = {
  /** What the store sells, matched by search ("toys", "magazines"). Lower case. */
  sells: string[]
  /** Omit to use the mall's hours. */
  hours?: WeekHours
}

/** One tenant record as stored in src/data/tenants.json. */
export type TenantRecord = { id: string; name: string; sells: string[]; hours: WeekHours | null; need: Need }

const maps = data as unknown as Record<string, Record<string, TenantRecord>>
/** The records for this property's map; the demo's single map when the env map id is not in the file. */
const records: Record<string, TenantRecord> = maps[venue.mapId] ?? Object.values(maps)[0] ?? {}

/** Records by Mappedin store id. */
export const tenantsById: Readonly<Record<string, TenantRecord>> = records

const byName: Readonly<Record<string, TenantRecord>> = Object.fromEntries(Object.values(records).map((r) => [r.name, r]))

/** Look a record up by store id, falling back to the display name. `viaName` says the fallback was used. */
export function tenantRecord(id: string, displayName: string): { record: TenantRecord; viaName: boolean } | undefined {
  const byId = records[id]
  if (byId) return { record: byId, viaName: false }
  const named = byName[displayName]
  return named ? { record: named, viaName: true } : undefined
}

/** Tenant data by display name (hours and what each store sells). */
export const tenants: Record<string, Tenant> = Object.fromEntries(
  Object.values(records).map((r) => [r.name, { sells: r.sells, ...(r.hours ? { hours: r.hours } : {}) }]),
)
