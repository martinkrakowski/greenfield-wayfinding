import type { LevelInfo, MapPoint, RawStep, Walk, WalkRoute } from '../map/types'
import { arrivalLine, startLine } from './entryWording'
import type { Here } from './here'
import type { Store } from './stores'

export type StepKind = 'start' | 'left' | 'right' | 'back' | 'straight' | 'arrive' | 'elevator' | 'escalator' | 'stairs'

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

/** The connector a level-change step takes, named by the venue when it names it. */
function connectorLabel(c: NonNullable<RawStep['connector']>): string {
  return c.name ?? c.type
}

/** "Take the Elevator A to Level 1 (L1)"; with no level list (a one-level venue), "Take the elevator up". */
function connectorText(step: RawStep, levels: readonly LevelInfo[]): string {
  const c = step.connector
  if (!c) return 'Continue'
  const to = levels.find((l) => l.id === c.toLevelId)
  return to ? `Take the ${connectorLabel(c)} to ${to.name} (${to.shortName})` : `Take the ${c.type} ${c.direction}`
}

/** The glyph and kind of a level change: the connector's type, or a plain step for a ramp. */
function connectorKind(step: RawStep): StepKind {
  const type = step.connector?.type
  return type === 'elevator' || type === 'escalator' || type === 'stairs' ? type : 'straight'
}

/** The connectors a route takes, in order, each named once: "Elevator A", "Escalator 2". */
export function viaConnectors(route: WalkRoute | undefined): string[] {
  const names = (route?.steps ?? []).flatMap((s) => (s.connector ? [connectorLabel(s.connector)] : []))
  return [...new Set(names)]
}

/** The words of one step: the folding and landmark naming happened in the adapter. */
function wording(step: RawStep, texts: { start: string; arrive: string; passed: string }, final: boolean, levels: readonly LevelInfo[]): { kind: StepKind; text: string } {
  switch (step.kind) {
    case 'depart': return { kind: 'start', text: texts.start }
    case 'arrive': return final ? { kind: 'arrive', text: texts.arrive } : { kind: 'straight', text: texts.passed }
    case 'level-change': return { kind: connectorKind(step), text: connectorText(step, levels) }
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

/** The walking time of a measured walk at the visitor's pace: metres over pace, plus the seconds on connectors. */
export function formatWalkOf(walk: Walk, speed: number): string {
  return formatWalk(walk.distanceM, speed, walk.transferS)
}

/**
 * The steps of a route from `here` to `selected`, with the start and arrival lines worded for each.
 * On a scenic route the first leg's arrival becomes "Walk past {via}" and the next leg's departure is dropped.
 */
export function routeSteps(route: WalkRoute | undefined, selected: Store | undefined, here: Here | undefined, via?: Store, levels: readonly LevelInfo[] = []): Step[] {
  if (!route?.steps.length || !selected || !here) return []
  const texts = {
    start: startLine(here),
    arrive: arrivalLine(selected),
    passed: `Walk past ${via?.displayName ?? 'the waypoint'}`,
  }
  const steps: Step[] = []
  for (const raw of route.steps) {
    if (raw.kind === 'depart' && raw.leg > 0) continue
    const { kind, text } = wording(raw, texts, raw.leg >= route.legs - 1, levels)
    steps.push({ kind, text, distance: raw.distanceM, at: raw.at })
  }
  return steps
}
