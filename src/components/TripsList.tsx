import { useMemo } from 'react'
import type { Store } from '../lib/stores'
import type { Trip } from '../lib/plan'
import { BackIcon, Button, EmptyNote, IconButton, cn } from '../ui'

type Props = {
  trips: Trip[]
  stores: Store[]
  onReplan: (trip: Trip) => void
  onClear: () => void
  onBack: () => void
}

const dateTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const MAX_TEXT = 80

const STATUS_LABEL: Record<Trip['status'], { label: string; className: string }> = {
  active: { label: 'Active', className: 'bg-brand-tint text-brand-on-tint' },
  done: { label: 'Done', className: 'bg-success/15 text-success' },
  abandoned: { label: 'Stopped', className: 'bg-surface-2 text-text-muted' },
}

/** "My planned trips": accepted trips on this device, newest first; plan one again or clear the list. */
export function TripsList({ trips, stores, onReplan, onClear, onBack }: Readonly<Props>) {
  const byId = useMemo(() => new Map(stores.map((s) => [s.id, s])), [stores])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 px-4">
        <IconButton label="Back to directory" onClick={onBack} className="-ml-2">
          <BackIcon />
        </IconButton>
        <h2 className="flex-1 text-lg font-bold text-text-emphasis">My planned trips</h2>
        {trips.length > 0 ? (
          <button type="button" onClick={onClear} className="h-10 rounded-md px-3 text-[13px] font-medium text-text-muted hover:text-text-emphasis">
            Clear
          </button>
        ) : null}
      </div>

      {trips.length === 0 ? (
        <EmptyNote title="No trips yet" message="Trips you plan and accept appear here, so you can plan the same route again." />
      ) : (
        <ul className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-2 pb-4">
          {trips.map((trip) => {
            const names = trip.stops.map((s) => byId.get(s.id)?.displayName).filter((n): n is string => !!n)
            const status = STATUS_LABEL[trip.status]
            const text = trip.text.length > MAX_TEXT ? `${trip.text.slice(0, MAX_TEXT - 1)}…` : trip.text
            return (
              <li key={trip.id} className="rounded-lg bg-surface-2 p-3">
                <div className="flex items-center gap-2 text-[13px] text-text-muted">
                  <span className="min-w-0 flex-1 truncate">{dateTime.format(trip.at)}</span>
                  <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium', status.className)}>{status.label}</span>
                </div>
                <p className="mt-1 text-[15px] text-text-primary">“{text}”</p>
                {names.length > 0 ? <p className="mt-1 text-sm text-text-secondary">{names.join(' → ')}</p> : null}
                <div className="mt-2 flex justify-end">
                  <Button variant="secondary" onClick={() => onReplan(trip)}>
                    Plan again
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
