/**
 * Per-tenant data the map doesn't carry: opening hours, what each store sells and its need score.
 *
 * The records come from the active venue pack, keyed by store id. `registerTenants` swaps them (tests
 * register venue-neutral ones). In production they would come from Greenfield's leasing / tenant
 * system, not from code.
 */
import type { DayHours, WeekHours } from '../map/types'
import { pack } from './pack'
import type { TenantRecord } from '../venues/types'

export type { DayHours, WeekHours, TrafficTier } from '../map/types'
export type { Need, TenantRecord } from '../venues/types'

const h = (open: string, close: string): DayHours => ({ open, close })

/** The mall's own hours (also shown in the About dialog). */
export const MALL_HOURS: WeekHours = [h('11:00', '18:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00')]

let byId: Readonly<Record<string, TenantRecord>> = {}
let byName: Readonly<Record<string, TenantRecord>> = {}

/** Replace the tenant records. The records are looked up by id first, then by display name. */
export function registerTenants(records: Iterable<TenantRecord>): void {
  const list = [...records]
  byId = Object.fromEntries(list.map((r) => [r.id, r]))
  byName = Object.fromEntries(list.map((r) => [r.name, r]))
}

registerTenants(pack.tenants)

/** Every registered record, in registration order. */
export function tenantRecords(): readonly TenantRecord[] {
  return Object.values(byId)
}

/** Look a record up by store id, falling back to the display name. `viaName` says the fallback was used. */
export function tenantRecord(id: string, displayName: string): { record: TenantRecord; viaName: boolean } | undefined {
  const hit = byId[id]
  if (hit) return { record: hit, viaName: false }
  const named = byName[displayName]
  return named ? { record: named, viaName: true } : undefined
}

/** The store id of the record with this display name, if there is one. */
export function tenantIdForName(displayName: string): string | undefined {
  return byName[displayName]?.id
}
