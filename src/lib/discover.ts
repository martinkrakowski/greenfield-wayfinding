import type { Intent } from '../config/intents'
import { DIRECTORY_SPONSOR } from '../config/promotions'
import { trafficRank, trafficTier } from '../config/traffic'
import { mallDay, openStatus } from './hours'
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
 * anchors). The order rotates with the mall-local day so each gets its turn at the front of the
 * strip: the rotation runs over every eligible store and open ones are filtered afterwards, so a
 * closed store keeps its turn instead of shifting everyone else. With `distanceOf`, stores the map
 * cannot reach (infinite distance) are left out. An intent with `discoverLimit` keeps only the nearest
 * that many (the quick errand's one card).
 */
export function discoverStores(stores: readonly Store[], c: ListContext, intent?: Intent, distanceOf?: (s: Store) => number): Store[] {
  if (c.query) return []
  const fits = intent?.fits
  const eligible = (s: Store) =>
    fits ? fits(s) && trafficTier(s) !== 'high' && s.group !== 'Services' : trafficTier(s) === 'low'
  const picked = stores.filter((s) => inGroup(s, c.group) && eligible(s))
  if (picked.length === 0) return []
  const shift = mallDay(c.now) % picked.length
  const rotated = [...picked.slice(shift), ...picked.slice(0, shift)].filter((s) => isOpen(s, c) && (!distanceOf || Number.isFinite(distanceOf(s))))
  const ordered = fits ? rotated.sort((a, b) => trafficRank(a) - trafficRank(b)) : rotated
  const limit = intent?.discoverLimit
  if (limit === undefined) return ordered
  // A limited Discover (quick errand) is the nearest few, not the day's rotation.
  return (distanceOf ? [...ordered].sort((a, b) => distanceOf(a) - distanceOf(b)) : ordered).slice(0, limit)
}
