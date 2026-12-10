import type { Coordinate, Directions, MapData, Space, TDirectionInstruction } from '@mappedin/mappedin-js'
import type { Here } from './here'
import { cleanName, type Store } from './stores'

export type StepKind = 'start' | 'left' | 'right' | 'slight-left' | 'slight-right' | 'back' | 'straight' | 'arrive'

export type Step = {
  kind: StepKind
  text: string
  /** Metres walked from the previous step to reach this one. */
  distance: number
  coordinate: Coordinate
}

/** A turn followed by a leg shorter than this is folded into the walk (a small jog, not a real turn). */
const MIN_LEG_M = 4
/** Landmarks further than this from a turn are not mentioned. */
const LANDMARK_RADIUS_M = 20

/**
 * Turn the SDK's raw instructions into steps a person can follow.
 *
 * The raw output is noisy on this map (e.g. "slight left 1m, slight left 6m, right 2m,
 * slight right 2m"). Slight bends and short jogs are folded into the walk, and each
 * remaining turn names the nearest store, because "turn left at Lyn's Bakery" is easier
 * to follow than "turn left in 34 m". Each raw instruction's distance is the walk TO it.
 */
export function buildSteps(
  directions: Directions,
  mapData: MapData,
  opts: { startText: string; arriveText: string; exclude: Space[] },
): Step[] {
  const landmarks = (mapData.getByType('space') as Space[]).filter(
    (s) => s.name && !opts.exclude.includes(s) && !/^(hallway|corridor)/i.test(s.name),
  )
  const raw = directions.instructions
  const steps: Step[] = []
  let carry = 0

  raw.forEach((ins: TDirectionInstruction, i: number) => {
    const walked = carry + ins.distance
    const t = ins.action.type
    if (t === 'Departure') {
      steps.push({ kind: 'start', text: opts.startText, distance: 0, coordinate: ins.coordinate })
      carry = ins.distance
      return
    }
    if (t === 'Arrival') {
      steps.push({ kind: 'arrive', text: opts.arriveText, distance: walked, coordinate: ins.coordinate })
      return
    }
    const kind = bearingKind(ins.action.bearing)
    const nextLeg = raw[i + 1]?.distance ?? Infinity
    if (kind === 'straight' || kind === 'slight-left' || kind === 'slight-right' || nextLeg < MIN_LEG_M) {
      carry = walked
      return
    }
    carry = 0
    const near = nearestLandmark(mapData, ins.coordinate, landmarks)
    steps.push({ kind, text: turnText(kind, near), distance: walked, coordinate: ins.coordinate })
  })

  return steps
}

function bearingKind(b?: string): StepKind {
  switch (b) {
    case 'Left': return 'left'
    case 'Right': return 'right'
    case 'SlightLeft': return 'slight-left'
    case 'SlightRight': return 'slight-right'
    case 'Back': return 'back'
    default: return 'straight'
  }
}

function turnText(kind: StepKind, landmark?: string): string {
  const verb = kind === 'left' ? 'Turn left' : kind === 'right' ? 'Turn right' : kind === 'back' ? 'Turn around' : 'Continue'
  return landmark ? `${verb} at ${landmark}` : verb
}

function nearestLandmark(mapData: MapData, at: Coordinate, spaces: Space[]): string | undefined {
  let best: { name: string; d: number } | undefined
  for (const s of spaces) {
    const d = mapData.getDistance(at, s)
    if (d !== undefined && d <= LANDMARK_RADIUS_M && (!best || d < best.d)) best = { name: cleanName(s.name), d }
  }
  return best?.name
}

export function formatDistance(m: number): string {
  return m < 10 ? `${Math.max(1, Math.round(m))} m` : `${Math.round(m / 5) * 5} m`
}

export function formatWalk(m: number, speed: number): string {
  const min = Math.max(1, Math.round(m / speed / 60))
  return `${min} min`
}

/** The steps of a route from `here` to `selected`, with the start and arrival lines worded for each. */
export function routeSteps(legs: readonly Directions[] | undefined, selected: Store | undefined, here: Here | undefined, mapData: MapData, via?: Store): Step[] {
  if (!legs?.length || !selected || !here) return []
  const startText = here.kind === 'entrance' ? `Enter the mall from ${here.label}` : `Leave ${here.label}`
  const arriveText = selected.kind === 'parking' ? `Exit to ${selected.displayName}` : `${selected.displayName} is ahead of you`
  const exclude = [selected.space, here.kind === 'store' ? here.store.space : undefined].filter((x): x is Space => !!x && 'locationProfiles' in x)
  if (legs.length < 2 || !via) return buildSteps(legs[0], mapData, { startText, arriveText, exclude })
  return joinLegs(
    buildSteps(legs[0], mapData, { startText, arriveText: `Walk past ${via.displayName}`, exclude }),
    buildSteps(legs[1], mapData, { startText, arriveText, exclude }),
  )
}

/** One walk from two legs: the first leg's arrival becomes a "walk past" step, and the second leg's start is dropped. */
export function joinLegs(first: readonly Step[], second: readonly Step[]): Step[] {
  const passed = first.map((s): Step => (s.kind === 'arrive' ? { ...s, kind: 'straight' } : s))
  return [...passed, ...second.slice(1)]
}
