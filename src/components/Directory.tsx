import { useMemo, useState, type ReactNode } from 'react'
import type { CategoryGroup, Store } from '../lib/stores'
import { itemOnlyMatch, searchStores } from '../lib/stores'
import { openStatus } from '../lib/hours'
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, EmptyNote, HistoryIcon, Button, IconButton, SearchIcon, WalkIcon, cn } from '../ui'
import { EntrancePicker } from './EntrancePicker'
import { GroupDot } from './GroupDot'
import { LevelChip } from './LevelChip'
import { PromoLine, SponsoredTag } from './Promo'
import type { Intent, IntentId } from '../config/intents'
import { IntentChips } from './IntentChips'
import { directorySponsor, discoverStores } from '../lib/discover'
import { noteSource } from '../lib/metrics'
import { useMeasure } from '../lib/useMeasure'

const GROUPS: (CategoryGroup | 'All')[] = ['All', 'Shopping', 'Food', 'Services']

type Props = {
  /** The venue's name, from the map source: the search field names it. */
  venueName: string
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
  /** An active trip with nothing selected: where it stands, with Resume and End trip. */
  tripResume?: { index: number; total: number; next?: string; onResume: () => void; onEnd: () => void }
  /** Walking distance in metres from where the visitor is to a store; Discover cards show it as minutes. */
  distanceOf?: (s: Store) => number
  /** The walking time to a store for display, from the walk the visitor can take. */
  walkLabelOf?: (s: Store) => string | undefined
}

/** Search-first directory: search row, category chips, "N places · from X", then the A–Z list. */
export function Directory({ venueName, stores, onSelect, onSearchFocus, shoppedCount = 0, onOpenShopped, tripsCount = 0, onOpenTrips, onOpenPlanner, parkedId, onParkedChange, collapsed = false, onToggleCollapsed, banner, now, hoursOn = true, footer, intent, onIntentChange, loopCard, tripResume, distanceOf, walkLabelOf }: Readonly<Props>) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<CategoryGroup | 'All'>('All')

  const results = useMemo(() => {
    const matched = searchStores(stores, query)
    return group === 'All' ? matched : matched.filter((s) => s.group === group)
  }, [stores, query, group])

  const ctx = useMemo(() => ({ query, group, hoursOn, now }), [query, group, hoursOn, now])
  // The measurement holdout sees no Discover strip.
  const { nudged, track } = useMeasure()
  // The paid slot picks first; Discover and the A–Z list below then leave that store out, so each appears once.
  // (Sponsored stores are quiet ones, so skipping Discover's stores instead would leave the slot empty.)
  const sponsor = useMemo(() => directorySponsor(stores, ctx)?.store, [stores, ctx])
  const discover = useMemo(
    () => (nudged ? discoverStores(stores, ctx, intent, distanceOf).filter((s) => s.id !== sponsor?.id) : []),
    [nudged, stores, ctx, intent, distanceOf, sponsor],
  )
  const listed = useMemo(() => (sponsor ? results.filter((s) => s.id !== sponsor.id) : results), [results, sponsor])
  // Each surface names itself before the selection, so the arrival can say where it came from.
  const fromDiscover = (s: Store) => {
    track({ type: 'discover_tap' })
    noteSource('discover')
    onSelect(s)
  }
  const fromSponsored = (s: Store) => {
    noteSource('sponsored')
    onSelect(s)
  }
  const fromList = (s: Store) => {
    noteSource('search')
    onSelect(s)
  }

  const count = results.length === 1 ? '1 place' : `${results.length} places`

  const showAll = () => {
    setQuery('')
    setGroup('All')
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 px-4 pt-1 pb-1">
        <SearchField venueName={venueName} query={query} onChange={setQuery} onFocus={onSearchFocus} />
        {onOpenPlanner ? (
          <IconButton label="Plan my trip" onClick={onOpenPlanner} className="text-xl text-brand-primary hover:text-brand-primary">
            <span aria-hidden="true">✨</span>
          </IconButton>
        ) : null}
        {onOpenShopped ? <CountButton label="Where I’ve shopped" count={shoppedCount} onClick={onOpenShopped} icon={<HistoryIcon />} /> : null}
        {onOpenTrips ? <CountButton label="My planned trips" count={tripsCount} onClick={onOpenTrips} icon={<WalkIcon />} /> : null}
        {onToggleCollapsed ? <CollapseButton collapsed={collapsed} onToggle={onToggleCollapsed} /> : null}
      </div>

      {collapsed ? null : (
        <>
          {banner}
          {tripResume ? (
            <div className="mx-4 mt-2 flex items-center gap-2 rounded-md bg-brand-tint px-3 py-2 text-[13px] font-medium text-brand-on-tint">
              <span className="min-w-0 flex-1">
                Stop {tripResume.index} of {tripResume.total}
                {tripResume.next ? <> · {tripResume.next}</> : null}
              </span>
              <Button onClick={tripResume.onResume}>Resume trip</Button>
              <Button variant="secondary" onClick={tripResume.onEnd}>End trip</Button>
            </div>
          ) : null}
          <CategoryChips group={group} onChange={setGroup} />

          <div className="mt-1 flex items-center justify-between gap-2 pr-2 pl-4">
            <h2 className="text-[15px] text-text-muted" aria-live="polite">
              {count}
            </h2>
            <EntrancePicker value={parkedId} onChange={onParkedChange} />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
            {results.length === 0 ? (
              <EmptyNote title="No matches" message={`Nothing matches “${query}”. Try a store, a category like “food”, or something you need, like “toys”.`}>
                <button type="button" className="mt-3 text-sm font-semibold text-brand-primary" onClick={showAll}>
                  Show all stores
                </button>
              </EmptyNote>
            ) : (
              <>
                <ListTop query={query} intent={intent} onIntentChange={onIntentChange} loopCard={loopCard} discover={discover} walkLabelOf={walkLabelOf} sponsor={sponsor} now={now} onDiscover={fromDiscover} onSponsored={fromSponsored} />
                <ul className="space-y-0.5">
                  {listed.map((s) => (
                    <li key={s.id}>
                      <StoreRow store={s} item={query ? itemOnlyMatch(s, query) : undefined} closed={hoursOn && !openStatus(s, now).open} onSelect={fromList} />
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

function SearchField({ venueName, query, onChange, onFocus }: Readonly<{ venueName: string; query: string; onChange: (q: string) => void; onFocus?: () => void }>) {
  return (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">Search {venueName}</span>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-muted" />
      <input
        type="search"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        placeholder={`Search ${venueName}`}
        autoComplete="off"
        enterKeyHint="search"
        className="h-12 w-full rounded-full bg-surface-2 pr-11 pl-11 text-base text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-brand-primary/40 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {query ? (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-full text-text-muted hover:text-text-emphasis">
          <CloseIcon size={18} />
        </button>
      ) : null}
    </label>
  )
}

/** A toolbar icon with a small count badge ("Where I've shopped", "My planned trips"). */
function CountButton({ label, count, icon, onClick }: Readonly<{ label: string; count: number; icon: ReactNode; onClick: () => void }>) {
  return (
    <div className="relative shrink-0">
      <IconButton label={label} onClick={onClick}>
        {icon}
      </IconButton>
      {count > 0 ? (
        <span aria-hidden="true" className="pointer-events-none absolute top-1 right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-brand-primary px-1 text-[10px] leading-none font-bold text-brand-on-primary">
          {count}
        </span>
      ) : null}
    </div>
  )
}

function CollapseButton({ collapsed, onToggle }: Readonly<{ collapsed: boolean; onToggle: () => void }>) {
  return (
    <IconButton label={collapsed ? 'Expand panel' : 'Collapse panel'} aria-expanded={!collapsed} onClick={onToggle}>
      {collapsed ? <ChevronDownIcon /> : <ChevronUpIcon />}
    </IconButton>
  )
}

function CategoryChips({ group, onChange }: Readonly<{ group: CategoryGroup | 'All'; onChange: (g: CategoryGroup | 'All') => void }>) {
  return (
    <div role="radiogroup" aria-label="Filter by category" className="mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {GROUPS.map((g) => (
        <button
          key={g}
          type="button"
          role="radio"
          aria-checked={group === g}
          onClick={() => onChange(g)}
          className={cn(
            'h-10 shrink-0 rounded-full px-5 text-[15px] font-medium transition-colors',
            group === g ? 'bg-brand-primary text-brand-on-primary' : 'bg-surface-2 text-text-secondary hover:bg-border',
          )}
        >
          {g}
        </button>
      ))}
    </div>
  )
}

type ListTopProps = {
  query: string
  intent?: Intent
  onIntentChange?: (id: IntentId | undefined) => void
  loopCard?: ReactNode
  discover: Store[]
  walkLabelOf?: (s: Store) => string | undefined
  sponsor?: Store
  now: Date
  onDiscover: (s: Store) => void
  onSponsored: (s: Store) => void
}

/** Above the A–Z list, when not searching: the intent chips, the browsing loop, Discover, then the sponsored slot. */
function ListTop({ query, intent, onIntentChange, loopCard, discover, walkLabelOf, sponsor, now, onDiscover, onSponsored }: Readonly<ListTopProps>) {
  const browsing = !query && intent?.id === 'browse'
  return (
    <>
      {!query && onIntentChange ? <IntentChips intent={intent} onChange={onIntentChange} /> : null}
      {browsing && loopCard ? loopCard : null}
      {discover.length > 0 ? <DiscoverStrip stores={discover} hint={intent?.discoverHint} walkLabelOf={walkLabelOf} now={now} onSelect={onDiscover} /> : null}
      {sponsor ? <SponsoredRow store={sponsor} now={now} onSelect={onSponsored} /> : null}
    </>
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
      <LevelChip levelId={store.levelId} />
      {closed ? (
        <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-medium text-text-muted">Closed</span>
      ) : (
        <span className="max-w-[40%] shrink-0 truncate text-sm text-text-muted">{store.category}</span>
      )}
    </button>
  )
}

/** The paid slot above the A–Z list: a subtle tint, a Sponsored tag and the tenant's current promo. */
function SponsoredRow({ store, now, onSelect }: Readonly<{ store: Store; now: Date; onSelect: (s: Store) => void }>) {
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
        <PromoLine storeId={store.id} now={now} />
      </span>
      <LevelChip levelId={store.levelId} />
      <span className="max-w-[35%] shrink-0 truncate text-sm text-text-muted">{store.category}</span>
    </button>
  )
}

/**
 * "Discover": a swipeable strip of quieter local shops above the list. It is the app's main lever on
 * the mall's problem (traffic piling up at the anchors), so it sits where every visitor starts.
 * Shoppers see "local shops", never "low traffic".
 */
function DiscoverStrip({ stores, hint, walkLabelOf, now, onSelect }: Readonly<{ stores: Store[]; hint?: string; walkLabelOf?: (s: Store) => string | undefined; now: Date; onSelect: (s: Store) => void }>) {
  const [why, setWhy] = useState(false)
  return (
    <section aria-labelledby="discover-title" className="mb-2">
      <div className="flex items-baseline justify-between px-2 pt-1">
        <h3 id="discover-title" className="text-[11px] font-semibold tracking-eyebrow text-text-muted uppercase">
          Suggested by Greenfield
        </h3>
        <span className="flex min-w-0 items-center gap-1">
          <span className="truncate text-[12px] text-text-muted">{hint || 'Local shops worth the walk'}</span>
          <button
            type="button"
            aria-label="Why these shops?"
            aria-expanded={why}
            aria-controls="discover-why"
            onClick={() => setWhy((v) => !v)}
            className="grid size-6 shrink-0 place-items-center rounded-full border border-border-control text-[12px] font-semibold text-text-secondary hover:bg-surface-2"
          >
            i
          </button>
        </span>
      </div>
      {why ? (
        <p id="discover-why" className="px-2 pt-1 text-[12px] text-text-muted">
          Greenfield highlights smaller local shops. Stores don’t pay to appear here.
        </p>
      ) : null}
      <ul className="mt-1.5 flex snap-x gap-2 overflow-x-auto px-2 pb-1 [scrollbar-width:none]">
        {stores.map((s) => (
          <li key={s.id} className="snap-start">
            <button
              type="button"
              onClick={() => {
                onSelect(s)
              }}
              className="flex h-full w-40 flex-col gap-0.5 rounded-lg border border-border bg-surface-2/60 p-2.5 text-left transition-colors hover:border-brand-primary/30 hover:bg-brand-tint/40"
            >
              <span className="flex items-center gap-2">
                <GroupDot group={s.group} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-text-emphasis">{s.displayName}</span>
                <LevelChip levelId={s.levelId} />
              </span>
              <span className="truncate text-[12px] text-text-muted">
                {s.category}
                {walkLabelOf?.(s) ? ` · ${walkLabelOf(s)} walk` : ''}
              </span>
              <PromoLine storeId={s.id} now={now} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
