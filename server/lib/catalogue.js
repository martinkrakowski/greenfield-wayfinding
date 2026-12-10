// The venue's store catalogue, derived from the venue data into catalogue.json by `npm run venue-data` at the repo root.
// Entries are { id, slug, name, sells, traffic }. The slug is the occupant id without `occ-`; the client keys stops, events
// and the report by the same slug.
const CATALOGUE = require('../catalogue.json');

const SLUGS = new Set(CATALOGUE.map((store) => store.slug));
const BY_ID = new Map(CATALOGUE.map((store) => [store.id, store]));

/** The catalogue as lines for the system prompt: slug, name, what it sells, and [quiet] for low-traffic tenants. */
const catalogueText = () =>
  CATALOGUE.map((store) => `- ${store.slug}: ${store.name}${store.traffic === 'low' ? ' [quiet]' : ''}. Sells: ${store.sells.join(', ')}.`).join('\n');

module.exports = { CATALOGUE, SLUGS, BY_ID, catalogueText };
