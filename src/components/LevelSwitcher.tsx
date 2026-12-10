import type { LevelInfo } from '../map/types'
import { cn } from '../ui'

type Props = Readonly<{
  levels: readonly LevelInfo[]
  shownId: string
  hereLevelId?: string
  destinationLevelId?: string
  routeLevelIds?: readonly string[]
  onChoose: (levelId: string) => void
}>

/** What a level is to this visit, in words: for the accessible name and the tooltip. */
function notesFor(level: LevelInfo, p: Props): string[] {
  const notes: string[] = []
  if (level.id === p.hereLevelId) notes.push('you are here')
  if (level.id === p.destinationLevelId) notes.push('destination')
  if (p.routeLevelIds?.includes(level.id)) notes.push('on your route')
  return notes
}

/** Level buttons, top floor first. Marks where the visitor is, where they are going and what the route touches. */
export function LevelSwitcher(props: Props) {
  const { levels, shownId, onChoose } = props
  const topFirst = [...levels].sort((a, b) => b.ordinal - a.ordinal)
  return (
    <fieldset aria-label="Levels" className="m-0 flex min-w-0 flex-col overflow-hidden rounded-xl border-0 bg-background p-0 shadow-md">
      {topFirst.map((level) => {
        const notes = notesFor(level, props)
        const onRoute = notes.includes('on your route')
        const name = [level.shortName, level.name, ...notes].join(', ')
        return (
          <button
            key={level.id}
            type="button"
            aria-pressed={level.id === shownId}
            aria-label={name}
            title={name}
            onClick={() => onChoose(level.id)}
            className={cn(
              'relative grid size-11 place-items-center text-[13px] font-semibold text-text-secondary transition-colors not-first:border-t not-first:border-border hover:bg-surface-2 hover:text-text-emphasis',
              level.id === shownId && 'bg-brand-primary text-white hover:bg-brand-primary hover:text-white',
            )}
          >
            {level.shortName}
            {onRoute ? <span aria-hidden="true" className="absolute bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-route" /> : null}
            {level.id === props.hereLevelId ? <span aria-hidden="true" className="absolute left-1 top-1 size-2 rounded-full border border-white bg-route" /> : null}
            {level.id === props.destinationLevelId ? <span aria-hidden="true" className="absolute right-1 top-1 size-2 rounded-full border border-white bg-brand-primary" /> : null}
          </button>
        )
      })}
    </fieldset>
  )
}
