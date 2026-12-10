import { activeAt, promoFor, windowLabel } from '../config/promotions'

/** The ad disclosure on a paid placement. */
export function SponsoredTag() {
  return <span className="shrink-0 rounded-sm bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">Sponsored</span>
}

/** A store's current offer or event, one line, or nothing. */
export function PromoLine({ storeName, now }: Readonly<{ storeName: string; now: Date }>) {
  const promo = promoFor(storeName)?.promo
  if (!promo || !activeAt(promo, now)) return null
  // An event's text already names its day, so only offers get the generated window.
  const when = promo.kind === 'offer' ? windowLabel(promo, now) : ''
  return (
    <span className="block truncate text-[13px] text-brand-on-tint">
      {promo.kind === 'event' ? 'Event: ' : 'Offer: '}
      {promo.text}
      {when ? ` · ${when}` : ''}
    </span>
  )
}
