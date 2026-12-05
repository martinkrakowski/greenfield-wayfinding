import type { Door, LocationProfile, MapData, Space } from '@mappedin/mappedin-js'

export type Store = {
  id: string
  name: string
  /** Display name without decorative emoji. */
  displayName: string
  category: string
  group: CategoryGroup
  description: string
  /** Where to route to. A Door only for the "back to my car" destination (a parking entrance). */
  space: Space | Door
  /** Set for the parking-entrance destination, which is not a store and has no map fill. */
  kind?: 'parking'
}

export type CategoryGroup = 'Food' | 'Shopping' | 'Services'

const FOOD = /cuisine|restaurant|food|bakery|burger|candy|drink/i
const SERVICES = /office|restroom|pharmacy|healthcare|amenity/i

function groupFor(categories: string[]): CategoryGroup {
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
 * Build the directory from the map's own location profiles, so the tenant list has a
 * single source of truth (the map). Profiles without a routable space (kiosks, checkout
 * lanes) are left out; duplicates by name keep the first.
 */
export function buildDirectory(mapData: MapData): Store[] {
  const seen = new Set<string>()
  const stores: Store[] = []
  for (const p of mapData.getByType('location-profile') as LocationProfile[]) {
    const space = p.spaces?.[0]
    if (!space || !p.name) continue
    const displayName = cleanName(p.name)
    if (seen.has(displayName)) continue
    seen.add(displayName)
    const categories = p.categories.map((c) => c.name)
    // Prefer the most specific category ("Italian Cuisine" over "Restaurant").
    const category = categories.find((c) => !/^restaurant$/i.test(c)) ?? categories[0] ?? 'Mall services'
    stores.push({
      id: p.id,
      name: p.name,
      displayName,
      category,
      group: groupFor(categories),
      description: p.description ?? '',
      space,
    })
  }
  return stores.sort((a, b) => a.displayName.localeCompare(b.displayName))
}

/** Case- and accent-insensitive match on name and category. Name-prefix matches rank first. */
export function searchStores(stores: Store[], query: string): Store[] {
  const q = normalize(query)
  if (!q) return stores
  const scored = stores
    .map((s) => {
      const name = normalize(s.displayName)
      const cat = normalize(s.category + ' ' + s.group)
      const score = name.startsWith(q) ? 0 : name.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : name.includes(q) ? 2 : cat.includes(q) ? 3 : -1
      return { s, score }
    })
    .filter((x) => x.score >= 0)
  return scored.sort((a, b) => a.score - b.score || a.s.displayName.localeCompare(b.s.displayName)).map((x) => x.s)
}

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').toLowerCase().trim()
}
