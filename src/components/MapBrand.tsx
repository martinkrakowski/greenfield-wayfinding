import { useEffect, useState } from 'react'
import { TagIcon, cn } from '../ui'

/** Time after mount before the brand card fades in: after the map has settled and the first camera
 *  move has begun (MapLayer waits 750 ms), so it doesn't compete with the loading animation. */
const BRAND_DELAY_MS = 900

/**
 * The venue name in the map's top-right corner (opens About), with "Deals & events" to its left.
 * Both fade in once the map settles.
 */
export function MapBrand({ name, onOpen, onOpenDeals, dealsCount = 0 }: Readonly<{ name: string; onOpen: () => void; onOpenDeals?: () => void; dealsCount?: number }>) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShown(true), BRAND_DELAY_MS)
    return () => clearTimeout(t)
  }, [])
  const brand = (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`About ${name}`}
      aria-haspopup="dialog"
      tabIndex={shown ? 0 : -1}
      className={cn(
        'flex items-center gap-2.5 rounded-xl bg-background/90 py-2.5 pr-4 pl-2.5 shadow-md backdrop-blur-sm transition-[opacity,transform,box-shadow] duration-500 ease-default hover:shadow-lg',
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-1 opacity-0',
      )}
    >
      <img src="/favicon.svg" alt="" className="size-7" />
      <span className="text-[15px] font-bold tracking-tight text-text-emphasis">{name}</span>
    </button>
  )

  const fade = cn('transition-[opacity,transform,box-shadow] duration-500 ease-default', shown ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-1 opacity-0')
  return (
    <div className="absolute top-4 right-4 z-10 flex items-stretch gap-2">
      {onOpenDeals ? (
        <button
          type="button"
          onClick={onOpenDeals}
          aria-label={`Deals and events, ${dealsCount} on now`}
          aria-haspopup="dialog"
          tabIndex={shown ? 0 : -1}
          className={cn('relative flex items-center gap-2 rounded-xl bg-background/90 px-3 text-brand-primary shadow-md backdrop-blur-sm hover:shadow-lg', fade)}
        >
          <TagIcon />
          <span className="text-[15px] font-semibold max-sm:sr-only">Deals</span>
          {dealsCount > 0 ? (
            <span aria-hidden="true" className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-primary px-1 text-[11px] font-bold text-brand-on-primary">
              {dealsCount}
            </span>
          ) : null}
        </button>
      ) : null}
      {brand}
    </div>
  )
}
