'use strict';

// Prints the check-in link to encode as the QR at each till:
//   CHECKIN_SECRET=... node scripts/checkin-links.js https://app.example "Soap Stop" "Taco Tuesday"
const { signStoreToken, resolveSecret } = require('../lib/checkin');

const [base, ...stores] = process.argv.slice(2);
const secret = resolveSecret();
if (!base || stores.length === 0 || !secret) {
  console.error('usage: CHECKIN_SECRET=... node scripts/checkin-links.js <app-url> <store name>...');
  process.exit(1);
}
for (const s of stores) console.log(`${s}\t${base.replace(/\/$/, '')}/?checkin=${signStoreToken(s, secret)}`);
