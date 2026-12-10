import { bearingDeg, localize, type LngLat, type Maneuver, type Space, type Venue } from '@wayfind-sdk/core'
import { fitPoints, type Padding, type VenueTheme, type Viewport } from '@wayfind-sdk/maplibre'
import { displayNameOf } from '../../venues/commons/derive'
import type { Here } from '../../lib/here'
import type { RawStep, WalkRoute } from '../types'

/** The route and highlight colours of the app, applied over the SDK's default theme. */
export const SCENE_THEME: Partial<VenueTheme> = {
  routeColor: '#1d6fe0',
  routeWalkedColor: '#9aa5b1',
  routeCasingColor: '#ffffff',
  selectedFill: '#6fc58f',
  hoverFill: '#d6e6dc',
}

/** Walking view: camera pitch in degrees (the map allows up to MAX_PITCH). */
export const WALK_PITCH = 68
export const MAX_PITCH = 70
export const TILT_PITCH = 40
/** Time the map gets to build tiles and labels before the first camera animation. */
export const FIRST_MOVE_DELAY_MS = 750
/** Collapses bursts of idle reframes (resize, rotation, panel changes) into one move. */
export const IDLE_DEBOUNCE_MS = 120
/** Spaces smaller than this (kiosks, carts) carry no label. */
export const MIN_LABEL_AREA_M2 = 10
const LOCALES = ['en'] as const
/** Labels appear from this zoom, so a street-level view is not crowded with names. */
export const LABEL_MIN_ZOOM = 18
/** The label languages the map asks for. */
export const LABEL_LOCALES: readonly string[] = LOCALES
const METRES_PER_DEGREE = 111_320

/** Area of a ring in square degrees, with longitude squeezed by `latScale` so both axes match. */
function ringAreaDeg2(ring: readonly (readonly number[])[], latScale: number): number {
  let twice = 0
  for (let i = 0; i < ring.length; i++) {
    const [x1 = 0, y1 = 0] = ring[i] ?? []
    const [x2 = 0, y2 = 0] = ring[(i + 1) % ring.length] ?? []
    twice += x1 * latScale * y2 - x2 * latScale * y1
  }
  return Math.abs(twice) / 2
}

/** Floor area of a space in square metres (outer rings only; fine at the scale of one building). */
export function areaM2(space: Space): number {
  const polygons = space.geometry.type === 'Polygon' ? [space.geometry.coordinates] : space.geometry.coordinates
  const latScale = Math.cos((space.center[1] * Math.PI) / 180)
  let degrees = 0
  for (const rings of polygons) degrees += ringAreaDeg2(rings[0] ?? [], latScale)
  return degrees * METRES_PER_DEGREE * METRES_PER_DEGREE
}

/** The label of a space: the store's name, the restroom's name, or nothing (a kiosk, a corridor). */
export function createLabeler(venue: Venue): (space: Space) => string | undefined {
  return (space) => {
    if (areaM2(space) < MIN_LABEL_AREA_M2) return undefined
    const occupant = venue.occupantsOfSpace(space.id)[0]
    if (occupant) return displayNameOf(occupant)
    return space.category === 'restroom' ? localize(space.name, LOCALES) : undefined
  }
}

/** Hover highlights store spaces only: a space someone sells from, not a corridor, a restroom or a stairwell. */
export function createHoverPredicate(venue: Venue): (space: Space) => boolean {
  return (space) => venue.occupantsOfSpace(space.id).length > 0
}

/** The steps the panel lists: a via route's second departure is not one of them. */
export function listedSteps(route: WalkRoute | undefined): readonly RawStep[] {
  return route?.steps.filter((s) => !(s.kind === 'depart' && s.leg > 0)) ?? []
}

/** Metres of the route already walked at the active step; null on the overview. */
export function progressM(steps: readonly RawStep[], activeStep: number | null): number | null {
  if (activeStep === null) return null
  return steps[activeStep]?.offsetM ?? null
}

/**
 * The steps as camera targets. The camera reads only a point and the bearing walked in to it, so
 * each step is carried as a manoeuvre of that shape.
 */
export function stepManeuvers(steps: readonly RawStep[]): Maneuver[] {
  return steps.map((step, i) => {
    const prev = steps[i - 1]
    const sameLevel = prev !== undefined && prev.at.levelId === step.at.levelId
    return {
      type: 'depart',
      at: step.at,
      distanceBeforeM: step.distanceM,
      offsetM: step.offsetM,
      ...(sameLevel ? { bearingBeforeDeg: bearingDeg(prev.at.position, step.at.position) } : {}),
      ...(step.headingDeg === undefined ? {} : { bearingAfterDeg: step.headingDeg }),
    }
  })
}

/**
 * Overview bearing: from an entrance, face the middle of the level so the entrance sits at the
 * bottom of the screen; from parking (underground, no view of the mall) and at a store, north-up.
 */
export function overviewBearing(venue: Venue, here: Here | undefined, levelId: string): number {
  if (here?.kind !== 'entrance' || venue.space(here.place)?.category === 'parking') return 0
  const from = venue.pointOf(here.place)
  if (!from) return 0
  const [west, south, east, north] = venue.bounds(levelId)
  return bearingDeg(from.position, [(west + east) / 2, (south + north) / 2])
}

/** A turn of the map below this many zoom levels of gain is not worth leaving the entrance-facing bearing for. */
export const TURN_MIN_ZOOM_GAIN = 0.4
/** The venue sits turned on its site, so the best fit is rarely a quarter turn: try turns this far apart. */
const TURN_STEP = 15
const FULL_TURN = 360

/**
 * The level's outline, which is all a fit needs: the corners of every space on it. The venue is turned off the
 * compass on its site, so its bounding box would be larger than the venue itself.
 */
function cornersOf(venue: Venue, levelId: string): LngLat[] {
  const points = venue.spacesOnLevel(levelId).flatMap((space) => space.geometry.coordinates.flat().map((p) => [p[0], p[1]] as LngLat))
  if (points.length > 0) return points
  const [west, south, east, north] = venue.bounds(levelId)
  return [[west, south], [east, south], [east, north], [west, north]]
}

/**
 * The bearing that fits the level biggest in the visible area: `bearing`, or a turn (in steps of `TURN_STEP`) when that
 * zooms in by at least `TURN_MIN_ZOOM_GAIN`. A mall in a window of the other shape (a phone, or a narrow panel beside the map)
 * then runs along the long side instead of leaving the rest of the area empty.
 */
export function fittingBearing(venue: Venue, levelId: string, bearing: number, view: { viewport: Viewport; padding: Padding; pitch: number }): number {
  const points = cornersOf(venue, levelId)
  const zoomAt = (deg: number): number => fitPoints(points, { ...view, bearing: deg }).zoom
  let best = { deg: bearing, zoom: zoomAt(bearing) }
  const base = best.zoom
  for (let turn = TURN_STEP; turn < FULL_TURN; turn += TURN_STEP) {
    const deg = (bearing + turn) % FULL_TURN
    const zoom = zoomAt(deg)
    if (zoom > best.zoom) best = { deg, zoom }
  }
  return best.zoom - base >= TURN_MIN_ZOOM_GAIN ? best.deg : bearing
}
