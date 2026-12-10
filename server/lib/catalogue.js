// The mall's store catalogue, generated from src/data/tenants.json into catalogue.json by `npm run catalogue` (scripts/build-catalogue.mjs).
// storeSlug must match src/lib/plan.ts exactly: the client keys stops by the same slug.
const CATALOGUE = require('../catalogue.json');

/** Stable store key shared by client and server: the display name, lower-cased, non-alphanumerics as "-". */
const storeSlug = (displayName) =>
  displayName
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const SLUGS = new Set(CATALOGUE.map((store) => store.slug));

/** The catalogue as lines for the system prompt: slug, name, what it sells, and [quiet] for low-traffic tenants. */
const catalogueText = () =>
  CATALOGUE.map((store) => `- ${store.slug}: ${store.name}${store.traffic === 'low' ? ' [quiet]' : ''}. Sells: ${store.sells.join(', ')}.`).join('\n');

module.exports = { CATALOGUE, SLUGS, storeSlug, catalogueText };
