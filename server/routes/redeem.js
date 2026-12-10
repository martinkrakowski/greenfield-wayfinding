// POST /api/redeem and GET /api/redeem/summary: verified check-ins from a till QR code.
// The shopper scans a static code at the till; the app opens at `?checkin=<token>` and posts the
// token here with the session's anonymous id, variant and the surface the store was chosen from.
// A valid token is a verified arrival; a coupon redemption is also counted when the shopper
// had a coupon to redeem there. One check-in per device per mall day; a second is refused.
// Records live in memory (a restart clears them) and hold no free text.
const express = require('express');
const rateLimit = require('express-rate-limit');
const { ipKey } = require('../lib/prompt-gate');
const { resolveSecret, verifyStoreToken } = require('../lib/checkin');
const { SOURCES, VARIANTS } = require('./events');
const { BY_ID } = require('../lib/catalogue');

const MAX_BODY = '2kb';
const DEFAULT_CAP = 10_000;
const SID = /^[A-Za-z0-9-]{16,40}$/;
const MALL_TZ = 'America/Toronto';

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The mall-local date, "YYYY-MM-DD". */
const mallDate = (now) => new Intl.DateTimeFormat('en-CA', { timeZone: MALL_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const parseBody = (body) => {
  if (!isPlainObject(body)) return null;
  if (!Object.keys(body).every((k) => ['token', 'sid', 'variant', 'forced', 'source', 'coupon'].includes(k))) return null;
  if (typeof body.token !== 'string' || typeof body.sid !== 'string' || !SID.test(body.sid)) return null;
  if (!VARIANTS.includes(body.variant)) return null;
  if (body.forced !== undefined && typeof body.forced !== 'boolean') return null;
  if (body.coupon !== undefined && typeof body.coupon !== 'boolean') return null;
  if (body.source !== undefined && !SOURCES.includes(body.source)) return null;
  return { token: body.token, sid: body.sid, variant: body.variant, forced: body.forced === true, coupon: body.coupon === true, source: body.source || 'map' };
};

const summarize = (list, cap) => {
  const verified = { nudged: 0, holdout: 0 };
  const redemptions = { nudged: 0, holdout: 0 };
  const sources = Object.fromEntries(SOURCES.map((s) => [s, 0]));
  let forced = 0;
  for (const r of list) {
    sources[r.source] += 1;
    if (r.forced) {
      forced += 1;
      continue;
    }
    verified[r.variant] += 1;
    if (r.coupon) redemptions[r.variant] += 1;
  }
  return { ok: true, checkins: list.length, cap, forcedCheckins: forced, verified, redemptions, sources };
};

const createRedeemRouter = (deps = {}) => {
  const cap = deps.redeemCap || DEFAULT_CAP;
  const secret = resolveSecret(deps.checkinSecret);
  const clock = deps.now || (() => new Date());
  const log = deps.logger || ((entry) => console.log(JSON.stringify(entry)));
  const store = [];
  // `sid|day` keys seen on the current mall day; cleared when the day turns over.
  let seenDay = '';
  let seen = new Set();

  const router = express.Router();
  const limit = (n) =>
    rateLimit({
      windowMs: 60 * 1000,
      limit: n,
      keyGenerator: (req) => ipKey(req.ip),
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res) => res.status(429).json({ code: 'rate-limited' }),
    });

  router.post('/redeem', limit(deps.redeemRateLimit || 20), express.json({ limit: MAX_BODY }), (req, res) => {
    if (!secret) return res.status(503).json({ code: 'unavailable' });
    const body = parseBody(req.body);
    if (!body) return res.status(400).json({ code: 'invalid' });
    // A token is signed for an occupant id; an id the catalogue does not hold (every old-venue code) is refused.
    const storeId = verifyStoreToken(body.token, secret);
    const entry = storeId ? BY_ID.get(storeId) : undefined;
    if (!entry) return res.status(403).json({ code: 'invalid-token' });
    const day = mallDate(clock());
    if (day !== seenDay) {
      seenDay = day;
      seen = new Set();
    }
    const key = `${body.sid}|${day}`;
    if (seen.has(key)) return res.status(409).json({ code: 'already-redeemed' });
    seen.add(key);
    store.push({ sid: body.sid, variant: body.variant, forced: body.forced, source: body.source, coupon: body.coupon, day, store: entry.slug, at: clock().getTime() });
    if (store.length > cap) store.splice(0, store.length - cap);
    log({ event: 'redeem', accepted: 1 });
    return res.status(200).json({ ok: true, id: entry.id, store: entry.name, status: 'redeemed' });
  });

  router.get('/redeem/summary', limit(60), (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(summarize(store, cap));
  });

  // The stored check-ins, for the leasing report.
  router.records = store;
  return router;
};

module.exports = { createRedeemRouter, parseBody, summarize };
