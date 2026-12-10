import type { TrafficTier, WeekHours } from '../map/types'

/** When an offer or event is on: see `activeAt` in config/promotions. */
export type Schedule = { days?: readonly number[]; from?: string; until?: string; starts?: string; ends?: string }
export type Promo = { kind: 'offer' | 'event'; text: string } & Schedule
export type TenantPromo = { sponsored?: boolean; promo?: Promo }

/** One entry of "Deals & events". `store` is the store id. */
export type Listing = {
  id: string
  store: string
  kind: 'event' | 'offer' | 'coupon'
  title: string
  detail?: string
  /** Events: day of week (0 = Sunday) and 24h start time. */
  day?: number
  time?: string
  /** Coupons: the code shown at the till. */
  code?: string
} & Schedule

/** How much a store needs visits: tier plus a 0 to 1 score, with provenance so a real feed can replace it. */
export type Need = { tier: TrafficTier; score: number; asOf: string; source: string }

/** One tenant record of a venue pack, keyed by store id. */
export type TenantRecord = { id: string; name: string; sells: string[]; hours: WeekHours | null; need: Need }

/** How the visitor gets in: through a street door, from the transit stop, or from underground parking. Unset keeps the original single-level wording. */
export type EntryKind = 'entrance' | 'transit' | 'parking'

export type ParkingEntrance = {
  id: string
  label: string
  detail: string
  kind?: EntryKind
  /** The place the route starts from. */
  placeId: string
}

export type AboutCopy = {
  welcome: string
  intro: string
  hours: readonly { days: string; time: string }[]
  hoursNote: string
  amenities: readonly { icon: string; label: string; detail: string }[]
  /** `placeId` (a store id) is preferred; `placeName` must match a display name when there is none. */
  guestServices: { placeName: string; placeId?: string; detail: string }
  demoNote: string
}

/** Everything the app knows about one venue that the map itself does not carry. */
export type VenuePack = {
  venue: {
    name: string
    /** Key of the venue in the needs feed and the tenant file. */
    mapId: string
    parkingEntrances: readonly ParkingEntrance[]
    timeZone: string
    /** Average indoor walking speed used for time estimates (m/s). */
    walkingSpeed: number
    /** Quiet-corridor waypoints for the scenic route, as store ids. */
    corridors: readonly string[]
    /** The scenic route is offered only when it adds at most this many seconds of walking. */
    scenicCapSeconds: number
  }
  tenants: readonly TenantRecord[]
  promotions: Readonly<Record<string, TenantPromo>>
  listings: readonly Listing[]
  about: AboutCopy
  /** Store ids "Simulate a visit" records as shopped. */
  simulatedVisit: readonly string[]
}
