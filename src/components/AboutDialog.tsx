import { useEffect, useRef } from 'react'
import { about } from '../config/about'
import { venue } from '../config/venue'
import { Button, CarIcon, CloseIcon, IconButton } from '../ui'

type Props = {
  /** Routes to guest services when that place is on the map; omitted when it isn't. */
  onGuestServices?: () => void
  onClose: () => void
}

// The ::backdrop colour is a literal (slate-900 at 40%): in some browsers ::backdrop doesn't
// inherit custom properties, so the scrim token wouldn't apply.
/** "About Greenfield Mall": the welcome, hours, parking, guest services and amenities. */
export function AboutDialog({ onGuestServices, onClose }: Readonly<Props>) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const grouped = venue.parkingEntrances.some((e) => e.kind !== undefined)

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    closeRef.current?.focus()
    // No d.close() on cleanup: it fires the native close event (see NearbyDialog).
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="about-title"
      {...{ closedby: 'any' }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={onClose}
      className="m-auto max-h-[min(90dvh,44rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-background p-0 text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)]"
    >
      <header className="sticky top-0 flex items-center gap-3 bg-brand-primary px-5 py-4 text-brand-on-primary">
        <img src="/favicon.svg" alt="" className="size-10 rounded-lg ring-2 ring-white/30" />
        <div className="min-w-0 flex-1">
          <h2 id="about-title" className="text-xl leading-tight font-bold">
            {about.welcome}
          </h2>
        </div>
        <IconButton ref={closeRef} label="Close" onClick={onClose} className="-mr-2 text-brand-on-primary hover:bg-white/10 hover:text-brand-on-primary">
          <CloseIcon />
        </IconButton>
      </header>

      <div className="space-y-5 px-5 py-4">
        <p className="text-[15px] leading-relaxed text-text-secondary">{about.intro}</p>

        <section aria-labelledby="about-hours">
          <h3 id="about-hours" className="text-[13px] font-semibold tracking-eyebrow text-text-muted uppercase">
            Hours
          </h3>
          <dl className="mt-2 space-y-1.5">
            {about.hours.map((h) => (
              <div key={h.days} className="flex justify-between gap-3 text-[15px]">
                <dt className="text-text-primary">{h.days}</dt>
                <dd className="text-right font-medium text-text-emphasis">{h.time}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[13px] text-text-muted">{about.hoursNote}</p>
        </section>

        <section aria-labelledby="about-parking">
          <h3 id="about-parking" className="text-[13px] font-semibold tracking-eyebrow text-text-muted uppercase">
            {grouped ? 'Getting in' : 'Parking'}
          </h3>
          <ul className="mt-2 space-y-1.5">
            {venue.parkingEntrances.map((e) => (
              <li key={e.id} className="flex items-center gap-2 text-[15px]">
                <CarIcon size={16} className="shrink-0 text-brand-primary" />
                <span className="font-medium text-text-emphasis">{e.label}</span>
                <span className="text-text-muted">· {e.detail}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-text-muted">
            {grouped ? 'Pick where you came in and we’ll guide you from there.' : 'Free parking. Pick where you parked and we’ll guide you from there.'}
          </p>
        </section>

        <section aria-labelledby="about-amenities">
          <h3 id="about-amenities" className="text-[13px] font-semibold tracking-eyebrow text-text-muted uppercase">
            Good to know
          </h3>
          <ul className="mt-2 space-y-2.5">
            {about.amenities.map((a) => (
              <li key={a.label} className="flex gap-3">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md bg-surface-2 text-base">
                  {a.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium text-text-emphasis">{a.label}</span>
                  <span className="block text-[13px] text-text-muted">{a.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="about-guest" className="rounded-lg bg-brand-tint p-4 text-brand-on-tint">
          <h3 id="about-guest" className="text-[15px] font-bold">
            Need a hand? Visit {about.guestServices.placeName}
          </h3>
          <p className="mt-1 text-[13px]">{about.guestServices.detail}</p>
          {onGuestServices ? (
            <Button className="mt-3 w-full" onClick={onGuestServices}>
              Show me the way
            </Button>
          ) : null}
        </section>

        <p className="pb-1 text-center text-[12px] text-text-muted">{about.demoNote}</p>
      </div>
    </dialog>
  )
}
