'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../index');
const { CATALOGUE } = require('../lib/catalogue');
const { buildReport, toCsv, weekOf } = require('../routes/report');
const { MAX_BATCH } = require('../routes/events');

const SECRET = 'report-test-secret';
const SIDS = ['a1b2c3d4-e5f6-4789-8abc-0123456789a1', 'a1b2c3d4-e5f6-4789-8abc-0123456789a2', 'a1b2c3d4-e5f6-4789-8abc-0123456789a3'];
const QUIET = CATALOGUE.filter((c) => c.traffic === 'low');
const MONDAY = Date.parse('2026-12-07T15:00:00Z');

const withServer = async (deps, fn) => {
  const app = createApp({ config: {}, logger: () => undefined, now: () => new Date(MONDAY), reportSecret: SECRET, ...deps });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

const post = (base, sid, variant, events) =>
  fetch(`${base}/api/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sid, variant, events }) });
const get = (base, path, secret) => fetch(`${base}${path}`, { headers: secret ? { 'x-report-secret': secret } : {} });

test('weeks start on Monday, mall time', () => {
  assert.equal(weekOf(MONDAY), '2026-12-07');
  assert.equal(weekOf(Date.parse('2026-12-13T23:30:00-05:00')), '2026-12-07');
  assert.equal(weekOf(Date.parse('2026-12-14T00:30:00-05:00')), '2026-12-14');
});

test('the report lists every quiet tenant, and counts impressions, taps, arrivals, verified and lift', () => {
  const at = MONDAY;
  const a = QUIET[0].slug;
  const events = [
    { type: 'impression', store: a, sid: SIDS[0], variant: 'nudged', forced: false, at },
    { type: 'selection', source: 'loop', store: a, sid: SIDS[0], variant: 'nudged', forced: false, at },
    { type: 'arrival', source: 'loop', quiet: true, store: a, sid: SIDS[0], variant: 'nudged', forced: false, at },
    { type: 'arrival', source: 'map', quiet: true, store: a, sid: SIDS[1], variant: 'nudged', forced: false, at },
    { type: 'discover_tap', sid: SIDS[2], variant: 'holdout', forced: false, at },
  ];
  const report = buildReport(events, [{ store: a, forced: false, at }, { store: a, forced: true, at }], MONDAY);
  const week = report.rows.filter((r) => r.week === '2026-12-07');
  assert.equal(week.length, QUIET.length);
  const row = week.find((r) => r.slug === a);
  assert.deepEqual([row.impressions, row.taps, row.arrivals, row.verified], [1, 1, 2, 1]);
  // 2 arrivals over 2 nudged devices, 0 over 1 holdout device.
  assert.equal(row.lift, 1);
  assert.equal(week.find((r) => r.slug !== a).lift, 0);
  assert.equal(buildReport([], [], MONDAY).rows.every((r) => r.lift === null), true);
});

test('the report and the CSV are refused without the secret, and unavailable without one configured', async () => {
  await withServer({}, async (base) => {
    assert.equal((await get(base, '/api/report')).status, 401);
    assert.equal((await get(base, '/api/report', 'wrong')).status, 401);
    assert.equal((await get(base, '/api/report.csv', 'wrong')).status, 401);
    assert.equal((await get(base, `/api/report?secret=${SECRET}`)).status, 401);
  });
  const prior = process.env.REPORT_SECRET;
  delete process.env.REPORT_SECRET;
  try {
    await withServer({ reportSecret: undefined }, async (base) => {
      assert.equal((await get(base, '/api/report', SECRET)).status, 503);
    });
  } finally {
    if (prior !== undefined) process.env.REPORT_SECRET = prior;
  }
});

test('events posted with a store show up in the report; ten simulated loops reach all quiet tenants', async () => {
  await withServer({}, async (base) => {
    for (let i = 0; i < 10; i += 1) {
      const events = QUIET.map((c) => ({ type: 'impression', store: c.slug }));
      for (let at = 0; at < events.length; at += MAX_BATCH) {
        assert.equal((await post(base, SIDS[0], 'nudged', events.slice(at, at + MAX_BATCH))).status, 202);
      }
    }
    const res = await get(base, '/api/report', SECRET);
    assert.equal(res.status, 200);
    const body = await res.json();
    const rows = body.rows.filter((r) => r.week === '2026-12-07' && r.quiet);
    assert.equal(rows.length, QUIET.length);
    assert.ok(rows.every((r) => r.impressions === 10));
    const csv = await (await get(base, '/api/report.csv', SECRET)).text();
    assert.match(csv, /^week,slug,name,quiet,impressions,/);
    assert.equal(csv.trim().split('\r\n').length, body.rows.length + 1);
  });
});

test('events refuse a malformed store, and an impression needs one', async () => {
  await withServer({}, async (base) => {
    assert.equal((await post(base, SIDS[0], 'nudged', [{ type: 'impression' }])).status, 400);
    assert.equal((await post(base, SIDS[0], 'nudged', [{ type: 'impression', store: 'Bad Store!' }])).status, 400);
    assert.equal((await post(base, SIDS[0], 'nudged', [{ type: 'selection', source: 'loop', store: 'x'.repeat(65) }])).status, 400);
    assert.equal((await post(base, SIDS[0], 'nudged', [{ type: 'selection', source: 'loop' }])).status, 202);
    assert.equal((await post(base, SIDS[0], 'nudged', [{ type: 'discover_tap', store: 'soap-stop' }])).status, 400);
  });
});

test('CSV cells are quoted and spreadsheet formulas are defused', () => {
  const csv = toCsv({ rows: [{ week: '2026-12-07', slug: 's', name: '=SUM(A1)', quiet: true, impressions: 0, taps: 0, arrivals: 0, verified: 0, nudgedArrivals: 0, holdoutArrivals: 0, lift: null }] });
  assert.match(csv, /'=SUM\(A1\)/);
  assert.match(toCsv({ rows: [{ name: 'a,"b"' }] }), /"a,""b"""/);
});
