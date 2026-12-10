import { useEffect, useRef } from 'react'
import type { Walk } from '../map/types'
import type { Store } from '../lib/stores'
import { formatWalk, formatWalkOf } from '../lib/steps'
import { useWalkSpeed } from '../lib/settings'
import { Button, CarIcon, CloseIcon, IconButton, NextIcon, PinIcon } from '../ui'
import { GroupDot } from './GroupDot'
import { LevelChip } from './LevelChip'
import { PlacementTag, PromoLine } from './Promo'
import type { PlacementBasis } from '../lib/placements'

export type NearbyItem = { store: Store; distance: number; walk?: Walk; placement?: PlacementBasis }

/** On a planned trip: where it stands, and the one action that moves it on. */
export type TripProgress = {
  /** Stops done so far, and the trip's total. */
  done: number
  total: number
  /** "Continue to Gamespot", "Head back to my car" or "Finish trip". */
  continueLabel: string
  onContinue: () => void
}

type Props = {
  hereLabel: string
  /** Time used for offers that run only in a window. */
  now: Date
  restroom?: NearbyItem
  nearby: NearbyItem[]
  /** The bookmarked parking entrance, when one is on the map. */
  parkedLabel?: string
  onGo: (store: Store) => void
  onBackToCar: () => void
  /** "Back to my car", or the transit stop's name. */
  backText?: string
  onClose: () => void
  /** Present on a planned trip: the card says "Stop 1 of 3 done" and offers Continue instead of Not now. */
  trip?: TripProgress
}

/**
 * Shown when a visitor taps Done on arrival. They are now AT the store, so this offers the
 * next useful hop from there: the nearest restroom, and the closest other stores, which nudges
 * foot traffic past the anchors to smaller tenants (the customer's stated problem).
 */
// The ::backdrop colour is a literal (slate-900 at 40%): in some browsers ::backdrop doesn't
// inherit custom properties, so the scrim token wouldn't apply.
export function NearbyDialog({ hereLabel, now, restroom, nearby, parkedLabel, backText = 'Back to my car', onGo, onBackToCar, onClose, trip }: Readonly<Props>) {
  // On a trip every way out (Esc, backdrop, Close) continues it, so the shopper is never left
  // with an active trip and no route on screen.
  const dismiss = trip ? trip.onContinue : onClose
  const walkSpeed = useWalkSpeed()
  const firstRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  // A native modal <dialog>: the browser traps focus, closes on Esc, restores focus on close,
  // and hides the page behind it from screen readers.
  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    if (!d.open) d.showModal()
    firstRef.current?.focus()
    // No d.close() on cleanup: it fires the native close event, which calls onClose, so React's
    // dev double-mount would dismiss the dialog instantly. Unmounting removes it anyway.
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="nearby-title"
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      // Native light dismiss: a tap on the backdrop closes it (Chrome, Firefox). Safari keeps
      // Close, Not now and Esc. React passes the attribute through; its types don't know it yet.
      {...{ closedby: 'any' }}
      onClose={dismiss}
      className="m-auto max-md:mx-0 max-md:mb-0 max-md:mt-auto w-full max-w-none rounded-t-xl bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)] md:max-w-md md:rounded-xl"
    >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-on-tint">
            <PinIcon />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-text-muted">
              {trip ? `Stop ${trip.done} of ${trip.total} done · ${hereLabel}` : `You’ve arrived at ${hereLabel}`}
            </p>
            <h2 id="nearby-title" className="text-lg leading-tight font-bold text-text-emphasis">
              What’s nearby
            </h2>
          </div>
          <IconButton label={trip ? 'Close and continue' : 'Close'} onClick={dismiss} className="-mt-1 -mr-2">
            <CloseIcon />
          </IconButton>
        </div>

        {restroom ? (
          <button
            ref={firstRef}
            type="button"
            onClick={() => onGo(restroom.store)}
            className="mt-4 flex min-h-12 w-full items-center gap-3 rounded-lg border border-border-control px-3 py-2 text-left transition-colors hover:bg-surface-2"
          >
            <GroupDot group="Services" />
            <span className="min-w-0 flex-1 text-base text-text-primary">Nearest restroom</span>
            <LevelChip levelId={restroom.store.levelId} />
            <span className="shrink-0 text-sm text-text-muted">{walkText(restroom, walkSpeed)}</span>
            <NextIcon className="text-text-muted" />
          </button>
        ) : null}

        {nearby.length > 0 ? (
          <>
            <p className="mt-4 mb-1 px-1 text-[11px] font-semibold tracking-eyebrow text-text-muted uppercase">Close by</p>
            <ul>
              {nearby.map((n, i) => (
                <li key={n.store.id}>
                  <button
                    ref={!restroom && i === 0 ? firstRef : undefined}
                    type="button"
                    onClick={() => onGo(n.store)}
                    className="flex min-h-11 w-full items-center gap-3 rounded-md px-1 py-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <GroupDot group={n.store.group} />
                    <NearbyLabel item={n} now={now} />
                    <span className="shrink-0 text-sm text-text-muted">{walkText(n, walkSpeed)}</span>
                    <NextIcon className="text-text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {trip ? (
          <Button variant="primary" className="mt-3 w-full" onClick={trip.onContinue}>
            {trip.continueLabel} <NextIcon size={18} />
          </Button>
        ) : (
        <div className="mt-3 flex gap-2">
          {parkedLabel ? (
            <Button variant="secondary" className="flex-1" onClick={onBackToCar}>
              <CarIcon size={18} /> {backText}
            </Button>
          ) : null}
          <Button variant="ghost" className="flex-1" onClick={onClose}>
            Not now
          </Button>
        </div>
        )}
    </dialog>
  )
}

/** The walking time of a nearby item: its measured walk when it has one, else its effective metres. */
function walkText(item: NearbyItem, speed: number): string {
  return item.walk ? formatWalkOf(item.walk, speed) : formatWalk(item.distance, speed)
}

/** A nearby store's name, with a Sponsored tag for a paid placement and its current offer or event. */
function NearbyLabel({ item, now }: Readonly<{ item: NearbyItem; now: Date }>) {
  return (
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2">
        <span className="truncate text-base text-text-primary">{item.store.displayName}</span>
        <LevelChip levelId={item.store.levelId} />
        <PlacementTag basis={item.placement} />
      </span>
      <PromoLine storeId={item.store.id} now={now} />
    </span>
  )
}
