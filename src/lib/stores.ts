import { tenantRecord } from '../config/tenants'
import type { TrafficTier, VenueSource, WeekHours } from '../map/types'
import type { EntryKind } from '../venues/types'
import { storeSlug } from './plan'

export type Store = {
  /** The occupant id. */
  id: string
  name: string
  /** Display name without decorative emoji. */
  displayName: string
  category: string
  group: CategoryGroup
  description: string
  /** What the store sells (from tenant data), so search finds items, not just names. */
  sells: string[]
  /** Where to route to: a place id the venue source understands. */
  target: string
  /** The store's own space, when it has one (the parking-entrance destination has none). */
  spaceId?: string
  levelId: string
  /** Stable key shared by client and server (events, planner, report). */
  slug: string
  tier?: TrafficTier
  hours?: WeekHours
  /** Set for the parking-entrance destination, which is not a store and has no map fill. */
  kind?: 'parking'
  /** For the parking-entrance destination: how the visitor came in, which words the way back. */
  entry?: EntryKind
}

export type CategoryGroup = 'Food' | 'Shopping' | 'Services'

const FOOD = /cuisine|restaurant|food|bakery|burger|candy|drink/i
const SERVICES = /office|restroom|pharmacy|healthcare|amenity/i

function groupFor(categories: readonly string[]): CategoryGroup {
  if (categories.length === 0) return 'Services'
  const all = categories.join(' ')
  if (FOOD.test(all)) return 'Food'
  if (SERVICES.test(all)) return 'Services'
  return 'Shopping'
}

/** Strip emoji and decorative symbols tenants put in names ("Drug Store⚕️"). */
export function cleanName(name: string): string {
  return name.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').trim()
}

/**
 * Build the directory from the venue's own occupants, so the tenant list has a single source of
 * truth. One store per occupant, sorted by display name.
 */
export function buildDirectory(source: VenueSource): Store[] {
  const stores = source.occupants().map((o): Store => {
    const displayName = cleanName(o.name)
    const record = tenantRecord(o.id, displayName)?.record
    // Prefer the most specific category ("Italian Cuisine" over "Restaurant").
    const category = o.category ?? o.categories.find((c) => !/^restaurant$/i.test(c)) ?? o.categories[0] ?? 'Mall services'
    return {
      id: o.id,
      name: o.name,
      displayName,
      category,
      group: o.group ?? groupFor(o.categories),
      description: o.description,
      sells: record?.sells ?? [],
      target: o.target ?? o.spaceId,
      spaceId: o.spaceId,
      levelId: o.levelId,
      slug: o.slug ?? storeSlug(displayName),
      tier: o.tier ?? record?.need.tier,
      hours: o.hours ?? record?.hours ?? undefined,
    }
  })
  return stores.sort((a, b) => a.displayName.localeCompare(b.displayName))
}

/**
 * Case- and accent-insensitive search over names, categories and what each store sells, so
 * "toys" or "magazines" finds stores even when the item isn't in their name. Name matches rank
 * first, then category, then item matches.
 */
export function searchStores(stores: Store[], query: string): Store[] {
  const q = normalize(query)
  if (!q) return stores
  const scored = stores
    .map((s) => ({ s, score: scoreFor(s, q) }))
    .filter((x) => x.score >= 0)
  return scored.sort((a, b) => a.score - b.score || a.s.displayName.localeCompare(b.s.displayName)).map((x) => x.s)
}

function scoreFor(s: Store, q: string): number {
  const name = normalize(s.displayName)
  if (name.startsWith(q)) return 0
  if (name.split(/\s+/).some((w) => w.startsWith(q))) return 1
  if (name.includes(q)) return 2
  if (normalize(s.category + ' ' + s.group).includes(q)) return 3
  if (matchedItem(s, q)) return 4
  return -1
}

/** The item to explain a result with: only when the store matched on what it sells, not on its name or category. */
export function itemOnlyMatch(s: Store, query: string): string | undefined {
  return scoreFor(s, normalize(query)) === 4 ? matchedItem(s, query) : undefined
}

/**
 * The item a store matched on, when it matched only on what it sells ("Sells children's toys"),
 * so the result explains itself. Each query word must appear in the item ("kids toy" matches "kids toys").
 */
export function matchedItem(s: Store, query: string): string | undefined {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return undefined
  return s.sells.find((item) => {
    const n = normalize(item)
    return words.every((w) => n.includes(w) || n.includes(singular(w)))
  })
}

/** Crude plural trim so "toy" and "toys", "magazine" and "magazines" match each other. */
function singular(w: string): string {
  return w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w
}

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').toLowerCase().trim()
}
