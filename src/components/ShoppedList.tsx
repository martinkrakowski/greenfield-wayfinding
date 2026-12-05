import type { Store } from '../lib/stores'
import { BackIcon, EmptyNote, IconButton, NextIcon } from '../ui'
import { GroupDot } from './GroupDot'

export type ShoppedItem = { store: Store; at: number }

type Props = {
  items: ShoppedItem[]
  onSelect: (store: Store) => void
  onClear: () => void
  onBack: () => void
}

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** "Where I've shopped": places arrived at during this visit, newest first; tap to go back there. */
export function ShoppedList({ items, onSelect, onClear, onBack }: Readonly<Props>) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-4">
        <IconButton label="Back to directory" onClick={onBack} className="-ml-2">
          <BackIcon />
        </IconButton>
        <h2 className="flex-1 text-lg font-bold text-text-emphasis">Where I’ve shopped</h2>
        {items.length > 0 ? (
          <button type="button" onClick={onClear} className="h-10 rounded-md px-3 text-[13px] font-medium text-text-muted hover:text-text-emphasis">
            Clear
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyNote title="Nothing yet" message="Places you arrive at today appear here, so you can find your way back to them." />
      ) : (
        <ul className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
          {items.map(({ store, at }) => (
            <li key={store.id}>
              <button type="button" onClick={() => onSelect(store)} className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-surface-2">
                <GroupDot group={store.group} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base text-text-primary">{store.displayName}</span>
                  <span className="block truncate text-sm text-text-muted">
                    {store.category} · arrived {time.format(at)}
                  </span>
                </span>
                <NextIcon className="text-text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
