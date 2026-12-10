// Writes server/catalogue.json from src/data/tenants.json (the single source of truth).
// Run: npm run catalogue. The server test fails if the committed file differs from this output.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('..', import.meta.url)
export const TENANTS_PATH = fileURLToPath(new URL('src/data/tenants.json', root))
export const CATALOGUE_PATH = fileURLToPath(new URL('server/catalogue.json', root))

/** Must match storeSlug in src/lib/plan.ts and server/lib/catalogue.js exactly. */
const storeSlug = (name) =>
  name.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** The catalogue text for one map (the first in the file, the demo's only one), in the file's record order. */
export function buildCatalogue(tenantsJson) {
  const [records] = Object.values(tenantsJson)
  const entries = Object.values(records).map((r) => ({ slug: storeSlug(r.name), name: r.name, sells: r.sells, traffic: r.need.tier }))
  return JSON.stringify(entries, null, 2) + '\n'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(CATALOGUE_PATH, buildCatalogue(JSON.parse(readFileSync(TENANTS_PATH, 'utf8'))))
  console.log(`wrote ${CATALOGUE_PATH}`)
}
