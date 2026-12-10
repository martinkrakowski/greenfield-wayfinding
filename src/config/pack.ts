import type { VenuePack } from '../venues/types'

/** Only the pack the build asks for is imported, so one venue's data ships per build. */
async function loadPack(): Promise<VenuePack> {
  if (import.meta.env.VITE_VENUE === 'commons') return (await import('../venues/commons/pack')).commonsPack
  return (await import('../venues/legacy/pack')).legacyPack
}

/** The venue pack the app runs on: `VITE_VENUE=commons` selects Greenfield Commons, anything else the legacy venue. */
export const pack: VenuePack = await loadPack()
