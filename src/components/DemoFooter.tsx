import { clockLabel } from '../lib/hours'
import type { ClockSource } from '../lib/useNow'

/** Bottom of the main panel: says when the clock is not real time, and opens Demo settings. */
export function DemoFooter({ now, source, onOpen }: Readonly<{ now: Date; source: ClockSource; onOpen: () => void }>) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-[13px]">
      <span className="text-text-muted">
        {source === 'real' ? 'Real time' : 'Demo time'} · <span className="font-medium text-text-secondary">{clockLabel(now)}</span>
      </span>
      <button type="button" onClick={onOpen} aria-haspopup="dialog" className="flex h-9 items-center rounded-md px-2 font-semibold text-brand-primary hover:bg-surface-2">
        Demo settings
      </button>
    </div>
  )
}
