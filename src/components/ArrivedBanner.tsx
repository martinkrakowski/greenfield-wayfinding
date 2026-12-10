import type { Store } from '../lib/stores'
import { CarIcon, PinIcon } from '../ui'

export function ArrivedBanner({ store, onBackToCar, backText = 'Back to my car' }: Readonly<{ store: Store; onBackToCar?: () => void; backText?: string }>) {
  return (
    <div className="mx-4 mt-2 flex items-center gap-2 rounded-lg bg-brand-tint px-3 py-2 text-[15px] text-brand-on-tint">
      <PinIcon size={16} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate">
        You’re at <span className="font-bold">{store.displayName}</span>
      </span>
      {onBackToCar ? (
        <button type="button" onClick={onBackToCar} className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-background px-3 text-sm font-semibold text-brand-primary shadow-sm">
          <CarIcon size={14} /> {backText}
        </button>
      ) : null}
    </div>
  )
}
