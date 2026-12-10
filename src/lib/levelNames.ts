import { createContext } from 'react'
import type { LevelInfo } from '../map/types'

/** The short names of the levels, by id, for a venue with more than one level; undefined for a one-level venue. */
export const LevelNamesContext = createContext<ReadonlyMap<string, string> | undefined>(undefined)

/** The map a venue's levels provide: nothing for a one-level venue, so no chip is drawn. */
export function levelNames(levels: readonly LevelInfo[]): ReadonlyMap<string, string> | undefined {
  return levels.length > 1 ? new Map(levels.map((l) => [l.id, l.shortName])) : undefined
}
