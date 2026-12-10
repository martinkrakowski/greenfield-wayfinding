'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../index');
const { scoreStore, parseNeedsCsv } = require('../lib/needs');

const base = { footfall: 2500, salesTrend: 0, monthsToExpiry: 24 };

test('an expiring lease raises the score', () => {
  const far = scoreStore(base);
  const soon = scoreStore({ ...base, monthsToExpiry: 2 });
  assert.ok(soon.score > far.score);
  assert.equal(soon.reason.includes('lease') || soon.reason.includes('footfall'), true);
  assert.ok(scoreStore({ ...base, monthsToExpiry: -3 }).score <= 1);
});

test('a missing input is left out, so the client uses the bundled tier', () => {
  assert.equal(scoreStore({ ...base, footfall: NaN }), null);
  const out = parseNeedsCsv('map,id,f,s,m\nm1,a,1000,-0.1,3\nm1,b,,0.1,10\nm1,c,abc,0,1\n');
  assert.deepEqual(Object.keys(out.m1), ['a']);
});

const withServer = async (csv, fn, deps = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'needs-'));
  const file = path.join(dir, 'needs.csv');
  fs.writeFileSync(file, csv);
  const app = createApp({ config: {}, needsCsv: file, ...deps });
  const server = await new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`, file);
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
};

const HEADER = 'map,store_id,weekly_footfall,sales_trend,months_to_lease_expiry\n';

test('GET /api/needs serves scores for a map and refuses bad input', async () => {
  await withServer(`${HEADER}m1,a,500,-0.2,1\n`, async (url) => {
    const ok = await fetch(`${url}/api/needs?map=m1`);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.ok(body.needs.a.score > 0.8);
    assert.equal(typeof body.needs.a.reason, 'string');
    assert.equal((await fetch(`${url}/api/needs?map=nope`)).status, 404);
    assert.equal((await fetch(`${url}/api/needs`)).status, 400);
    assert.equal((await fetch(`${url}/api/needs?map=../x`)).status, 400);
  });
});

test('a changed feed is picked up after the cache window, without a restart', async () => {
  let t = 0;
  await withServer(`${HEADER}m1,a,500,-0.2,1\n`, async (url, file) => {
    const first = await (await fetch(`${url}/api/needs?map=m1`)).json();
    fs.writeFileSync(file, `${HEADER}m1,a,6000,0.3,40\n`);
    fs.utimesSync(file, new Date(Date.now() + 5000), new Date(Date.now() + 5000));
    const cached = await (await fetch(`${url}/api/needs?map=m1`)).json();
    assert.equal(cached.needs.a.score, first.needs.a.score);
    t += 10_000;
    const fresh = await (await fetch(`${url}/api/needs?map=m1`)).json();
    assert.ok(fresh.needs.a.score < first.needs.a.score);
  }, { needsTtlMs: 1000, now: () => t });
});

test('an unreadable feed answers 503 unavailable', async () => {
  await withServer(HEADER, async (url, file) => {
    fs.rmSync(file);
    const res = await fetch(`${url}/api/needs?map=m1`);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { code: 'unavailable' });
  });
});
