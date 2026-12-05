import type { CategoryGroup } from './stores'

/**
 * The one source for category-group colours. The map SDK needs hex strings, so the same values
 * tint the store fills on the map and the dots in the lists (via inline style).
 */
export const GROUP_COLOR: Record<CategoryGroup, string> = {
  Food: '#ecd9b4', // warm beige
  Services: '#bfe0c8', // soft green
  Shopping: '#c6d5e8', // light blue-grey
}
