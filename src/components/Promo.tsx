import { promoFor } from '../config/promotions'

/** The ad disclosure on a paid placement. */
export function SponsoredTag() {
  return <span className="shrink-0 rounded-sm bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">Sponsored</span>
}

/** A store's current offer or event, one line, or nothing. */
export function PromoLine({ storeName }: Readonly<{ storeName: string }>) {
  const promo = promoFor(storeName)?.promo
  if (!promo) return null
  return (
    <span className="block truncate text-[13px] text-brand-on-tint">
      {promo.kind === 'event' ? 'Event: ' : 'Offer: '}
      {promo.text}
    </span>
  )
}
