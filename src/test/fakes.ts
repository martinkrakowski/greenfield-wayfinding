import type { VenueSource, Walk } from '../map/types'
import { storeSlug } from '../lib/plan'
import type { Store } from '../lib/stores'

/** A store whose target is its own display name, which the fake source looks distances up by. */
export function store(displayName: string, over: Partial<Store> = {}): Store {
  return {
    id: displayName,
    name: displayName,
    displayName,
    category: 'Gifts',
    group: 'Shopping',
    description: '',
    sells: [],
    target: displayName,
    spaceId: displayName,
    levelId: 'main',
    slug: storeSlug(displayName),
    ...over,
  }
}

const unavailable = (): never => {
  throw new Error('not part of this fake')
}

/** A source whose walks come from a table of "A|B" keys (metres, or a full Walk); pairs not listed are unreachable. A step-free table, when given, answers the step-free walks. */
export function fakeSource(table: Record<string, number | Walk>, stepFreeTable?: Record<string, number | Walk>): VenueSource {
  const walk = (from: string, to: string, options?: { stepFree?: boolean }): Walk | undefined => {
    if (from === to) return { distanceM: 0, transferS: 0, levelChanges: 0 }
    const rows = options?.stepFree && stepFreeTable ? stepFreeTable : table
    const hit = rows[`${from}|${to}`] ?? rows[`${to}|${from}`]
    if (hit === undefined) return undefined
    return typeof hit === 'number' ? { distanceM: hit, transferS: 0, levelChanges: 0 } : hit
  }
  return {
    id: 'fake',
    name: 'Fake',
    levels: [{ id: 'main', ordinal: 0, name: 'Main', shortName: 'M' }],
    defaultLevelId: 'main',
    occupants: () => [],
    restrooms: () => [],
    has: () => true,
    pointOf: () => ({ position: [0, 0], levelId: 'main' }),
    walk,
    route: unavailable,
  }
}
