'use strict';

// Prints the check-in link to encode as the QR at each till. Takes occupant ids, or --all for every store:
//   CHECKIN_SECRET=... node scripts/checkin-links.js https://app.example occ-cinder-vinyl occ-tallow-sage
//   CHECKIN_SECRET=... node scripts/checkin-links.js https://app.example --all
const { signStoreToken, resolveSecret } = require('../lib/checkin');
const { CATALOGUE, BY_ID } = require('../lib/catalogue');

const [base, ...args] = process.argv.slice(2);
const secret = resolveSecret();
const ids = args.includes('--all') ? CATALOGUE.map((s) => s.id) : args;
if (!base || ids.length === 0 || !secret) {
  console.error('usage: CHECKIN_SECRET=... node scripts/checkin-links.js <app-url> (--all | <occupant id>...)');
  process.exit(1);
}
const unknown = ids.filter((id) => !BY_ID.has(id));
if (unknown.length > 0) {
  console.error(`not in the catalogue: ${unknown.join(', ')}`);
  process.exit(1);
}
for (const id of ids) console.log(`${BY_ID.get(id).name}\t${base.replace(/\/$/, '')}/?checkin=${signStoreToken(id, secret)}`);
