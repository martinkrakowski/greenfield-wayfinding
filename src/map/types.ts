import type { ComponentType, MutableRefObject } from 'react'
import type { Here } from '../lib/here'
import type { Step } from '../lib/steps'
import type { Store } from '../lib/stores'

/** Opening hours for one day, in 24h "HH:MM" venue-local time; null means closed all day. */
export type DayHours = { open: string; close: string } | null
/** Sunday-first, matching Date.getDay(). */
export type WeekHours = [DayHours, DayHours, DayHours, DayHours, DayHours, DayHours, DayHours]
export type TrafficTier = 'high' | 'medium' | 'low'

export type MapPoint = { readonly position: readonly [lng: number, lat: number]; readonly levelId: string }
export type LevelInfo = { readonly id: string; readonly ordinal: number; readonly name: string; readonly shortName: string }
/** A walk between two places. Transfer seconds (lifts, escalators) are kept apart from metres. */
export type Walk = { readonly distanceM: number; readonly transferS: number; readonly levelChanges: number }

export type OccupantInfo = {
  id: string
  name: string
  categories: readonly string[]
  description: string
  spaceId: string
  levelId: string
  tier?: TrafficTier
  hours?: WeekHours
  /** Set when the venue names the directory group, category label and slug itself (the legacy adapter leaves them to the app). */
  group?: 'Food' | 'Shopping' | 'Services'
  category?: string
  slug?: string
  /** The place id routes go to; the occupant's space when absent. */
  target?: string
}

export type RouteFailure = 'no-origin' | 'no-step-free' | 'no-route' | 'failed'

/** One instruction of a route, already folded: slight bends and short jogs are gone. */
export type RawStep = {
  kind: 'depart' | 'turn' | 'level-change' | 'arrive'
  turn?: 'left' | 'right' | 'back'
  landmark?: string
  connector?: { type: 'stairs' | 'escalator' | 'elevator' | 'ramp'; name?: string; toLevelId: string; direction: 'up' | 'down' }
  /** Metres walked from the previous step to reach this one. */
  distanceM: number
  /** Metres from the route start, across all legs. */
  offsetM: number
  at: MapPoint
  headingDeg?: number
  /** Which leg of the route the step belongs to (a scenic route has two). */
  leg: number
  /** Opaque to everything outside the adapter. */
  ref: number
}

export type WalkRoute = {
  distanceM: number
  transferS: number
  stepFree: boolean
  levelIds: readonly string[]
  legs: number
  steps: readonly RawStep[]
  /** Opaque to everything outside the adapter. */
  native: unknown
}

export type RouteAnswer = { ok: true; route: WalkRoute } | { ok: false; reason: RouteFailure }

export type RouteRequest = { origin: string; destination: string; via?: string; stepFree: boolean }

export interface VenueSource {
  readonly id: string
  readonly name: string
  readonly levels: readonly LevelInfo[]
  readonly defaultLevelId: string
  occupants(): readonly OccupantInfo[]
  restrooms(): readonly string[]
  has(id: string): boolean
  pointOf(id: string): MapPoint | undefined
  walk(from: string, to: string, options?: { stepFree?: boolean }): Walk | undefined
  route(request: RouteRequest): Promise<RouteAnswer>
}

/** What the map controls card can ask of the map. */
export type MapActions = { zoom: (delta: number) => void }

export type MapCanvasProps = {
  stores: readonly Store[]
  /** Where the visitor is: the parking entrance or the store they arrived at. */
  here?: Here
  selected?: Store
  /** The route on screen, as the source returned it. */
  route?: WalkRoute
  steps: readonly Step[]
  activeStep: number | null
  onSelectStore: (store: Store) => void
  /** Screen pixels covered by the panel, so the camera frames the route in the visible area. */
  inset: { top: number; right: number; bottom: number; left: number }
  /** Bumped by the recentre button: re-runs the current idle or route framing. */
  recenterKey: number
  /** Filled with the map's zoom action so controls outside the canvas can use it. */
  actionsRef: MutableRefObject<MapActions | null>
  /** Tilt the camera while stepping through directions; off keeps it top-down. */
  tilt3d: boolean
  /** Low, close "standing in the corridor" camera at each step. */
  walkingView: boolean
  /** Grey out the walked part of the route while stepping. */
  showProgress: boolean
  /** The level the map shows (controlled by the app). A one-level venue gets its only level. */
  levelId: string
  /** The visitor changed the level on the map itself. */
  onLevelChange: (levelId: string) => void
}

export type VenueRuntime = { source: VenueSource; MapCanvas: ComponentType<MapCanvasProps> }
