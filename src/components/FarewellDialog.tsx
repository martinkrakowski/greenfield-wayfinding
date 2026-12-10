import { useEffect, useRef } from 'react'
import { farewellLead } from '../lib/entryWording'
import type { Store } from '../lib/stores'
import type { EntryKind } from '../venues/types'
import { Button, CarIcon } from '../ui'
import { GroupDot } from './GroupDot'

/** How a planned trip ended when the visitor reached the car. */
export type FarewellTrip = { done: number; total: number }

type Props = {
  /** Stores arrived at during this visit, newest first. */
  visited: readonly Store[]
  /** Present when a planned trip ended at the car. */
  trip?: FarewellTrip
  /** The venue's name, from the map source. */
  venueName: string
  /** How the visitor came in and the entry's name: a transit stop is named, a car park is "your car". */
  entry?: EntryKind
  entryLabel: string
  onClose: () => void
}

function tripLine(trip: FarewellTrip): string {
  if (trip.done === trip.total) return `Trip complete: all ${trip.total} stops done.`
  return `${trip.done} of ${trip.total} stops done. Your list is saved under Trips.`
}

/**
 * Shown on arrival at the parked entrance ("Back to my car"): the visit's close. It thanks the
 * visitor, recaps where they went, and has one action. Same native modal <dialog> pattern as NearbyDialog.
 */
export function FarewellDialog({ visited, trip, venueName, entry, entryLabel, onClose }: Readonly<Props>) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const doneRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    if (!d.open) d.showModal()
    doneRef.current?.focus()
  }, [])

  const count = visited.length
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="farewell-title"
      aria-describedby="farewell-summary"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      {...{ closedby: 'any' }}
      onClose={onClose}
      className="m-auto max-md:mx-0 max-md:mb-0 max-md:mt-auto w-full max-w-none rounded-t-xl bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)] md:max-w-md md:rounded-xl"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-on-tint">
          <CarIcon />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-text-muted">{farewellLead(entry, entryLabel)}</p>
          <h2 id="farewell-title" className="text-lg leading-tight font-bold text-text-emphasis">
            Thanks for visiting {venueName}
          </h2>
        </div>
      </div>

      <div id="farewell-summary" className="mt-3 text-[15px] text-text-secondary">
        {trip ? <p>{tripLine(trip)}</p> : null}
        {count > 0 ? (
          <p className={trip ? 'mt-1' : undefined}>
            You visited {count} {count === 1 ? 'place' : 'places'} today.
          </p>
        ) : (
          <p>Hope you found what you came for.</p>
        )}
      </div>

      {count > 0 ? (
        <ul className="mt-3 flex flex-col gap-1" aria-label="Places you visited">
          {visited.slice(0, 5).map((s) => (
            <li key={s.id} className="flex items-center gap-2 text-[15px] text-text-primary">
              <GroupDot group={s.group} />
              <span className="truncate">{s.displayName}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="mt-4 text-[13px] text-text-muted">Drive safely, and see you next time.</p>
      <Button ref={doneRef} className="mt-3 w-full" onClick={onClose}>
        Done
      </Button>
    </dialog>
  )
}
