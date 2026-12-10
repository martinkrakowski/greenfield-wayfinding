import { buildManeuvers, localize, type Connector, type Maneuver, type Route, type TurnDirection, type Venue } from '@wayfind-sdk/core'
import type { RawStep } from '../types'

const MANEUVER_OPTIONS = { minTurnDeg: 45, minLegM: 4, landmarkRadiusM: 20 } as const

const TURNS: Readonly<Partial<Record<TurnDirection, NonNullable<RawStep['turn']>>>> = {
  left: 'left',
  'sharp-left': 'left',
  right: 'right',
  'sharp-right': 'right',
  'u-turn': 'back',
}

type StepBody = Pick<RawStep, 'kind' | 'turn' | 'landmark' | 'connector'>

function connectorName(venue: Venue, connectorId: string): string | undefined {
  const entity = venue.get(connectorId)
  return entity?.kind === 'connector' ? localize((entity as Connector).name, ['en']) : undefined
}

/** The part of a step that depends on the kind of manoeuvre; undefined drops a bend too slight to mention. */
function bodyOf(maneuver: Maneuver, venue: Venue): StepBody | undefined {
  switch (maneuver.type) {
    case 'depart':
      return { kind: 'depart' }
    case 'arrive':
      return { kind: 'arrive' }
    case 'turn': {
      const turn = TURNS[maneuver.direction]
      if (!turn) return undefined
      return { kind: 'turn', turn, landmark: localize(maneuver.landmark?.name, ['en']) }
    }
    case 'level-change':
      return {
        kind: 'level-change',
        connector: {
          type: maneuver.connectorType,
          name: connectorName(venue, maneuver.connectorId),
          toLevelId: maneuver.toLevelId,
          direction: maneuver.direction,
        },
      }
  }
}

/**
 * The steps of a route, already folded: each leg's manoeuvres are built with the app's thresholds, and
 * the metres between steps are taken from the offsets so a dropped bend's walk joins the next step.
 */
export function routeToSteps(route: Route, venue: Venue): RawStep[] {
  const steps: RawStep[] = []
  let legStartM = 0
  route.legs.forEach((leg, index) => {
    const maneuvers = buildManeuvers(leg, venue, { ...MANEUVER_OPTIONS, continuation: index > 0 })
    for (const maneuver of maneuvers) {
      const body = bodyOf(maneuver, venue)
      if (!body) continue
      const offsetM = legStartM + maneuver.offsetM
      const previousM = steps.at(-1)?.offsetM ?? 0
      steps.push({ ...body, distanceM: offsetM - previousM, offsetM, at: maneuver.at, headingDeg: maneuver.bearingAfterDeg, leg: index, ref: steps.length })
    }
    legStartM += leg.distanceM
  })
  return steps
}
