import { parseVenue, type Venue } from '@wayfind-sdk/core'
import { greenfieldCommons } from '@wayfind-sdk/fixtures'

let cached: Venue | undefined

/** The Greenfield Commons venue, parsed once and shared. Not used by the app yet (see docs/briefs/sdk-migration.md). */
export function loadCommons(): Venue {
  cached ??= parseVenue(greenfieldCommons)
  return cached
}
