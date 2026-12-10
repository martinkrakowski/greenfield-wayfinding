import { useContext } from 'react'
import { LevelNamesContext } from '../lib/levelNames'

/** A small badge with a level's short name ("L1"), shown only when the venue has more than one level. */
export function LevelChip({ levelId }: Readonly<{ levelId: string }>) {
  const name = useContext(LevelNamesContext)?.get(levelId)
  if (!name) return null
  return (
    <span data-level-chip className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[11px] leading-none font-semibold text-text-secondary">
      {name}
    </span>
  )
}
