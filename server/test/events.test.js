'use strict';

// Tests for POST /api/events and GET /api/events/summary. The real app runs on an ephemeral
// port; each test builds its own app, so the in-memory store and rate limits start empty.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../index');

const SID = 'a1b2c3d4-e5f6-4789-8abc-0123456789ab';
const SID2 = 'b1b2c3d4-e5f6-4789-8abc-0123456789ab';

const withServer = async (deps, fn) => {
  const logs = [];
  const app = createApp({ config: {}, logger: (e) => logs.push(e), ...deps });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(base, logs);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

const post = async (base, body, raw) => {
  const res = await fetch(`${base}/api/events`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: raw !== undefined ? raw : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, json, text, contentType: res.headers.get('content-type') };
};
const summary = async (base) => (await fetch(`${base}/api/events/summary`)).json();
const batch = (events, over = {}) => ({ sid: SID, variant: 'nudged', events, ...over });

test('accepts a valid batch and counts it in the summary', async () => {
  await withServer({}, async (base) => {
    const r = await post(
      base,
      batch([
        { type: 'selection', source: 'discover' },
        { type: 'arrival', source: 'discover', quiet: true },
        { type: 'arrival', source: 'loop', quiet: false },
        { type: 'loop_started' },
        { type: 'loop_completed' },
        { type: 'trip_abandoned' },
        { type: 'discover_tap' },
        { type: 'intent', intent: 'browse' },
      ]),
    );
    assert.equal(r.status, 202);
    assert.deepEqual(r.json, { accepted: 8 });
    const s = await summary(base);
    assert.equal(s.ok, true);
    assert.deepEqual(s.variants.nudged, { sessions: 1, arrivals: 2, quietArrivals: 1 });
    assert.deepEqual(s.variants.holdout, { sessions: 0, arrivals: 0, quietArrivals: 0 });
    assert.deepEqual(s.sources.discover, { selections: 1, arrivals: 1, quietArrivals: 1 });
    assert.deepEqual(s.sources.loop, { selections: 0, arrivals: 1, quietArrivals: 0 });
    assert.deepEqual(s.loop, { started: 1, completed: 1 });
    assert.equal(s.tripsAbandoned, 1);
    assert.equal(s.discoverTaps, 1);
  });
});

test('summary separates the two variants and leaves forced-variant devices out of them', async () => {
  await withServer({}, async (base) => {
    await post(base, batch([{ type: 'arrival', source: 'search', quiet: true }]));
    await post(base, batch([{ type: 'arrival', source: 'search', quiet: false }], { sid: SID2, variant: 'holdout' }));
    await post(base, batch([{ type: 'arrival', source: 'discover', quiet: true }], { sid: SID2, variant: 'holdout', forced: true }));
    const s = await summary(base);
    assert.deepEqual(s.variants.nudged, { sessions: 1, arrivals: 1, quietArrivals: 1 });
    assert.deepEqual(s.variants.holdout, { sessions: 1, arrivals: 1, quietArrivals: 0 });
    assert.equal(s.sources.discover.arrivals, 1);
    assert.equal(s.forcedEvents, 1);
  });
});

test('400 invalid for free text, unknown fields, unknown enum values and bad shapes', async () => {
  await withServer({ eventsRateLimit: 1000 }, async (base) => {
    const bad = [
      batch([{ type: 'arrival', source: 'discover', quiet: true, note: 'free text' }]),
      batch([{ type: 'arrival', source: 'the north entrance', quiet: true }]),
      batch([{ type: 'arrival', source: 'discover', quiet: 'yes' }]),
      batch([{ type: 'arrival', source: 'discover' }]),
      batch([{ type: 'selection', source: 'discover', quiet: true }]),
      batch([{ type: 'intent', intent: 'shoes' }]),
      batch([{ type: 'purchase' }]),
      batch([{ type: '__proto__' }]),
      batch([{ type: 'loop_started', source: 'loop' }]),
      batch(['arrival']),
      batch([]),
      batch([{ type: 'loop_started' }], { variant: 'control' }),
      batch([{ type: 'loop_started' }], { sid: 'not a session id!' }),
      batch([{ type: 'loop_started' }], { sid: 'x'.repeat(200) }),
      batch([{ type: 'loop_started' }], { email: 'a@b.c' }),
      batch([{ type: 'loop_started' }], { forced: 'true' }),
      { sid: SID, variant: 'nudged' },
      [],
      'text',
    ];
    for (const body of bad) {
      const r = await post(base, body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.deepEqual(r.json, { code: 'invalid' });
    }
    assert.equal((await post(base, null, '{not json')).status, 400);
    const s = await summary(base);
    assert.equal(s.events, 0);
  });
});

test('a batch over 20 events is refused whole', async () => {
  await withServer({}, async (base) => {
    const ok = Array.from({ length: 20 }, () => ({ type: 'loop_started' }));
    assert.equal((await post(base, batch(ok))).status, 202);
    const r = await post(base, batch([...ok, { type: 'loop_started' }]));
    assert.equal(r.status, 400);
    assert.equal((await summary(base)).loop.started, 20);
  });
});

test('a body over 4kb is refused with 400 and stores nothing', async () => {
  await withServer({}, async (base) => {
    const r = await post(base, null, JSON.stringify({ ...batch([{ type: 'loop_started' }]), pad: 'x'.repeat(5000) }));
    assert.equal(r.status, 400);
    assert.deepEqual(r.json, { code: 'invalid' });
    assert.equal((await summary(base)).events, 0);
  });
});

test('rate limit: 429 rate-limited after the per-minute allowance', async () => {
  await withServer({ eventsRateLimit: 3 }, async (base) => {
    for (let i = 0; i < 3; i += 1) assert.equal((await post(base, batch([{ type: 'loop_started' }]))).status, 202);
    const r = await post(base, batch([{ type: 'loop_started' }]));
    assert.equal(r.status, 429);
    assert.deepEqual(r.json, { code: 'rate-limited' });
    assert.equal((await summary(base)).loop.started, 3);
  });
});

test('the store is capped: the oldest events are dropped', async () => {
  await withServer({ eventsCap: 5 }, async (base) => {
    await post(base, batch(Array.from({ length: 4 }, () => ({ type: 'loop_started' }))));
    await post(base, batch(Array.from({ length: 4 }, () => ({ type: 'loop_completed' }))));
    const s = await summary(base);
    assert.equal(s.events, 5);
    assert.equal(s.cap, 5);
    assert.deepEqual(s.loop, { started: 1, completed: 4 });
  });
});

test('the log line carries a count, never the session id or event content', async () => {
  await withServer({}, async (base, logs) => {
    await post(base, batch([{ type: 'arrival', source: 'discover', quiet: true }]));
    const line = JSON.stringify(logs);
    assert.ok(line.includes('"accepted":1'));
    assert.ok(!line.includes(SID));
    assert.ok(!line.includes('discover'));
  });
});

test('summary is empty and ok before any event', async () => {
  await withServer({}, async (base) => {
    const s = await summary(base);
    assert.equal(s.ok, true);
    assert.equal(s.events, 0);
    assert.equal(s.variants.nudged.arrivals, 0);
  });
});

test('counts route variants and refuses an unknown one', async () => {
  await withServer({}, async (base) => {
    const ok = await post(base, batch([{ type: 'route_variant', route: 'scenic' }, { type: 'route_variant', route: 'direct' }, { type: 'route_variant', route: 'direct' }]));
    assert.equal(ok.status, 202);
    assert.deepEqual((await summary(base)).routes, { direct: 2, scenic: 1 });
    assert.equal((await post(base, batch([{ type: 'route_variant', route: 'shortcut' }]))).status, 400);
    assert.equal((await post(base, batch([{ type: 'route_variant' }]))).status, 400);
    assert.equal((await post(base, batch([{ type: 'route_variant', route: 'scenic', extra: 1 }]))).status, 400);
    assert.deepEqual((await summary(base)).routes, { direct: 2, scenic: 1 });
  });
});
