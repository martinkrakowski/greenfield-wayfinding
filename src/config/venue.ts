import { pack } from './pack'

export type { ParkingEntrance } from '../venues/types'

/** Property configuration: one per Greenfield property, read from the active venue pack. */
export const venue = pack.venue
