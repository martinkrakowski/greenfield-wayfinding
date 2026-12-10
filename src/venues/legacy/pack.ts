import data from '../../data/tenants.json'
import type { TenantRecord, VenuePack } from '../types'

/** The bundled demo venue: the hosted map's own tenants. All copy and data here is invented for the demo. */
const MAP_ID: string = import.meta.env.VITE_MAPPEDIN_MAP_ID

const maps = data as unknown as Record<string, Record<string, TenantRecord>>
/** The records for this property's map; the demo's single map when the env map id is not in the file. */
const records: Record<string, TenantRecord> = maps[MAP_ID] ?? Object.values(maps)[0] ?? {}

/**
 * The demo map has no parking entrances tagged, so they are mapped here from exterior door ids.
 * Quiet-corridor waypoints are store ids: the frontage of each is a corridor worth walking past.
 */
export const legacyPack: VenuePack = {
  venue: {
    name: 'Greenfield Mall',
    mapId: MAP_ID,
    parkingEntrances: [
      { id: 'south', label: 'South Parking', detail: 'Main entrance', placeId: 'e_e0b5f38941938197' },
      { id: 'north', label: 'North Parking', detail: 'By Sun Restaurant', placeId: 'e_6ac6a7cacf6332dc' },
      { id: 'east', label: 'East Parking', detail: 'Food court entrance', placeId: 'e_1bb235bf80bdf0b6' },
    ],
    /** The mall's time zone, for opening hours (the demo map is in London, Ontario). */
    timeZone: 'America/Toronto',
    walkingSpeed: 1.2,
    corridors: [
      'loc_720d1a1d664b1eac', // Lyn's Bakery
      'loc_67e80086b924b155', // Paper and Stationary
      'loc_c5543b101c771f12', // Soap Stop
      'loc_c888f3cf1c21306d', // Bead Boutique
      'loc_0114a7bc939c7f7e', // Dan's Thrift Shop
    ],
    scenicCapSeconds: 60,
  },
  tenants: Object.values(records),
  promotions: {
  'loc_c888f3cf1c21306d': { sponsored: true, promo: { kind: 'event', text: 'Bracelet workshop, Sat 1 pm', days: [6] } },
  'loc_c5543b101c771f12': { sponsored: true, promo: { kind: 'offer', text: '2 for 1 on bath bombs', days: [1, 6] } },
  'loc_eefe09d06b5f2159': { promo: { kind: 'event', text: 'Kids’ craft hour, Sun 11 am', days: [0] } },
  'loc_720d1a1d664b1eac': { sponsored: true, promo: { kind: 'offer', text: 'Free cookie with any coffee', until: '11:00' } },
  'loc_67e80086b924b155': { promo: { kind: 'offer', text: '20% off notebooks', ends: '2027-06-30' } },
  'loc_1da6e21ec4c7237e': { promo: { kind: 'offer', text: 'Free sample at the counter' } },
  },
  listings: [
  { id: 'ev-beads', store: 'loc_c888f3cf1c21306d', kind: 'event', title: 'Bracelet-making workshop', detail: 'All materials included. Ages 8 and up.', day: 6, time: '13:00' },
  { id: 'ev-craft', store: 'loc_eefe09d06b5f2159', kind: 'event', title: 'Kids’ craft hour', detail: 'Drop in, free. A grown-up stays with under-6s.', day: 0, time: '11:00' },
  { id: 'ev-bbq', store: 'loc_de85034f1b1594be', kind: 'event', title: 'Kimchi tasting', detail: 'Three house kimchis, free while they last.', day: 5, time: '17:00' },
  { id: 'of-soap', store: 'loc_c5543b101c771f12', kind: 'offer', title: '2 for 1 on bath bombs', days: [1, 6] },
  { id: 'of-lyn', store: 'loc_720d1a1d664b1eac', kind: 'offer', title: 'Free cookie with any coffee', until: '11:00' },
  { id: 'of-paper', store: 'loc_67e80086b924b155', kind: 'offer', title: '20% off notebooks', ends: '2027-06-30' },
  { id: 'of-candy', store: 'loc_1da6e21ec4c7237e', kind: 'offer', title: 'Free sample at the counter' },
  { id: 'cp-thrift', store: 'loc_0114a7bc939c7f7e', kind: 'coupon', title: '$5 off a $25 purchase', detail: 'One per visit. Not valid with other offers.', code: 'GREEN5', ends: '2027-06-30' },
  { id: 'cp-taco', store: 'loc_a9f33ca89f0abc2d', kind: 'coupon', title: 'Free drink with any combo', detail: 'Dine-in or takeaway.', code: 'TACODRINK', ends: '2027-06-30' },
  { id: 'cp-tools', store: 'loc_aa4f9798fa14643b', kind: 'coupon', title: '15% off paint', detail: 'Excludes sale items.', code: 'PAINT15', ends: '2027-06-30' },
  ],
  about: {
  welcome: 'Welcome to Greenfield Mall',
  intro:
    'Over 20 shops, a sunny food court and everything you need for the week, all on one easy level. Find a store, get walking directions from where you parked, and we’ll remember the way back to your car.',
  hours: [
    { days: 'Monday – Saturday', time: '10:00 am – 9:00 pm' },
    { days: 'Sunday', time: '11:00 am – 6:00 pm' },
    { days: 'Food court', time: 'Opens 8:00 am daily' },
  ],
  hoursNote: 'Holiday hours vary; some stores keep their own hours.',
  amenities: [
    { icon: '🚻', label: 'Washrooms', detail: 'Next to Dan’s Thrift Shop, with a family room' },
    { icon: '♿', label: 'Step-free routes', detail: 'Turn on “Step-free route” in directions' },
    { icon: '📶', label: 'Free Wi-Fi', detail: 'Join “Greenfield-Guest”, no password' },
    { icon: '🛒', label: 'Stroller & wheelchair loans', detail: 'Free at Mall Reception' },
  ],
  guestServices: {
    /** Must match a place name in the map's directory, so "Show me the way" can route there. */
    placeName: 'Mall Reception',
    detail: 'Lost and found, gift cards, and anything else you need.',
  },
  demoNote: 'Demo content: Greenfield Mall is a fictional mall.',
},
  simulatedVisit: ['loc_a9f33ca89f0abc2d', 'loc_04d18ba32e87137a', 'loc_c5543b101c771f12'], // Taco Tuesday, Gamespot, Soap Stop
}
