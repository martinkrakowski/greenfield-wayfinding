import type { Coordinate, Directions, MapData, Space, TDirectionInstruction } from '@mappedin/mappedin-js'
import { cleanName } from '../../lib/stores'
import type { RawStep } from '../types'
import { toPoint } from './places'

/** A turn followed by a leg shorter than this is folded into the walk (a small jog, not a real turn). */
const MIN_LEG_M = 4
/** Landmarks further than this from a turn are not mentioned. */
const LANDMARK_RADIUS_M = 20

type Turn = NonNullable<RawStep['turn']>

/** What a leg needs from the map: the named spaces a turn may be described by. */
export type FoldContext = { mapData: MapData; landmarks: readonly Space[] }

/** The spaces a turn may name: every named space except corridors and the route's own ends. */
export function landmarkSpaces(mapData: MapData, exclude: readonly Space[]): Space[] {
  return (mapData.getByType('space') as Space[]).filter((s) => s.name && !exclude.includes(s) && !/^(hallway|corridor)/i.test(s.name))
}

/** Slight bends and straight-ons are not turns: they fold into the walk. */
function turnOf(bearing?: string): Turn | undefined {
  switch (bearing) {
    case 'Left': return 'left'
    case 'Right': return 'right'
    case 'Back': return 'back'
    default: return undefined
  }
}

function nearestLandmark(ctx: FoldContext, at: Coordinate): string | undefined {
  let best: { name: string; d: number } | undefined
  for (const s of ctx.landmarks) {
    const d = ctx.mapData.getDistance(at, s)
    if (d !== undefined && d <= LANDMARK_RADIUS_M && (!best || d < best.d)) best = { name: cleanName(s.name), d }
  }
  return best?.name
}

/**
 * Turn one leg's raw instructions into steps. The raw output is noisy on this map (e.g. "slight
 * left 1m, slight left 6m, right 2m, slight right 2m"): slight bends and short jogs are folded into
 * the walk, and each remaining turn names the nearest store. Each raw instruction's distance is
 * the walk TO it. `base` is the metres walked before this leg; the leg's own length is returned.
 */
export function foldLeg(directions: Directions, ctx: FoldContext, leg: number, base: number): { steps: RawStep[]; lengthM: number } {
  const raw = directions.instructions
  const steps: RawStep[] = []
  let carry = 0
  let along = 0
  const make = (ins: TDirectionInstruction, i: number, kind: RawStep['kind'], distanceM: number, extra: Partial<RawStep> = {}): RawStep => ({
    kind, distanceM, offsetM: base + along, at: toPoint(ins.coordinate), leg, ref: i, ...extra,
  })

  raw.forEach((ins: TDirectionInstruction, i: number) => {
    along += ins.distance
    const walked = carry + ins.distance
    const type = ins.action.type
    if (type === 'Departure') {
      steps.push(make(ins, i, 'depart', 0))
      carry = ins.distance
      return
    }
    if (type === 'Arrival') {
      steps.push(make(ins, i, 'arrive', walked))
      return
    }
    const turn = turnOf(ins.action.bearing)
    const nextLeg = raw[i + 1]?.distance ?? Infinity
    if (!turn || nextLeg < MIN_LEG_M) {
      carry = walked
      return
    }
    carry = 0
    steps.push(make(ins, i, 'turn', walked, { turn, landmark: nearestLandmark(ctx, ins.coordinate) }))
  })
  return { steps, lengthM: along }
}
