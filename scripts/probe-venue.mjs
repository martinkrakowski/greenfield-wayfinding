// Dev-only: print the Greenfield Commons entries, levels and a sample route, with the SDK's own
// fixtures. Needs no keys. Run: node scripts/probe-venue.mjs [originPlaceId] [destinationPlaceId]
import { createLocalRouter, localize, parseVenue } from '@wayfind-sdk/core'
import { greenfieldCommons } from '@wayfind-sdk/fixtures'

const ENTRIES = ['op-north-entrance', 'op-east-entrance', 'op-transit-plaza', 'sp-p1-a', 'sp-p1-b']
const origin = process.argv[2] ?? 'op-east-entrance'
const destination = process.argv[3] ?? 'occ-tallow-sage'

const venue = parseVenue(greenfieldCommons)
console.log('levels:', venue.levels.map((l) => `${l.shortName} (${l.ordinal})`).join(', '))
console.log('entries:', ENTRIES.join(', '))
console.log('occupants:', venue.occupants.length)

const router = createLocalRouter(venue)
const modes = [false, true]
const results = await Promise.all(modes.map((accessible) => router.route({ origin, destination, accessible })))
for (const [index, result] of results.entries()) {
  const accessible = modes[index]
  if (!result.ok) {
    console.log(`route ${origin} -> ${destination} (step-free ${accessible}): ${result.reason}`)
    continue
  }
  const { route } = result
  const connectors = route.legs.flatMap((leg) => leg.segments.flatMap((s) => (s.exitVia ? [localize(s.exitVia.name, ['en']) ?? s.exitVia.type] : [])))
  console.log(`route ${origin} -> ${destination} (step-free ${accessible}): ${Math.round(route.distanceM)} m, levels ${route.levelIds.join(' > ')}, via ${connectors.join(', ') || 'none'}`)
}
