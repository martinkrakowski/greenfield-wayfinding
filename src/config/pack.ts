import type { VenuePack } from '../venues/types'

/** Only the pack the build asks for is imported, so one venue's data ships per build. */
async function loadPack(): Promise<VenuePack> {
  if (import.meta.env.VITE_VENUE === 'legacy') return (await import('../venues/legacy/pack')).legacyPack
  return (await import('../venues/commons/pack')).commonsPack
}

/** The venue pack the app runs on: Greenfield Commons by default; `VITE_VENUE=legacy` selects the old venue until it is removed. */
export const pack: VenuePack = await loadPack()
