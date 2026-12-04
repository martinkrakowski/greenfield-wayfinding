import { useEffect, useRef } from 'react'
import type { Step, StepKind } from '../lib/steps'
import { formatDistance, formatWalk } from '../lib/steps'
import type { Store } from '../lib/stores'
import { venue } from '../config/venue'
import { BackIcon, Button, CarIcon, FlagIcon, IconButton, NextIcon, StraightIcon, SwitchRow, TurnLeftIcon, TurnRightIcon, UTurnIcon, cn } from '../ui'

type Props = {
  store: Store
  entranceLabel: string
  steps: Step[]
  totalDistance: number
  activeStep: number | null
  accessible: boolean
  routeError?: string
  onAccessibleChange: (v: boolean) => void
  onStepChange: (i: number | null) => void
  onClose: () => void
  nearby: Store[]
  onSelectNearby: (s: Store) => void
}

export function RoutePanel(p: Props) {
  const { store, steps, activeStep } = p
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    if (activeStep === null) return
    listRef.current?.querySelector<HTMLElement>(`[data-step="${activeStep}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [activeStep])

  // Arrow keys step through directions on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (activeStep === null || (e.target as HTMLElement).tagName === 'INPUT') return
      if (e.key === 'ArrowRight') p.onStepChange(Math.min(steps.length - 1, activeStep + 1))
      if (e.key === 'ArrowLeft') p.onStepChange(Math.max(0, activeStep - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeStep, steps.length, p])

  const arrived = activeStep !== null && activeStep === steps.length - 1

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header: destination + summary */}
      <div className="flex items-start gap-2 px-4">
        <IconButton label="Back to directory" onClick={p.onClose} className="-ml-2">
          <BackIcon />
        </IconButton>
        <div className="min-w-0 flex-1 pt-1.5">
          <h2 className="truncate text-lg leading-tight font-bold text-text-emphasis">{store.displayName}</h2>
          <p className="text-[13px] text-text-muted">{store.category}</p>
        </div>
      </div>

      {p.routeError ? (
        <div role="alert" className="mx-4 mt-3 rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{p.routeError}</div>
      ) : activeStep !== null ? null : (
        <div className="mx-4 mt-3 flex items-center gap-4 rounded-lg bg-brand-tint px-4 py-3 text-brand-on-tint">
          <div>
            <div className="text-2xl leading-none font-bold">{formatWalk(p.totalDistance, venue.walkingSpeed)}</div>
            <div className="mt-1 text-[13px]">walk · {formatDistance(p.totalDistance)}</div>
          </div>
          <div className="min-w-0 flex-1 border-l border-brand-on-tint/20 pl-4 text-[13px] leading-snug">
            From <span className="font-semibold">{p.entranceLabel}</span>
            <br />
            {steps.length - 1} steps
          </div>
        </div>
      )}

      {activeStep !== null ? null : (
      <div className="mx-4 mt-3">
        <SwitchRow label="Step-free route" checked={p.accessible} onToggle={() => p.onAccessibleChange(!p.accessible)}>
          Avoids stairs and escalators
        </SwitchRow>
      </div>
      )}

      {/* Steps */}
      <ol ref={listRef} className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2" aria-label="Directions">
        {steps.map((s, i) => (
          <li key={i} data-step={i}>
            <button
              type="button"
              onClick={() => p.onStepChange(i)}
              aria-current={activeStep === i ? 'step' : undefined}
              className={cn(
                'flex w-full items-start gap-3 rounded-md px-2 py-2.5 text-left transition-colors',
                activeStep === i ? 'bg-brand-tint' : 'hover:bg-surface-2',
              )}
            >
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', activeStep === i ? 'bg-brand-primary text-brand-on-primary' : 'bg-surface-2 text-text-secondary')}>
                <StepGlyph kind={s.kind} />
              </span>
              <span className="min-w-0 flex-1 pt-0.5">
                {s.distance > 0 ? <span className="block text-[13px] text-text-muted">Walk {formatDistance(s.distance)}, then</span> : null}
                <span className="block text-[15px] leading-snug font-semibold text-text-primary">{s.text}</span>
              </span>
            </button>
          </li>
        ))}
        {arrived && p.nearby.length > 0 ? (
          <li className="mt-3 rounded-lg border border-border p-3">
            <p className="text-[13px] font-semibold text-text-secondary">Also nearby</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {p.nearby.map((n) => (
                <button key={n.id} type="button" onClick={() => p.onSelectNearby(n)} className="h-9 rounded-full border border-border bg-background px-3 text-sm text-text-primary hover:border-border-hover">
                  {n.displayName}
                </button>
              ))}
            </div>
          </li>
        ) : null}
      </ol>

      {/* Step controls */}
      {!p.routeError ? (
        <div className="flex items-center gap-2 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {activeStep === null ? (
            <Button size="lg" className="flex-1" onClick={() => p.onStepChange(0)}>
              Start directions
            </Button>
          ) : (
            <>
              <Button variant="secondary" size="lg" aria-label="Previous step" disabled={activeStep === 0} onClick={() => p.onStepChange(activeStep - 1)} className="px-4">
                <BackIcon />
              </Button>
              <div className="flex-1 text-center text-sm text-text-muted" aria-live="polite">
                Step {activeStep + 1} of {steps.length}
              </div>
              {arrived ? (
                <Button size="lg" onClick={p.onClose}>Done</Button>
              ) : (
                <Button size="lg" aria-label="Next step" onClick={() => p.onStepChange(activeStep + 1)} className="px-5">
                  Next <NextIcon />
                </Button>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}

function StepGlyph({ kind }: { kind: StepKind }) {
  switch (kind) {
    case 'start': return <CarIcon size={18} />
    case 'left': return <TurnLeftIcon size={18} />
    case 'right': return <TurnRightIcon size={18} />
    case 'back': return <UTurnIcon size={18} />
    case 'arrive': return <FlagIcon size={18} />
    default: return <StraightIcon size={18} />
  }
}
