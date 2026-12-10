import type { Intent } from '../config/intents'
import { DIRECTORY_SPONSOR } from '../config/promotions'
import { trafficRank, trafficTier } from '../config/traffic'
import { openStatus } from './hours'
import type { CategoryGroup, Store } from './stores'

export type ListContext = { query: string; group: CategoryGroup | 'All'; hoursOn: boolean; now: Date }

const inGroup = (s: Store, group: ListContext['group']) => group === 'All' || s.group === group
const isOpen = (s: Store, c: ListContext) => !c.hoursOn || openStatus(s.displayName, c.now).open

/** The directory's one sponsored slot: only on the unfiltered list (or its own category), and only while open. */
export function directorySponsor(stores: readonly Store[], c: ListContext): Store | undefined {
  if (c.query) return undefined
  const s = stores.find((x) => x.displayName === DIRECTORY_SPONSOR)
  return s && inGroup(s, c.group) && isOpen(s, c) ? s : undefined
}

/**
 * Discover: the quiet tenants the mall wants to send people to, open now, in the current category.
 * With an intent it narrows to stores that fit the visit, quiet first then steady (never the
 * anchors). The order rotates daily so each gets its turn at the front of the strip.
 */
export function discoverStores(stores: readonly Store[], c: ListContext, intent?: Intent): Store[] {
  if (c.query || intent?.hideDiscover) return []
  const fits = intent?.fits
  const eligible = (s: Store) =>
    fits ? fits(s) && trafficTier(s.displayName) !== 'high' && s.group !== 'Services' : trafficTier(s.displayName) === 'low'
  const picked = stores.filter((s) => inGroup(s, c.group) && isOpen(s, c) && eligible(s))
  if (picked.length === 0) return []
  const shift = Math.floor(c.now.getTime() / 86_400_000) % picked.length
  const rotated = [...picked.slice(shift), ...picked.slice(0, shift)]
  return fits ? rotated.sort((a, b) => trafficRank(a.displayName) - trafficRank(b.displayName)) : rotated
}
