import { useEffect, useMemo, useRef, useState } from 'react'
import { activeAt, inDateWindow, listings, promoFor, sponsoredStores, windowLabel, type Listing } from '../config/promotions'
import type { CheckinResult } from '../lib/checkin'
import { formatTime, mallClock, openStatus, opensLabel } from '../lib/hours'
import type { Store } from '../lib/stores'
import { CloseIcon, IconButton, NextIcon, TagIcon, cn } from '../ui'
import { GroupDot } from './GroupDot'
import { SponsoredTag } from './Promo'

type Filter = 'all' | 'event' | 'offer' | 'coupon'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'event', label: 'Events' },
  { id: 'offer', label: 'Offers' },
  { id: 'coupon', label: 'Coupons' },
]
const SECTION_TITLE: Readonly<Record<Listing['kind'], string>> = { event: 'Events', offer: 'Offers', coupon: 'Coupons' }
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

type Props = {
  stores: Store[]
  now: Date
  /** Off (Demo settings): every store counts as open. */
  hoursOn: boolean
  /** Route to a store; the dialog closes. */
  onGo: (store: Store) => void
  onClose: () => void
  /** The answer to a till check-in link, shown as a note at the top. */
  checkin?: CheckinResult
  /** The store this device checked in at today: its coupon shows as redeemed. */
  redeemedStore?: string
}

type Row = { listing: Listing; store: Store; closedText?: string }

/**
 * "Deals & events": everything the mall is promoting, in one place.
 *
 * Layout, top to bottom: a filter (All / Events / Offers / Coupons, with counts), then Featured
 * (the paid placements, only under All, always labelled Sponsored), then Events in date order,
 * Offers, and Coupons. Every row is one tap to directions. A store that is closed now stays listed
 * but is muted and sorted last, with when it opens, so nobody walks to a shut door. A line at the
 * bottom says what Sponsored means.
 */
export function DealsDialog({ stores, now, hoursOn, onGo, onClose, checkin, redeemedStore }: Readonly<Props>) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [filter, setFilter] = useState<Filter>('all')

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    closeRef.current?.focus()
    // No d.close() on cleanup: it fires the native close event (see NearbyDialog).
  }, [])

  const today = mallClock(now).day
  const byName = useMemo(() => new Map(stores.map((s) => [s.displayName, s])), [stores])

  const rows = useMemo(() => {
    const out: Row[] = []
    for (const l of listings) {
      const store = byName.get(l.store)
      if (!store) continue // not on the map: never list a deal nobody can be routed to
      if (!inDateWindow(l, now)) continue // ended, or not started yet
      // An event on another day isn't affected by the store being shut right now.
      const laterEvent = l.kind === 'event' && l.day !== undefined && l.day !== today
      const st = hoursOn && !laterEvent ? openStatus(store.displayName, now) : undefined
      out.push({ listing: l, store, closedText: st && !st.open ? opensLabel(st) || 'Closed today' : undefined })
    }
    const soon = (r: Row) => ((r.listing.day ?? today) - today + 7) % 7
    // Open first; events by how soon they are, then by start time.
    return out.sort((a, b) => Number(!!a.closedText) - Number(!!b.closedText) || soon(a) - soon(b) || (a.listing.time ?? '').localeCompare(b.listing.time ?? ''))
  }, [byName, hoursOn, now, today])

  const featured = useMemo(
    () => sponsoredStores().map((n) => byName.get(n)).filter((s): s is Store => !!s && (!hoursOn || openStatus(s.displayName, now).open)),
    [byName, hoursOn, now],
  )

  const count = (k: Filter) => (k === 'all' ? rows.length : rows.filter((r) => r.listing.kind === k).length)
  const section = (k: Listing['kind']) => rows.filter((r) => r.listing.kind === k)
  const go = (s: Store) => {
    onGo(s)
    onClose()
  }

  const showFeatured = filter === 'all' && featured.length > 0
  const kinds: Listing['kind'][] = filter === 'all' ? ['event', 'offer', 'coupon'] : [filter]

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="deals-title"
      {...{ closedby: 'any' }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={onClose}
      className="m-auto flex max-h-[min(92dvh,46rem)] w-full max-w-none flex-col overflow-hidden rounded-t-xl bg-background p-0 text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)] max-md:mx-0 max-md:mb-0 max-md:mt-auto md:w-[calc(100%-2rem)] md:max-w-lg md:rounded-xl [&:not([open])]:hidden"
    >
      <header className="border-b border-border px-5 pt-4 pb-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-tint text-brand-on-tint">
            <TagIcon />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="deals-title" className="text-lg leading-tight font-bold text-text-emphasis">
              Deals &amp; events
            </h2>
            <p className="text-[13px] text-text-muted">Offers, coupons and what’s on at Greenfield this week</p>
          </div>
          <IconButton ref={closeRef} label="Close" onClick={onClose} className="-mt-1 -mr-2">
            <CloseIcon />
          </IconButton>
        </div>
        <div role="radiogroup" aria-label="Show" className="mt-3 flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'h-9 shrink-0 rounded-full px-4 text-[14px] font-medium transition-colors',
                filter === f.id ? 'bg-brand-primary text-brand-on-primary' : 'bg-surface-2 text-text-secondary hover:bg-border',
              )}
            >
              {f.label} <span className="opacity-70">{count(f.id)}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {checkin ? <CheckinNote result={checkin} /> : null}

        {showFeatured ? (
          <Section title="Featured stores">
            <ul className="grid gap-2 sm:grid-cols-2">
              {featured.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => go(s)}
                    className="flex h-full w-full flex-col gap-1 rounded-lg border border-brand-primary/15 bg-brand-tint/40 p-3 text-left transition-colors hover:bg-brand-tint/60"
                  >
                    <span className="flex items-center gap-2">
                      <GroupDot group={s.group} />
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-text-emphasis">{s.displayName}</span>
                      <SponsoredTag />
                    </span>
                    <span className="text-[13px] text-text-muted">{s.category}</span>
                    {promoFor(s.displayName)?.promo && activeAt(promoFor(s.displayName)!.promo!, now) ? <span className="text-[13px] text-brand-on-tint">{promoFor(s.displayName)?.promo?.text}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {kinds.map((k) => {
          const items = section(k)
          if (items.length === 0) return filter === 'all' ? null : <p key={k} className="px-2 py-8 text-center text-[15px] text-text-muted">Nothing on right now. Check back soon.</p>
          return (
            <Section key={k} title={SECTION_TITLE[k]}>
              <ul className={cn(k === 'coupon' ? 'grid gap-2' : 'divide-y divide-border')}>
                {items.map((r) => (
                  <li key={r.listing.id}>
                    {k === 'coupon' ? <CouponCard row={r} now={now} onGo={go} redeemed={r.store.displayName === redeemedStore} /> : <ListingRow row={r} today={today} now={now} onGo={go} />}
                  </li>
                ))}
              </ul>
            </Section>
          )
        })}

        <p className="mt-4 px-2 text-[12px] leading-snug text-text-muted">
          <strong className="font-semibold">Sponsored</strong> stores pay to be featured. Offers and coupons are set by each store and may change.
        </p>
      </div>
    </dialog>
  )
}

function Section({ title, children }: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <section className="mt-3">
      <h3 className="mb-1.5 px-2 text-[11px] font-semibold tracking-eyebrow text-text-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

/** "Today", "Tmrw", or the weekday, for an event's date block. */
function eventDayLabel(day: number, today: number): string {
  if (day === today) return 'Today'
  if (day === (today + 1) % 7) return 'Tmrw'
  return DAYS[day]
}

/** An event or offer: a date block (events) or the store's dot, the title, the store, and when. */
function ListingRow({ row, today, now, onGo }: Readonly<{ row: Row; today: number; now: Date; onGo: (s: Store) => void }>) {
  const { listing: l, store, closedText } = row
  const isEvent = l.kind === 'event' && l.day !== undefined
  const dayLabel = isEvent ? eventDayLabel(l.day!, today) : ''
  return (
    <button type="button" onClick={() => onGo(store)} className={cn('flex w-full items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-surface-2', closedText && 'opacity-60')}>
      {isEvent ? (
        <span className="grid w-12 shrink-0 rounded-md bg-surface-2 py-1 text-center leading-tight">
          <span className="text-[11px] font-semibold text-brand-primary uppercase">{dayLabel}</span>
          <span className="text-[13px] font-semibold text-text-emphasis">{l.time ? formatTime(l.time) : ''}</span>
        </span>
      ) : (
        <span className="grid w-12 shrink-0 place-items-center">
          <GroupDot group={store.group} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-text-emphasis">{l.title}</span>
        <span className="block truncate text-[13px] text-text-secondary">
          {store.displayName}
          {windowLabel(l, now) ? ` · ${windowLabel(l, now)}` : ''}
        </span>
        {l.detail ? <span className="block text-[13px] text-text-muted">{l.detail}</span> : null}
        {closedText ? <span className="block text-[12px] font-medium text-text-muted">Closed now · {closedText}</span> : null}
      </span>
      <NextIcon className="shrink-0 text-text-muted" />
    </button>
  )
}

/** A coupon looks like one: a ticket with a dashed tear line, the code to show at the till, and directions. */
function CouponCard({ row, now, onGo, redeemed }: Readonly<{ row: Row; now: Date; onGo: (s: Store) => void; redeemed: boolean }>) {
  const { listing: l, store, closedText } = row
  return (
    <div className={cn('flex overflow-hidden rounded-lg border border-border', closedText && 'opacity-60')}>
      <div className="min-w-0 flex-1 p-3">
        <p className="text-[15px] font-semibold text-text-emphasis">{l.title}</p>
        <p className="truncate text-[13px] text-text-secondary">
          {store.displayName}
          {windowLabel(l, now) ? ` · ${windowLabel(l, now)}` : ''}
        </p>
        {l.detail ? <p className="text-[12px] text-text-muted">{l.detail}</p> : null}
        {closedText ? <p className="text-[12px] font-medium text-text-muted">Closed now · {closedText}</p> : null}
        <button type="button" onClick={() => onGo(store)} className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-primary">
          Directions <NextIcon size={14} />
        </button>
      </div>
      {redeemed ? (
        <div className="flex w-28 shrink-0 flex-col items-center justify-center gap-1 border-l-2 border-dashed border-border bg-brand-tint px-2 text-center" data-testid="coupon-redeemed">
          <span className="text-[14px] font-bold text-brand-on-tint">Redeemed</span>
          <span className="text-[10px] leading-tight text-text-muted">Checked in at the till today</span>
        </div>
      ) : (
        <div className="flex w-28 shrink-0 flex-col items-center justify-center gap-1 border-l-2 border-dashed border-border bg-surface-2 px-2 text-center">
          <span className="text-[10px] font-semibold tracking-eyebrow text-text-muted uppercase">Code</span>
          <span className="font-mono text-[14px] font-bold tracking-wide break-all text-text-emphasis select-all">{l.code}</span>
          <span className="text-[10px] leading-tight text-text-muted">Show at the till</span>
        </div>
      )}
    </div>
  )
}

const CHECKIN_TEXT = {
  redeemed: (r: Extract<CheckinResult, { kind: 'redeemed' }>) => `Checked in at ${r.store}. Any coupon there is marked redeemed.`,
  already: () => 'You already checked in today. One check-in per device per day.',
  invalid: () => 'That check-in code was not recognised.',
  unavailable: () => 'Check-in is unavailable right now. Try again in a moment.',
} as const

/** The outcome of scanning a till code. */
function CheckinNote({ result }: Readonly<{ result: CheckinResult }>) {
  const text = result.kind === 'redeemed' ? CHECKIN_TEXT.redeemed(result) : CHECKIN_TEXT[result.kind]()
  return (
    <p role="status" className={cn('mx-2 mt-2 rounded-md px-3 py-2 text-[13px]', result.kind === 'redeemed' ? 'bg-brand-tint text-brand-on-tint' : 'bg-surface-2 text-text-secondary')}>
      {text}
    </p>
  )
}
