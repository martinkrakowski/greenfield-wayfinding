import { localize } from '@wayfind-sdk/core'
import { loadCommons } from '../../venue/commons'
import type { Listing, ParkingEntrance, TenantPromo, TenantRecord, VenuePack } from '../types'
import { displayNameOf, TIER_SCORE, tierOf, type TenantExtras } from './derive'
import extrasData from './tenant-extras.json'

/** Hand-written `sells` and descriptions, keyed by occupant id. */
export const tenantExtras: TenantExtras = extrasData

const venueData = loadCommons()
const AS_OF = '2026-12-10'
const NEED_SOURCE = 'venue ext.greenfield.traffic'

/** The five ways into the building, in picker order: the first is the default. */
const PARKING_ENTRANCES: readonly ParkingEntrance[] = [
  { id: 'north-entrance', label: 'North Entrance', detail: 'Street level, north side', placeId: 'op-north-entrance', kind: 'entrance' },
  { id: 'east-entrance', label: 'East Entrance', detail: 'Street level, east end', placeId: 'op-east-entrance', kind: 'entrance' },
  { id: 'transit-plaza', label: 'Transit Plaza', detail: 'Bus and tram stop, south side', placeId: 'op-transit-plaza', kind: 'transit' },
  { id: 'p1-a', label: 'Parking P1-A', detail: 'Underground, west', placeId: 'sp-p1-a', kind: 'parking' },
  { id: 'p1-b', label: 'Parking P1-B', detail: 'Underground, south-east', placeId: 'sp-p1-b', kind: 'parking' },
]

/** Quiet-corridor waypoints for the scenic route, as occupant ids. */
const CORRIDORS: readonly string[] = [
  'occ-quill-ink-stationers',
  'occ-tidepool-pets',
  'occ-lucky-charm-cart',
  'occ-mossgate-gifts',
  'occ-cinder-vinyl',
  'occ-tallow-sage',
  'occ-pageturner-comics',
  'occ-petal-press',
]

const PROMOTIONS: Readonly<Record<string, TenantPromo>> = {
  'occ-wren-nest-jewellers': { sponsored: true, promo: { kind: 'event', text: 'Ring-sizing day, Sat 1 pm', days: [6] } },
  'occ-tallow-sage': { sponsored: true, promo: { kind: 'offer', text: '2 for 1 on bath bombs', days: [2, 4] } },
  'occ-fresh-press-juice': { sponsored: true, promo: { kind: 'offer', text: 'Free shot with any juice', until: '11:00' } },
  'occ-lark-stitch-fabrics': { promo: { kind: 'event', text: 'Stitch and chat, Sun 11 am', days: [0] } },
  'occ-quill-ink-stationers': { promo: { kind: 'offer', text: '20% off notebooks', ends: '2027-06-30' } },
  'occ-cocoa-cart': { promo: { kind: 'offer', text: 'Free marshmallows on any cocoa' } },
  'occ-noodle-lantern': { promo: { kind: 'event', text: 'Noodle-pulling demo, Fri 5 pm', days: [5] } },
}

const LISTINGS: readonly Listing[] = [
  { id: 'ev-wren', store: 'occ-wren-nest-jewellers', kind: 'event', title: 'Ring-sizing day', detail: 'Free sizing and cleaning while you wait.', day: 6, time: '13:00' },
  { id: 'ev-lark', store: 'occ-lark-stitch-fabrics', kind: 'event', title: 'Stitch and chat', detail: 'Drop in with a project. All skill levels.', day: 0, time: '11:00' },
  { id: 'ev-noodle', store: 'occ-noodle-lantern', kind: 'event', title: 'Noodle-pulling demo', detail: 'Watch the noodles made by hand, then taste.', day: 5, time: '17:00' },
  { id: 'of-tallow', store: 'occ-tallow-sage', kind: 'offer', title: '2 for 1 on bath bombs', days: [2, 4] },
  { id: 'of-fresh-press', store: 'occ-fresh-press-juice', kind: 'offer', title: 'Free shot with any juice', until: '11:00' },
  { id: 'of-quill', store: 'occ-quill-ink-stationers', kind: 'offer', title: '20% off notebooks', ends: '2027-06-30' },
  { id: 'of-cocoa', store: 'occ-cocoa-cart', kind: 'offer', title: 'Free marshmallows on any cocoa' },
  { id: 'cp-cinder', store: 'occ-cinder-vinyl', kind: 'coupon', title: '$5 off any record', detail: 'One per visit. Not valid with other offers.', code: 'VINYL5', ends: '2027-06-30' },
  { id: 'cp-greenbowl', store: 'occ-greenbowl-salads', kind: 'coupon', title: 'Free drink with any bowl', detail: 'Dine-in or takeaway.', code: 'BOWLDRINK', ends: '2027-06-30' },
  { id: 'cp-lumen', store: 'occ-lumen-lighting', kind: 'coupon', title: '15% off lamps', detail: 'Excludes sale items.', code: 'LAMP15', ends: '2027-06-30' },
]

function tenantRecords(): TenantRecord[] {
  return venueData.occupants.map((o) => ({
    id: o.id,
    name: displayNameOf(o),
    sells: [...(tenantExtras[o.id]?.sells ?? [])],
    // Hours come from the venue at runtime (the source reads ext.greenfield), never from a bundled copy.
    hours: null,
    need: { tier: tierOf(o) ?? 'medium', score: TIER_SCORE[tierOf(o) ?? 'medium'], asOf: AS_OF, source: NEED_SOURCE },
  }))
}

/** Greenfield Commons: the invented three-level venue of the wayfind SDK fixtures. All copy here is invented for the demo. */
export const commonsPack: VenuePack = {
  venue: {
    name: localize(venueData.meta.name, ['en']) ?? venueData.meta.id,
    mapId: venueData.meta.id,
    parkingEntrances: PARKING_ENTRANCES,
    /** The time zone is app config, not venue data. */
    timeZone: 'America/Toronto',
    walkingSpeed: venueData.walkingSpeedMps,
    corridors: CORRIDORS,
    scenicCapSeconds: 60,
  },
  tenants: tenantRecords(),
  promotions: PROMOTIONS,
  listings: LISTINGS,
  about: {
    welcome: 'Welcome to Greenfield Commons',
    intro:
      'Sixty-two shops and places to eat over two shopping levels, with parking on a third level below. Find a store, get walking directions from where you came in, and we’ll remember the way back.',
    hours: [
      { days: 'Monday – Saturday', time: '10:00 am – 9:00 pm' },
      { days: 'Sunday', time: '11:00 am – 6:00 pm' },
      { days: 'Food court', time: 'Opens 8:00 am daily' },
    ],
    hoursNote: 'Holiday hours vary; some stores keep their own hours.',
    amenities: [
      { icon: '🚻', label: 'Washrooms', detail: 'On every level, with family washrooms on the main level' },
      { icon: '♿', label: 'Step-free routes', detail: 'Turn on “Step-free route” in directions' },
      { icon: '🛗', label: 'Lifts and escalators', detail: 'Connecting all three levels, from parking to the upper shops' },
      { icon: '🛒', label: 'Stroller & wheelchair loans', detail: 'Free at Guest Services' },
    ],
    guestServices: {
      /** The occupant "Show me the way" routes to. */
      placeId: 'occ-guest-services',
      placeName: 'Guest Services',
      detail: 'Lost and found, gift cards, and anything else you need.',
    },
    demoNote: 'Demo content: Greenfield Commons is a fictional mall.',
  },
  simulatedVisit: ['occ-cocoa-cart', 'occ-paper-kite-toys', 'occ-tallow-sage'],
}
