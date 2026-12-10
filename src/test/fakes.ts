import type { MapData, Space } from '@mappedin/mappedin-js'
import type { Store } from '../lib/stores'

/** A store whose space is just an id the fake map can look up. */
export function store(displayName: string, over: Partial<Store> = {}): Store {
  return {
    id: displayName,
    name: displayName,
    displayName,
    category: 'Gifts',
    group: 'Shopping',
    description: '',
    sells: [],
    space: { id: displayName, center: { latitude: 0, longitude: 0 } } as unknown as Space,
    ...over,
  }
}

/** A map whose walking distances come from a table; pairs not listed are unreachable (undefined). */
export function fakeMap(table: Record<string, number>): MapData {
  const idOf = (x: unknown) => (x as { id: string }).id
  return {
    getDistance: (a: unknown, b: unknown) => {
      const [x, y] = [idOf(a), idOf(b)]
      if (x === y) return 0
      return table[`${x}|${y}`] ?? table[`${y}|${x}`]
    },
  } as unknown as MapData
}
