import { useEffect, useRef, type ReactNode } from 'react'
import type { Step, StepKind } from '../lib/steps'
import { formatDistance, formatWalk } from '../lib/steps'
import type { Store } from '../lib/stores'
import { useWalkSpeed } from '../lib/settings'
import { formatDetour } from '../lib/onTheWay'
import { GroupDot } from './GroupDot'
import { PlacementTag, PromoLine } from './Promo'
import type { PlacementBasis } from '../lib/placements'
import { LevelChip } from './LevelChip'
import { BackIcon, Button, CarIcon, ElevatorIcon, EscalatorIcon, FlagIcon, StairsIcon, IconButton, NextIcon, StraightIcon, SwitchRow, TurnLeftIcon, TurnRightIcon, UTurnIcon, WalkIcon, cn } from '../ui'

/** The closed-store prompt: when it opens, and open stores of the same kind to go to instead. */
export type ClosedGateInfo = {
  opensText: string
  onNavigateAnyway: () => void
  alternatives: { store: Store; placement?: PlacementBasis }[]
  onPickAlternative: (s: Store) => void
  /** On a trip, when this is the trip's pending stop: mark it skipped and go on. */
  onSkipStop?: () => void
}

type Props = {
  store: Store
  /** Time used for offers that run only in a window. */
  now: Date
  /** Where the route starts: the parking entrance, or the store the visitor arrived at. */
  originLabel: string
  fromParking: boolean
  steps: Step[]
  totalDistance: number
  /** Seconds spent on lifts and escalators, added to the walking time. */
  totalTransferS?: number
  /** The connectors the route takes, by name, when it changes level. */
  via?: readonly string[]
  activeStep: number | null
  accessible: boolean
  routeError?: string
  onAccessibleChange: (v: boolean) => void
  onStepChange: (i: number | null) => void
  onClose: () => void
  /** Tapped Done at the last step: the visitor is now at the destination. */
  onArrive: () => void
  /** Collapsed phone sheet: show only what matters now (the summary, or the current step). */
  compact?: boolean
  /** "Open · closes 9 pm" or "Closed · Opens tomorrow at 10 am", under the store name. */
  hoursLine?: { open: boolean; text: string }
  /** Set while the store is closed and the visitor hasn't chosen to go anyway: no route yet. */
  closedGate?: ClosedGateInfo
  /** Active trip: "Stop 2 of 4", and `next` the rest of the line ("Next: Taco Tuesday", "Last stop", "Then back to your car"). */
  tripStrip?: { index: number; total: number; next?: string }
  /** One open store a short detour off this route: "Name · 40 seconds off your route · Add stop". */
  onTheWay?: { name: string; detour: number; onAdd: () => void }
  /** An optional scenic route past a quiet storefront, offered only when it adds little time. Off by default. */
  scenic?: { label: string; via: string; on: boolean; onToggle: (on: boolean) => void }
}

export function RoutePanel(p: Readonly<Props>) {
  const { store, steps, activeStep } = p
  const listRef = useRef<HTMLOListElement>(null)
  const walkSpeed = useWalkSpeed()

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

  const header = <PanelHeader store={store} hoursLine={p.hoursLine} onBack={p.onClose} />

  if (p.closedGate) return <ClosedGate header={header} store={store} gate={p.closedGate} now={p.now} onBack={p.onClose} />

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {header}

      {p.tripStrip ? (
        <div className="mx-4 mt-2 rounded-md bg-brand-tint px-3 py-1.5 text-[13px] font-medium text-brand-on-tint">
          Stop {p.tripStrip.index} of {p.tripStrip.total}
          {p.tripStrip.next ? <> · {p.tripStrip.next}</> : null}
        </div>
      ) : null}

      {p.compact && !p.routeError ? <CompactNow {...p} /> : null}

      {p.routeError ? (
        <div role="alert" className="mx-4 mt-3 rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{p.routeError}</div>
      ) : null}

      {p.routeError || activeStep !== null || p.compact ? null : (
        <div className="mx-4 mt-3 flex items-center gap-4 rounded-lg bg-brand-tint px-4 py-3 text-brand-on-tint">
          <div>
            <div className="text-2xl leading-none font-bold">{formatWalk(p.totalDistance, walkSpeed, p.totalTransferS)}</div>
            <div className="mt-1 text-[13px]">walk · {formatDistance(p.totalDistance)}</div>
          </div>
          <div className="min-w-0 flex-1 border-l border-brand-on-tint/20 pl-4 text-[13px] leading-snug">
            From <span className="font-semibold">{p.originLabel}</span>
            <br />
            {steps.length - 1} steps
            {p.via?.length ? <><br />via {p.via.join(', ')}</> : null}
          </div>
        </div>
      )}

      {p.onTheWay && !p.routeError && activeStep === null && !p.compact ? (
        <div className="mx-4 mt-3 flex items-center gap-3 rounded-lg border border-brand-primary/30 px-4 py-2.5">
          <div className="min-w-0 flex-1 text-[13px] leading-snug text-text-secondary">
            <span className="font-semibold text-text-primary">{p.onTheWay.name}</span> · {formatDetour(p.onTheWay.detour, walkSpeed)} off your route
          </div>
          <Button onClick={p.onTheWay.onAdd}>Add stop</Button>
        </div>
      ) : null}

      {activeStep !== null || p.compact ? null : (
      <div className="mx-4 mt-3">
        <SwitchRow label="Step-free route" checked={p.accessible} onToggle={() => p.onAccessibleChange(!p.accessible)}>
          Avoids stairs and escalators
        </SwitchRow>
        {p.scenic && !p.routeError ? (
          <SwitchRow label={p.scenic.label} checked={p.scenic.on} onToggle={() => p.scenic?.onToggle(!p.scenic.on)}>
            Walks past {p.scenic.via}
          </SwitchRow>
        ) : null}
      </div>
      )}

      {/* Steps */}
      <ol ref={listRef} hidden={p.compact} className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2" aria-label="Directions">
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
                <StepGlyph kind={s.kind} fromParking={p.fromParking} />
              </span>
              <span className="min-w-0 flex-1 pt-0.5">
                {s.distance > 0 ? <span className="block text-[13px] text-text-muted">Walk {formatDistance(s.distance)}, then</span> : null}
                <span className="block text-base leading-snug text-text-primary">{s.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      {/* Step controls */}
      {!p.routeError ? (
        <div className="flex items-center gap-2 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {activeStep === null ? (
            <Button size="lg" className="flex-1" disabled={steps.length === 0} onClick={() => p.onStepChange(0)}>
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
                <Button size="lg" onClick={p.onArrive}>Done</Button>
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

/** Back button, store name, category and (when known) today's hours. */
function PanelHeader({ store, hoursLine, onBack }: Readonly<{ store: Store; hoursLine?: { open: boolean; text: string }; onBack: () => void }>) {
  return (
    <div className="flex items-start gap-2 px-4">
      <IconButton label="Back to directory" onClick={onBack} className="-ml-2">
        <BackIcon />
      </IconButton>
      <div className="min-w-0 flex-1 pt-1.5">
        <h2 className="flex items-center gap-2 text-lg leading-tight font-semibold text-text-emphasis">
          <span className="truncate">{store.displayName}</span>
          <LevelChip levelId={store.levelId} />
        </h2>
        <p className="text-sm text-text-muted">
          {store.category}
          {hoursLine ? (
            <>
              {' · '}
              <span className={cn('font-medium', hoursLine.open ? 'text-success' : 'text-warning')}>{hoursLine.text}</span>
            </>
          ) : null}
        </p>
      </div>
    </div>
  )
}

/** Shown instead of directions when the store is closed: say so, offer to go anyway or look elsewhere. */
function ClosedGate({ header, store, gate, now, onBack }: Readonly<{ header: ReactNode; store: Store; gate: ClosedGateInfo; now: Date; onBack: () => void }>) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {header}
      <div role="status" className="mx-4 mt-3 rounded-lg border border-warning/30 bg-warning/10 p-4">
        <p className="text-[15px] font-semibold text-text-emphasis">{store.displayName} is closed right now</p>
        {gate.opensText ? <p className="mt-1 text-[15px] text-text-secondary">{gate.opensText}.</p> : null}
        <p className="mt-2 text-[13px] text-text-muted">You can still head there, for example to window-shop or meet someone.</p>
      </div>
      {gate.alternatives.length > 0 ? (
        <div className="mx-2 mt-4 min-h-0 overflow-y-auto">
          <p className="mb-1 px-2 text-[11px] font-semibold tracking-eyebrow text-text-muted uppercase">Open now instead</p>
          <ul>
            {gate.alternatives.map((a) => (
              <li key={a.store.id}>
                <button
                  type="button"
                  onClick={() => gate.onPickAlternative(a.store)}
                  className={cn('flex min-h-11 w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-surface-2', a.placement && 'bg-brand-tint/40')}
                >
                  <GroupDot group={a.store.group} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-base text-text-primary">{a.store.displayName}</span>
                      <PlacementTag basis={a.placement} />
                    </span>
                    <PromoLine storeId={a.store.id} now={now} />
                  </span>
                  <span className="max-w-[35%] shrink-0 truncate text-sm text-text-muted">{a.store.category}</span>
                  <NextIcon className="text-text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-auto flex flex-col gap-2 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row">
        <Button size="lg" className="flex-1" onClick={gate.onNavigateAnyway}>
          Navigate anyway
        </Button>
        {gate.onSkipStop ? (
          <Button size="lg" variant="secondary" className="flex-1" onClick={gate.onSkipStop}>
            Skip this stop
          </Button>
        ) : null}
        <Button size="lg" variant="secondary" className="flex-1" onClick={onBack}>
          Find another store
        </Button>
      </div>
    </div>
  )
}

/** The collapsed sheet's content: the walk summary before starting, else the current step, large. */
function CompactNow(p: Readonly<Props>) {
  const walkSpeed = useWalkSpeed()
  const step = p.activeStep === null ? undefined : p.steps[p.activeStep]
  if (!step) {
    return (
      <p className="mx-4 mt-2 flex-1 text-[15px] text-text-secondary">
        <span className="font-bold text-text-emphasis">{formatWalk(p.totalDistance, walkSpeed, p.totalTransferS)}</span> walk · {formatDistance(p.totalDistance)} from {p.originLabel}{p.via?.length ? ` via ${p.via.join(', ')}` : ''}
      </p>
    )
  }
  return (
    <div className="mx-4 mt-2 flex flex-1 items-start gap-3" aria-live="polite">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-primary text-brand-on-primary">
        <StepGlyph kind={step.kind} fromParking={p.fromParking} />
      </span>
      <span className="min-w-0 pt-0.5">
        {step.distance > 0 ? <span className="block text-[13px] text-text-muted">Walk {formatDistance(step.distance)}, then</span> : null}
        <span className="block text-[17px] leading-snug font-bold text-text-emphasis">{step.text}</span>
      </span>
    </div>
  )
}

function StepGlyph({ kind, fromParking }: Readonly<{ kind: StepKind; fromParking: boolean }>) {
  switch (kind) {
    case 'start': return fromParking ? <CarIcon size={18} /> : <WalkIcon size={18} />
    case 'left': return <TurnLeftIcon size={18} />
    case 'right': return <TurnRightIcon size={18} />
    case 'back': return <UTurnIcon size={18} />
    case 'arrive': return <FlagIcon size={18} />
    case 'elevator': return <ElevatorIcon size={18} />
    case 'escalator': return <EscalatorIcon size={18} />
    case 'stairs': return <StairsIcon size={18} />
    default: return <StraightIcon size={18} />
  }
}
