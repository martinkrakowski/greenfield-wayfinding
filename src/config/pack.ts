import { legacyPack } from '../venues/legacy/pack'
import type { VenuePack } from '../venues/types'

/** The venue pack the app runs on. M6 switches it; until then there is one. */
export const pack: VenuePack = legacyPack
