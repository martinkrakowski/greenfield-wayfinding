/**
 * Property configuration. One of these per Greenfield property.
 *
 * The demo map has no parking entrances tagged, so they are mapped here from exterior
 * door IDs. On Greenfield's real maps these should be tagged in Mappedin Maker instead
 * (customer question: who owns entrance/tenant data?).
 */
export type ParkingEntrance = {
  id: string
  label: string
  detail: string
  doorId: string
}

export const venue = {
  name: 'Greenfield Mall',
  mapId: import.meta.env.VITE_MAPPEDIN_MAP_ID,
  parkingEntrances: [
    { id: 'south', label: 'South Parking', detail: 'Main entrance', doorId: 'e_e0b5f38941938197' },
    { id: 'north', label: 'North Parking', detail: 'By Sun Restaurant', doorId: 'e_6ac6a7cacf6332dc' },
    { id: 'east', label: 'East Parking', detail: 'Food court entrance', doorId: 'e_1bb235bf80bdf0b6' },
  ] satisfies ParkingEntrance[],
  /** The mall's time zone, for opening hours (the demo map is in London, Ontario). */
  timeZone: 'America/Toronto',
  /** Average indoor walking speed used for time estimates (m/s). */
  walkingSpeed: 1.2,
  /**
   * Quiet-corridor waypoints (F4), as Mappedin store ids: the frontage of each is a corridor worth
   * walking past. Demo choice (invented). On Greenfield's maps these become tagged corridor nodes
   * in Mappedin Maker, which is the first thing to ask them for.
   */
  corridors: [
    'loc_720d1a1d664b1eac', // Lyn's Bakery
    'loc_67e80086b924b155', // Paper and Stationary
    'loc_c5543b101c771f12', // Soap Stop
    'loc_c888f3cf1c21306d', // Bead Boutique
    'loc_0114a7bc939c7f7e', // Dan's Thrift Shop
  ] as readonly string[],
  /** The scenic route is offered only when it adds at most this many seconds of walking. It is never the default. */
  scenicCapSeconds: 60,
} as const
