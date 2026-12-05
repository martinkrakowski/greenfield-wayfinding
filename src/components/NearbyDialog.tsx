import { useEffect, useRef } from 'react'
import type { Store } from '../lib/stores'
import { formatWalk } from '../lib/steps'
import { venue } from '../config/venue'
import { Button, CarIcon, CloseIcon, IconButton, NextIcon, PinIcon, cn } from '../ui'

export type NearbyItem = { store: Store; distance: number }

type Props = {
  hereLabel: string
  restroom?: NearbyItem
  nearby: NearbyItem[]
  /** The bookmarked parking entrance, when one is on the map. */
  parkedLabel?: string
  onGo: (store: Store) => void
  onBackToCar: () => void
  onClose: () => void
}

const GROUP_STYLE: Record<Store['group'], string> = {
  Food: 'bg-cat-food/12 text-cat-food',
  Shopping: 'bg-cat-shopping/12 text-cat-shopping',
  Services: 'bg-cat-services/12 text-cat-services',
}

/**
 * Shown when a visitor taps Done on arrival. They are now AT the store, so this offers the
 * next useful hop from there: the nearest restroom, and the closest other stores, which nudges
 * foot traffic past the anchors to smaller tenants (the customer's stated problem).
 */
// The ::backdrop colour is a literal (slate-900 at 40%): in some browsers ::backdrop doesn't
// inherit custom properties, so the scrim token wouldn't apply.
export function NearbyDialog({ hereLabel, restroom, nearby, parkedLabel, onGo, onBackToCar, onClose }: Readonly<Props>) {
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
        onClose()
      }}
      // Native light dismiss: a tap on the backdrop closes it (Chrome, Firefox). Safari keeps
      // Close, Not now and Esc. React passes the attribute through; its types don't know it yet.
      {...{ closedby: 'any' }}
      onClose={onClose}
      className="m-0 mt-auto w-full max-w-none rounded-t-xl bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)] md:m-auto md:max-w-md md:rounded-xl"
    >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-on-tint">
            <PinIcon />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] text-text-muted">You’ve arrived at {hereLabel}</p>
            <h2 id="nearby-title" className="text-lg leading-tight font-bold text-text-emphasis">
              What’s nearby
            </h2>
          </div>
          <IconButton label="Close" onClick={onClose} className="-mt-1 -mr-2">
            <CloseIcon />
          </IconButton>
        </div>

        {restroom ? (
          <button
            ref={firstRef}
            type="button"
            onClick={() => onGo(restroom.store)}
            className="mt-4 flex min-h-14 w-full items-center gap-3 rounded-lg border border-border-control px-3 py-2 text-left transition-colors hover:bg-surface-2"
          >
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-md bg-cat-services/12 text-lg">🚻</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-text-primary">Nearest restroom</span>
              <span className="block text-[13px] text-text-muted">{formatWalk(restroom.distance, venue.walkingSpeed)} walk from here</span>
            </span>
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
                    className="flex min-h-14 w-full items-center gap-3 rounded-md px-1 py-2 text-left transition-colors hover:bg-surface-2"
                  >
                    <span aria-hidden="true" className={cn('grid size-10 shrink-0 place-items-center rounded-md text-sm font-bold', GROUP_STYLE[n.store.group])}>
                      {n.store.displayName.replace(/^the\s+/i, '').slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-text-primary">{n.store.displayName}</span>
                      <span className="block truncate text-[13px] text-text-muted">
                        {n.store.category} · {formatWalk(n.distance, venue.walkingSpeed)}
                      </span>
                    </span>
                    <NextIcon className="text-text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <div className="mt-3 flex gap-2">
          {parkedLabel ? (
            <Button variant="secondary" className="flex-1" onClick={onBackToCar}>
              <CarIcon size={18} /> Back to my car
            </Button>
          ) : null}
          <Button variant="ghost" className="flex-1" onClick={onClose}>
            Not now
          </Button>
        </div>
    </dialog>
  )
}
