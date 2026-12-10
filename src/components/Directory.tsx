import { useMemo, useState, type ReactNode } from 'react'
import type { CategoryGroup, Store } from '../lib/stores'
import { itemOnlyMatch, searchStores } from '../lib/stores'
import { openStatus } from '../lib/hours'
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, EmptyNote, HistoryIcon, IconButton, SearchIcon, WalkIcon, cn } from '../ui'
import { EntrancePicker } from './EntrancePicker'
import { GroupDot } from './GroupDot'
import { PromoLine, SponsoredTag } from './Promo'
import { DIRECTORY_SPONSOR } from '../config/promotions'
import { trafficRank, trafficTier } from '../config/traffic'
import type { Intent, IntentId } from '../config/intents'
import { IntentChips } from './IntentChips'
import { countDiscoverTap } from '../lib/metrics'

const GROUPS: (CategoryGroup | 'All')[] = ['All', 'Shopping', 'Food', 'Services']

type Props = {
  stores: Store[]
  onSelect: (store: Store) => void
  onSearchFocus?: () => void
  /** How many places the visitor has arrived at this visit. */
  shoppedCount?: number
  onOpenShopped?: () => void
  /** How many accepted trips are kept on this device. */
  tripsCount?: number
  onOpenTrips?: () => void
  /** Opens "Plan my trip". */
  onOpenPlanner?: () => void
  parkedId: string
  onParkedChange: (id: string) => void
  /** Desktop only: the panel shrinks to the search row. */
  collapsed?: boolean
  onToggleCollapsed?: () => void
  /** "You're at {store}" strip, shown under the search row. */
  banner?: ReactNode
  /** Time used for opening hours. */
  now: Date
  /** Off (Demo settings): every store counts as open. */
  hoursOn?: boolean
  /** Pinned under the list: the demo-time badge and the Demo settings link. */
  footer?: ReactNode
  /** "What brings you in?": the visit's intent, which retargets Discover. */
  intent?: Intent
  onIntentChange?: (id: IntentId | undefined) => void
  /** Shown at the top of Discover when browsing: the suggested loop. */
  loopCard?: ReactNode
}

/** Search-first directory: search row, category chips, "N places · from X", then the A–Z list. */
export function Directory({ stores, onSelect, onSearchFocus, shoppedCount = 0, onOpenShopped, tripsCount = 0, onOpenTrips, onOpenPlanner, parkedId, onParkedChange, collapsed = false, onToggleCollapsed, banner, now, hoursOn = true, footer, intent, onIntentChange, loopCard }: Readonly<Props>) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<CategoryGroup | 'All'>('All')

  const results = useMemo(() => {
    const matched = searchStores(stores, query)
    return group === 'All' ? matched : matched.filter((s) => s.group === group)
  }, [stores, query, group])

  // The one sponsored slot: only on the unfiltered list (or its own category), and only while open.
  const sponsor = useMemo(() => {
    if (query) return undefined
    const s = stores.find((x) => x.displayName === DIRECTORY_SPONSOR)
    if (!s || (group !== 'All' && s.group !== group)) return undefined
    if (hoursOn && !openStatus(s.displayName, now).open) return undefined
    return s
  }, [stores, query, group, hoursOn, now])

  // Discover: the quiet tenants the mall wants to send people to, open now, in the current category.
  // With an intent it narrows to stores that fit the visit, quiet first then steady (never the
  // anchors). The order rotates daily so each gets its turn at the front of the strip.
  const discover = useMemo(() => {
    if (query || intent?.hideDiscover) return []
    const open = (s: Store) => (group === 'All' || s.group === group) && (!hoursOn || openStatus(s.displayName, now).open)
    const fits = intent?.fits
    const picked = fits
      ? stores.filter((s) => open(s) && fits(s) && trafficTier(s.displayName) !== 'high' && s.group !== 'Services')
      : stores.filter((s) => open(s) && trafficTier(s.displayName) === 'low')
    if (picked.length === 0) return []
    const shift = Math.floor(now.getTime() / 86_400_000) % picked.length
    const rotated = [...picked.slice(shift), ...picked.slice(0, shift)]
    return fits ? rotated.sort((a, b) => trafficRank(a.displayName) - trafficRank(b.displayName)) : rotated
  }, [stores, query, group, hoursOn, now, intent])

  const count = results.length === 1 ? '1 place' : `${results.length} places`

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 px-4 pt-1 pb-1">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Search Greenfield Mall</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={onSearchFocus}
            placeholder="Search Greenfield Mall"
            autoComplete="off"
            enterKeyHint="search"
            className="h-12 w-full rounded-full bg-surface-2 pr-11 pl-11 text-base text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-brand-primary/40 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-full text-text-muted hover:text-text-emphasis">
              <CloseIcon size={18} />
            </button>
          ) : null}
        </label>
        {onOpenPlanner ? (
          <IconButton label="Plan my trip" onClick={onOpenPlanner} className="text-xl text-brand-primary hover:text-brand-primary">
            <span aria-hidden="true">✨</span>
          </IconButton>
        ) : null}
        {onOpenShopped ? (
          <div className="relative shrink-0">
            <IconButton label="Where I’ve shopped" onClick={onOpenShopped}>
              <HistoryIcon />
            </IconButton>
            {shoppedCount > 0 ? (
              <span aria-hidden="true" className="pointer-events-none absolute top-1 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-primary px-1 text-[10px] leading-none font-bold text-brand-on-primary">
                {shoppedCount}
              </span>
            ) : null}
          </div>
        ) : null}
        {onOpenTrips ? (
          <div className="relative shrink-0">
            <IconButton label="My planned trips" onClick={onOpenTrips}>
              <WalkIcon />
            </IconButton>
            {tripsCount > 0 ? (
              <span aria-hidden="true" className="pointer-events-none absolute top-1 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-primary px-1 text-[10px] leading-none font-bold text-brand-on-primary">
                {tripsCount}
              </span>
            ) : null}
          </div>
        ) : null}
        {onToggleCollapsed ? (
          <IconButton label={collapsed ? 'Expand panel' : 'Collapse panel'} aria-expanded={!collapsed} onClick={onToggleCollapsed}>
            {collapsed ? <ChevronDownIcon /> : <ChevronUpIcon />}
          </IconButton>
        ) : null}
      </div>

      {collapsed ? null : (
        <>
          {banner}

          <div role="radiogroup" aria-label="Filter by category" className="mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={group === g}
                onClick={() => setGroup(g)}
                className={cn(
                  'h-10 shrink-0 rounded-full px-5 text-[15px] font-medium transition-colors',
                  group === g ? 'bg-brand-primary text-brand-on-primary' : 'bg-surface-2 text-text-secondary hover:bg-border',
                )}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="mt-1 flex items-center justify-between gap-2 pr-2 pl-4">
            <h2 className="text-[15px] text-text-muted" aria-live="polite">
              {count}
            </h2>
            <EntrancePicker value={parkedId} onChange={onParkedChange} />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
            {results.length === 0 ? (
              <EmptyNote title="No matches" message={`Nothing matches “${query}”. Try a store, a category like “food”, or something you need, like “toys”.`}>
                <button type="button" className="mt-3 text-sm font-semibold text-brand-primary" onClick={() => { setQuery(''); setGroup('All') }}>
                  Show all stores
                </button>
              </EmptyNote>
            ) : (
              <>
              {!query && onIntentChange ? <IntentChips intent={intent} onChange={onIntentChange} /> : null}
              {!query && loopCard && intent?.id === 'browse' ? loopCard : null}
              {discover.length > 0 ? <DiscoverStrip stores={discover} hint={intent?.discoverHint} onSelect={onSelect} /> : null}
              {sponsor ? <SponsoredRow store={sponsor} onSelect={onSelect} /> : null}
              <ul className="space-y-0.5">
                {results.map((s) => (
                  <li key={s.id}>
                    <StoreRow store={s} item={query ? itemOnlyMatch(s, query) : undefined} closed={hoursOn && !openStatus(s.displayName, now).open} onSelect={onSelect} />
                  </li>
                ))}
              </ul>
              </>
            )}
          </div>
          {footer}
        </>
      )}
    </div>
  )
}

/** One directory row. Shows "Sells …" when the store matched on an item, and "Closed" when it is. */
function StoreRow({ store, item, closed, onSelect }: Readonly<{ store: Store; item?: string; closed: boolean; onSelect: (s: Store) => void }>) {
  return (
    <button type="button" onClick={() => onSelect(store)} className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-surface-2 active:bg-surface-2">
      <GroupDot group={store.group} />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-base', closed ? 'text-text-secondary' : 'text-text-primary')}>{store.displayName}</span>
        {item ? <span className="block truncate text-[13px] text-brand-primary">Sells {item}</span> : null}
      </span>
      {closed ? (
        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-medium text-text-muted">Closed</span>
      ) : (
        <span className="max-w-[40%] shrink-0 truncate text-sm text-text-muted">{store.category}</span>
      )}
    </button>
  )
}

/** The paid slot above the A–Z list: a subtle tint, a Sponsored tag and the tenant's current promo. */
function SponsoredRow({ store, onSelect }: Readonly<{ store: Store; onSelect: (s: Store) => void }>) {
  return (
    <button
      type="button"
      onClick={() => onSelect(store)}
      className="mb-1 flex min-h-12 w-full items-center gap-3 rounded-md border border-brand-primary/15 bg-brand-tint/40 px-2 py-2 text-left transition-colors hover:bg-brand-tint/60"
    >
      <GroupDot group={store.group} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-base text-text-primary">{store.displayName}</span>
          <SponsoredTag />
        </span>
        <PromoLine storeName={store.displayName} />
      </span>
      <span className="max-w-[35%] shrink-0 truncate text-sm text-text-muted">{store.category}</span>
    </button>
  )
}

/**
 * "Discover": a swipeable strip of quieter local shops above the list. It is the app's main lever on
 * the mall's problem (traffic piling up at the anchors), so it sits where every visitor starts.
 * Shoppers see "local shops", never "low traffic".
 */
function DiscoverStrip({ stores, hint, onSelect }: Readonly<{ stores: Store[]; hint?: string; onSelect: (s: Store) => void }>) {
  return (
    <section aria-labelledby="discover-title" className="mb-2">
      <div className="flex items-baseline justify-between px-2 pt-1">
        <h3 id="discover-title" className="text-[11px] font-semibold tracking-eyebrow text-text-muted uppercase">
          Discover
        </h3>
        <span className="text-[12px] text-text-muted">{hint || 'Local shops worth the walk'}</span>
      </div>
      <ul className="mt-1.5 flex snap-x gap-2 overflow-x-auto px-2 pb-1 [scrollbar-width:none]">
        {stores.map((s) => (
          <li key={s.id} className="snap-start">
            <button
              type="button"
              onClick={() => {
                countDiscoverTap()
                onSelect(s)
              }}
              className="flex h-full w-40 flex-col gap-0.5 rounded-lg border border-border bg-surface-2/60 p-2.5 text-left transition-colors hover:border-brand-primary/30 hover:bg-brand-tint/40"
            >
              <span className="flex items-center gap-2">
                <GroupDot group={s.group} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-text-emphasis">{s.displayName}</span>
              </span>
              <span className="truncate text-[12px] text-text-muted">{s.category}</span>
              <PromoLine storeName={s.displayName} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
