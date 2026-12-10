// GET /api/report and GET /api/report.csv: the leasing dashboard's weekly numbers per tenant, from
// the measurement events (routes/events.js) and the verified check-ins (routes/redeem.js). Per
// tenant per mall week (Monday start): impressions (the browsing loop showed it), taps (it was
// chosen), arrivals, verified arrivals (a till check-in) and lift against the holdout: arrivals
// per nudged device minus arrivals per holdout device that week. Every quiet tenant in the
// catalogue is listed every week, with zeros when nothing happened. Behind a shared secret
// (REPORT_SECRET), sent in the `x-report-secret` header and never in a URL. Without a secret the
// report is unavailable (503).
const crypto = require('node:crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const { ipKey } = require('../lib/prompt-gate');
const { CATALOGUE } = require('../lib/catalogue');

const MALL_TZ = 'America/Toronto';
const DAY_MS = 24 * 60 * 60 * 1000;

const mallDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: MALL_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

/** The Monday ("YYYY-MM-DD") of the mall-local week containing `ms`. */
const weekOf = (ms) => {
  const [y, m, d] = mallDate(ms).split('-').map(Number);
  const day = Date.UTC(y, m - 1, d);
  const sinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  return new Date(day - sinceMonday * DAY_MS).toISOString().slice(0, 10);
};

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
const secretMatches = (given, want) => typeof given === 'string' && crypto.timingSafeEqual(digest(given), digest(want));

const blank = (week, slug, name, quiet) => ({
  week,
  slug,
  name,
  quiet,
  impressions: 0,
  taps: 0,
  arrivals: 0,
  verified: 0,
  nudgedArrivals: 0,
  holdoutArrivals: 0,
});

const perDevice = (arrivals, sessions) => arrivals / sessions;

/** Lift in arrivals per device, or null until both groups had a device that week. */
const liftOf = (row, sessions) => {
  if (!sessions.nudged || !sessions.holdout) return null;
  const lift = perDevice(row.nudgedArrivals, sessions.nudged) - perDevice(row.holdoutArrivals, sessions.holdout);
  return Math.round(lift * 1000) / 1000;
};

const COUNTERS = {
  impression: (row) => {
    row.impressions += 1;
  },
  selection: (row) => {
    row.taps += 1;
  },
  arrival: (row, e) => {
    row.arrivals += 1;
    if (e.forced) return;
    if (e.variant === 'nudged') row.nudgedArrivals += 1;
    else row.holdoutArrivals += 1;
  },
};

/** Rows and per-week device sets, created on first use. */
const makeTally = () => {
  const names = new Map(CATALOGUE.map((c) => [c.slug, c]));
  const rows = new Map();
  const sessions = new Map();
  const rowFor = (week, slug) => {
    const key = `${week}|${slug}`;
    if (!rows.has(key)) {
      const c = names.get(slug);
      rows.set(key, blank(week, slug, c ? c.name : slug, c ? c.traffic === 'low' : false));
    }
    return rows.get(key);
  };
  const weekSessions = (week) => {
    if (!sessions.has(week)) sessions.set(week, { nudged: new Set(), holdout: new Set() });
    return sessions.get(week);
  };
  return { rows, rowFor, weekSessions };
};

const addEvent = (tally, e) => {
  const week = weekOf(e.at);
  if (!e.forced) tally.weekSessions(week)[e.variant].add(e.sid);
  if (e.store && COUNTERS[e.type]) COUNTERS[e.type](tally.rowFor(week, e.store), e);
  return week;
};

const addCheckin = (tally, r) => {
  const week = weekOf(r.at);
  if (r.store && !r.forced) tally.rowFor(week, r.store).verified += 1;
  return week;
};

const finish = (tally) =>
  [...tally.rows.values()]
    .map((row) => {
      const s = tally.weekSessions(row.week);
      return { ...row, lift: liftOf(row, { nudged: s.nudged.size, holdout: s.holdout.size }) };
    })
    .sort((a, b) => b.week.localeCompare(a.week) || b.impressions - a.impressions || a.name.localeCompare(b.name));

/** The report from stored events and check-ins. Pure, so tests can feed it records. */
const buildReport = (events, checkins, nowMs) => {
  const tally = makeTally();
  const weeks = new Set([weekOf(nowMs)]);
  for (const e of events) weeks.add(addEvent(tally, e));
  for (const r of checkins) weeks.add(addCheckin(tally, r));
  const quiet = CATALOGUE.filter((c) => c.traffic === 'low');
  for (const week of weeks) for (const c of quiet) tally.rowFor(week, c.slug);
  return { ok: true, weeks: [...weeks].sort((a, b) => b.localeCompare(a)), rows: finish(tally) };
};

const CSV_COLUMNS = ['week', 'slug', 'name', 'quiet', 'impressions', 'taps', 'arrivals', 'verified', 'nudgedArrivals', 'holdoutArrivals', 'lift'];

/** One CSV cell: quoted when needed, and a leading formula character is defused for spreadsheets. */
const cell = (v) => {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

const toCsv = (report) => [CSV_COLUMNS.join(','), ...report.rows.map((r) => CSV_COLUMNS.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';

const createReportRouter = (deps = {}) => {
  const secret = deps.reportSecret || process.env.REPORT_SECRET || undefined;
  const clock = deps.now || (() => new Date());
  const router = express.Router();

  const limit = rateLimit({
    windowMs: 60 * 1000,
    limit: deps.reportRateLimit || 30,
    keyGenerator: (req) => ipKey(req.ip),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({ code: 'rate-limited' }),
  });

  const guard = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!secret) return res.status(503).json({ code: 'unavailable' });
    if (!secretMatches(req.get('x-report-secret'), secret)) return res.status(401).json({ code: 'unauthorized' });
    return next();
  };

  const report = () => buildReport(deps.events || [], deps.checkins || [], clock().getTime());

  router.get('/report', limit, guard, (req, res) => res.json(report()));
  router.get('/report.csv', limit, guard, (req, res) => {
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="leasing-report.csv"');
    res.send(toCsv(report()));
  });

  return router;
};

module.exports = { createReportRouter, buildReport, toCsv, weekOf };
