import type { MapPoint, RawStep, WalkRoute } from '../map/types'
import type { Here } from './here'
import type { Store } from './stores'

export type StepKind = 'start' | 'left' | 'right' | 'back' | 'straight' | 'arrive'

export type Step = {
  kind: StepKind
  text: string
  /** Metres walked from the previous step to reach this one. */
  distance: number
  at: MapPoint
}

function turnText(kind: StepKind, landmark?: string): string {
  const verb = { left: 'Turn left', right: 'Turn right', back: 'Turn around' }[kind as 'left' | 'right' | 'back'] ?? 'Continue'
  return landmark ? `${verb} at ${landmark}` : verb
}

function connectorText(step: RawStep): string {
  const c = step.connector
  return c ? `Take the ${c.type} ${c.direction}` : 'Continue'
}

/** The words of one step: the folding and landmark naming happened in the adapter. */
function wording(step: RawStep, texts: { start: string; arrive: string; passed: string }, final: boolean): { kind: StepKind; text: string } {
  switch (step.kind) {
    case 'depart': return { kind: 'start', text: texts.start }
    case 'arrive': return final ? { kind: 'arrive', text: texts.arrive } : { kind: 'straight', text: texts.passed }
    case 'level-change': return { kind: 'straight', text: connectorText(step) }
    default: return { kind: step.turn ?? 'straight', text: turnText(step.turn ?? 'straight', step.landmark) }
  }
}

export function formatDistance(m: number): string {
  return m < 10 ? `${Math.max(1, Math.round(m))} m` : `${Math.round(m / 5) * 5} m`
}

/** The walking time: metres at the pace, plus any time spent on connectors (lifts, escalators). */
export function formatWalk(m: number, speed: number, transferS = 0): string {
  const min = Math.max(1, Math.round((m / speed + transferS) / 60))
  return `${min} min`
}

/**
 * The steps of a route from `here` to `selected`, with the start and arrival lines worded for each.
 * On a scenic route the first leg's arrival becomes "Walk past {via}" and the next leg's departure is dropped.
 */
export function routeSteps(route: WalkRoute | undefined, selected: Store | undefined, here: Here | undefined, via?: Store): Step[] {
  if (!route?.steps.length || !selected || !here) return []
  const texts = {
    start: here.kind === 'entrance' ? `Enter the mall from ${here.label}` : `Leave ${here.label}`,
    arrive: selected.kind === 'parking' ? `Exit to ${selected.displayName}` : `${selected.displayName} is ahead of you`,
    passed: `Walk past ${via?.displayName ?? 'the waypoint'}`,
  }
  const steps: Step[] = []
  for (const raw of route.steps) {
    if (raw.kind === 'depart' && raw.leg > 0) continue
    const { kind, text } = wording(raw, texts, raw.leg >= route.legs - 1)
    steps.push({ kind, text, distance: raw.distanceM, at: raw.at })
  }
  return steps
}
