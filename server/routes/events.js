// POST /api/events and GET /api/events/summary: anonymous measurement events.
// An event is a fixed enum shape with no free text: the random per-device session id, the
// variant (nudged or holdout), an event type and, for some, a source, a quiet flag or an intent.
// Anything else is refused whole. Events live in memory in a capped list (oldest dropped), so a
// restart clears them; the summary is computed from that list. Nothing is logged but counts.
const express = require('express');
const rateLimit = require('express-rate-limit');
const { ipKey } = require('../lib/prompt-gate');

const MAX_BODY = '4kb';
const MAX_BATCH = 20;
const DEFAULT_CAP = 10_000;
const SID = /^[A-Za-z0-9-]{16,40}$/;
const STORE = /^[a-z0-9-]{1,64}$/;

const VARIANTS = ['nudged', 'holdout'];
const SOURCES = ['discover', 'loop', 'nearby', 'sponsored', 'deals', 'planner', 'search', 'map'];
const INTENTS = ['browse', 'bite', 'gift', 'kids', 'errand'];
const ROUTES = ['direct', 'scenic'];
// Which optional fields each event type needs (`true`) or allows (`false`); the rest are refused.
const TYPES = {
  selection: { source: true, store: false },
  arrival: { source: true, quiet: true, store: false },
  impression: { store: true },
  discover_tap: {},
  loop_started: {},
  loop_completed: {},
  trip_abandoned: {},
  intent: { intent: true },
  route_variant: { route: true },
};

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasOnly = (obj, keys) => Object.keys(obj).every((k) => keys.includes(k));

/** A validated event, or null. Never copies a field that is not in the schema. */
const parseEvent = (raw) => {
  if (!isPlainObject(raw) || typeof raw.type !== 'string' || !Object.hasOwn(TYPES, raw.type)) return null;
  const spec = TYPES[raw.type];
  if (!hasOnly(raw, ['type', ...Object.keys(spec)])) return null;
  const out = { type: raw.type };
  if (spec.source) {
    if (!SOURCES.includes(raw.source)) return null;
    out.source = raw.source;
  }
  if (spec.quiet) {
    if (typeof raw.quiet !== 'boolean') return null;
    out.quiet = raw.quiet;
  }
  if (spec.route) {
    if (!ROUTES.includes(raw.route)) return null;
    out.route = raw.route;
  }
  if (Object.hasOwn(spec, 'store') && (spec.store || raw.store !== undefined)) {
    if (typeof raw.store !== 'string' || !STORE.test(raw.store)) return null;
    out.store = raw.store;
  }
  if (spec.intent) {
    if (!INTENTS.includes(raw.intent)) return null;
    out.intent = raw.intent;
  }
  return out;
};

/** A validated batch `{ sid, variant, forced?, events }`, or null. */
const parseBatch = (body) => {
  if (!isPlainObject(body) || !hasOnly(body, ['sid', 'variant', 'forced', 'events'])) return null;
  if (typeof body.sid !== 'string' || !SID.test(body.sid)) return null;
  if (!VARIANTS.includes(body.variant)) return null;
  if (body.forced !== undefined && typeof body.forced !== 'boolean') return null;
  if (!Array.isArray(body.events) || body.events.length < 1 || body.events.length > MAX_BATCH) return null;
  const events = [];
  for (const raw of body.events) {
    const e = parseEvent(raw);
    if (!e) return null;
    events.push(e);
  }
  return { sid: body.sid, variant: body.variant, forced: body.forced === true, events };
};

const share = (c) => (c.arrivals ? c.quietArrivals / c.arrivals : 0);

/**
 * Counts from a list of stored events. Lift inputs (`variants`) leave out events from devices
 * where a demo setting forced the variant; `sources` counts every arrival.
 */
const summarize = (list, cap) => {
  const variants = {};
  for (const v of VARIANTS) variants[v] = { sessions: 0, arrivals: 0, quietArrivals: 0 };
  const sessions = { nudged: new Set(), holdout: new Set() };
  const sources = {};
  for (const s of SOURCES) sources[s] = { selections: 0, arrivals: 0, quietArrivals: 0 };
  const loop = { started: 0, completed: 0 };
  let tripsAbandoned = 0;
  let discoverTaps = 0;
  const routes = { direct: 0, scenic: 0 };
  let forcedEvents = 0;
  for (const e of list) {
    if (e.forced) forcedEvents += 1;
    else sessions[e.variant].add(e.sid);
    if (e.type === 'arrival') {
      if (!e.forced) {
        variants[e.variant].arrivals += 1;
        if (e.quiet) variants[e.variant].quietArrivals += 1;
      }
      sources[e.source].arrivals += 1;
      if (e.quiet) sources[e.source].quietArrivals += 1;
    } else if (e.type === 'selection') sources[e.source].selections += 1;
    else if (e.type === 'loop_started') loop.started += 1;
    else if (e.type === 'loop_completed') loop.completed += 1;
    else if (e.type === 'trip_abandoned') tripsAbandoned += 1;
    else if (e.type === 'discover_tap') discoverTaps += 1;
    else if (e.type === 'route_variant' && !e.forced) routes[e.route] += 1;
  }
  for (const v of VARIANTS) variants[v].sessions = sessions[v].size;
  return { ok: true, events: list.length, cap, forcedEvents, variants, sources, loop, tripsAbandoned, discoverTaps, routes };
};

const createEventsRouter = (deps = {}) => {
  const cap = deps.eventsCap || DEFAULT_CAP;
  const log = deps.logger || ((entry) => console.log(JSON.stringify(entry)));
  const clock = deps.now || (() => new Date());
  const store = [];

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

  // The limiter runs before the body is read, so a flood is refused without parsing anything.
  router.post('/events', limit(deps.eventsRateLimit || 30), express.json({ limit: MAX_BODY }), (req, res) => {
    const batch = parseBatch(req.body);
    if (!batch) return res.status(400).json({ code: 'invalid' });
    const at = clock().getTime();
    for (const e of batch.events) store.push({ ...e, sid: batch.sid, variant: batch.variant, forced: batch.forced, at });
    if (store.length > cap) store.splice(0, store.length - cap);
    log({ event: 'events', accepted: batch.events.length });
    return res.status(202).json({ accepted: batch.events.length });
  });

  router.get('/events/summary', limit(60), (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(summarize(store, cap));
  });

  // The stored events, for the leasing report. Read-only by convention; the same array the summary reads.
  router.records = store;
  return router;
};

module.exports = { createEventsRouter, parseBatch, parseEvent, summarize, SOURCES, VARIANTS, MAX_BATCH };
