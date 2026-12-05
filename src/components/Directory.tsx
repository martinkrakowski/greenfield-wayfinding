import { useMemo, useState } from 'react'
import type { CategoryGroup, Store } from '../lib/stores'
import { searchStores } from '../lib/stores'
import { CloseIcon, EmptyNote, Eyebrow, HistoryIcon, SearchIcon, cn } from '../ui'

const GROUPS: (CategoryGroup | 'All')[] = ['All', 'Shopping', 'Food', 'Services']

const GROUP_STYLE: Record<CategoryGroup, string> = {
  Food: 'bg-cat-food/12 text-cat-food',
  Shopping: 'bg-cat-shopping/12 text-cat-shopping',
  Services: 'bg-cat-services/12 text-cat-services',
}

type Props = {
  stores: Store[]
  onSelect: (store: Store) => void
  onSearchFocus?: () => void
  /** Places visited earlier this visit, newest first. */
  recent?: Store[]
  onClearRecent?: () => void
}

/** Search + category chips + A–Z list. The list is the map's own tenant data. */
export function Directory({ stores, onSelect, onSearchFocus, recent = [], onClearRecent }: Readonly<Props>) {
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<CategoryGroup | 'All'>('All')

  const results = useMemo(() => {
    const matched = searchStores(stores, query)
    return group === 'All' ? matched : matched.filter((s) => s.group === group)
  }, [stores, query, group])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pt-1">
        <label className="relative block">
          <span className="sr-only">Search stores</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={onSearchFocus}
            placeholder="Search stores, food, services…"
            autoComplete="off"
            enterKeyHint="search"
            className="h-12 w-full rounded-md border border-border-control bg-background pr-11 pl-11 text-base text-text-primary placeholder:text-text-muted focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/25 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-md text-text-muted hover:text-text-emphasis">
              <CloseIcon size={18} />
            </button>
          ) : null}
        </label>

        <div role="radiogroup" aria-label="Filter by category" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={group === g}
              onClick={() => setGroup(g)}
              className={cn(
                'h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors',
                group === g ? 'border-brand-primary bg-brand-primary text-brand-on-primary' : 'border-border bg-background text-text-secondary hover:border-border-hover',
              )}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4" aria-live="polite">
        {!query && group === 'All' && recent.length > 0 ? (
          <section aria-labelledby="recent-title" className="mb-2 border-b border-border pb-2">
            <div className="flex items-center justify-between px-2 pt-2 pb-1">
              <Eyebrow as="h2">
                <span id="recent-title">Visited today</span>
              </Eyebrow>
              {onClearRecent ? (
                <button type="button" onClick={onClearRecent} className="h-8 rounded-md px-2 text-[13px] font-medium text-text-muted hover:text-text-emphasis">
                  Clear
                </button>
              ) : null}
            </div>
            <ul>
              {recent.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => onSelect(s)} className="flex min-h-12 w-full items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface-2">
                    <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-text-secondary">
                      <HistoryIcon size={16} />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-text-primary">{s.displayName}</span>
                    <span className="shrink-0 text-[13px] text-text-muted">{s.category}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <Eyebrow as="h2" className="px-2 pt-2 pb-1">
          {query ? `${results.length} result${results.length === 1 ? '' : 's'}` : `${results.length} places · A–Z`}
        </Eyebrow>
        {results.length === 0 ? (
          <EmptyNote title="No matches" message={`Nothing matches “${query}”. Try a category like “food” or “fashion”.`}>
            <button type="button" className="mt-3 text-sm font-semibold text-brand-primary" onClick={() => { setQuery(''); setGroup('All') }}>
              Show all stores
            </button>
          </EmptyNote>
        ) : (
          <ul>
            {results.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onSelect(s)} className="flex min-h-14 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-surface-2 active:bg-surface-2">
                  <span aria-hidden="true" className={cn('grid size-10 shrink-0 place-items-center rounded-md text-sm font-bold', GROUP_STYLE[s.group])}>
                    {monogram(s.displayName)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-text-primary">{s.displayName}</span>
                    <span className="block truncate text-[13px] text-text-muted">{s.category}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function monogram(name: string) {
  const words = name.replace(/^the\s+/i, '').split(/\s+/).filter(Boolean)
  return (words[0]?.[0] ?? '?').toUpperCase() + (words[1]?.[0] ?? '').toUpperCase()
}
