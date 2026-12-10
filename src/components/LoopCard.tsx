import type { Loop } from '../lib/loop'
import { formatWalk } from '../lib/steps'
import { useWalkSpeed } from '../lib/settings'
import { Button, WalkIcon } from '../ui'

type Props = { loop: Loop; endLabel?: string; onStart: () => void }

/** "Just browsing": a suggested walk past the quiet shops, started as an ordinary trip. */
export function LoopCard({ loop, endLabel, onStart }: Readonly<Props>) {
  const walkSpeed = useWalkSpeed()
  if (loop.stops.length < 2) {
    return (
      <section aria-labelledby="loop-title" className="mx-2 mb-3 rounded-lg border border-border bg-surface-2/60 p-3">
        <h3 id="loop-title" className="text-[15px] font-semibold text-text-emphasis">
          No loop available right now
        </h3>
        <p className="mt-0.5 text-[13px] leading-snug text-text-secondary">The local shops nearby are closed. Try again later, or browse the list below.</p>
      </section>
    )
  }
  const n = loop.stops.length
  return (
    <section aria-labelledby="loop-title" className="mx-2 mb-3 rounded-lg border border-brand-primary/20 bg-brand-tint/40 p-3">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-brand-primary">
          <WalkIcon />
        </span>
        <div className="min-w-0 flex-1">
          <h3 id="loop-title" className="text-[15px] font-semibold text-text-emphasis">
            A {formatWalk(loop.walkM, walkSpeed)} loop past {n} local shops
          </h3>
          <p className="mt-0.5 text-[13px] leading-snug text-text-secondary">
            {loop.stops.map((s) => s.displayName).join(' → ')}
            {endLabel ? ` → back to ${endLabel}` : ''}
          </p>
        </div>
      </div>
      <Button className="mt-2.5 w-full" onClick={onStart}>
        Start the loop
      </Button>
    </section>
  )
}
