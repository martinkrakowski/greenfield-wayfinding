'use strict';

// Signed store tokens for the till QR codes. A token is `<base64url occupant id>.<base64url HMAC>`;
// the HMAC (SHA-256) is over the occupant id with a server-held secret, so a token cannot be
// made up for a store without it. The token carries no shopper data and does not expire: it is a
// static code printed at the till, and replay is bounded by the one-redemption-per-device-per-day
// rule in routes/redeem.js, not by the token.
const crypto = require('node:crypto');

const MAX_STORE = 80;
const b64 = (buf) => Buffer.from(buf).toString('base64url');

/** The signing secret: the injected one, CHECKIN_SECRET, or a fixed demo value outside production. */
const resolveSecret = (injected) => {
  if (injected) return injected;
  if (process.env.CHECKIN_SECRET) return process.env.CHECKIN_SECRET;
  return process.env.NODE_ENV === 'production' ? undefined : 'greenfield-demo-checkin-secret';
};

const sign = (store, secret) => crypto.createHmac('sha256', secret).update(store).digest();

/** The token for a store (its occupant id), to print as a QR at the till. */
const signStoreToken = (store, secret) => `${b64(store)}.${b64(sign(store, secret))}`;

/** The occupant id a token is signed for, or null when it is malformed or the signature is wrong. */
const verifyStoreToken = (token, secret) => {
  if (typeof token !== 'string' || token.length > 300 || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return null;
  const store = Buffer.from(parts[0], 'base64url').toString('utf8');
  if (!store || store.length > MAX_STORE) return null;
  const given = Buffer.from(parts[1], 'base64url');
  const want = sign(store, secret);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return null;
  return store;
};

module.exports = { signStoreToken, verifyStoreToken, resolveSecret };
