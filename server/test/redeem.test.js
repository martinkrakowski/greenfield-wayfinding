'use strict';

// Tests for POST /api/redeem and GET /api/redeem/summary, on the real app with an injected
// secret and clock.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../index');
const { signStoreToken } = require('../lib/checkin');

const SECRET = 'test-secret';
const SID = 'a1b2c3d4-e5f6-4789-8abc-0123456789ab';
const SID2 = 'b1b2c3d4-e5f6-4789-8abc-0123456789ab';
const DAY1 = new Date('2026-12-14T17:00:00Z');
const DAY2 = new Date('2026-12-15T17:00:00Z');

const withServer = async (deps, fn) => {
  const app = createApp({ config: {}, logger: () => {}, checkinSecret: SECRET, ...deps });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

const redeem = async (base, body) => {
  const res = await fetch(`${base}/api/redeem`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json() };
};
const good = (extra = {}) => ({ token: signStoreToken('occ-tallow-sage', SECRET), sid: SID, variant: 'nudged', ...extra });

test('redeem: a token for a catalogue id is accepted and answers with the display name', async () => {
  await withServer({ now: () => DAY1 }, async (base) => {
    const r = await redeem(base, good({ source: 'deals', coupon: true }));
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { ok: true, id: 'occ-tallow-sage', store: 'Tallow & Sage Soap Works', status: 'redeemed' });
    const sum = await (await fetch(`${base}/api/redeem/summary`)).json();
    assert.deepEqual(sum.verified, { nudged: 1, holdout: 0 });
    assert.deepEqual(sum.redemptions, { nudged: 1, holdout: 0 });
    assert.equal(sum.sources.deals, 1);
  });
});

test('redeem: a token signed for an old-venue store name is refused', async () => {
  await withServer({ now: () => DAY1 }, async (base) => {
    for (const old of ['Soap Stop', 'Bob\'s Burger Club', 'occ-not-a-store']) {
      const r = await redeem(base, good({ token: signStoreToken(old, SECRET) }));
      assert.equal(r.status, 403, old);
      assert.equal(r.json.code, 'invalid-token');
    }
    const sum = await (await fetch(`${base}/api/redeem/summary`)).json();
    assert.equal(sum.checkins, 0);
  });
});

test('rejects a forged token', async () => {
  await withServer({ now: () => DAY1 }, async (base) => {
    const forged = [
      signStoreToken('occ-tallow-sage', 'wrong-secret'),
      `${Buffer.from('occ-cinder-vinyl').toString('base64url')}.${signStoreToken('occ-tallow-sage', SECRET).split('.')[1]}`,
      'occ-tallow-sage',
      'x.y',
    ];
    for (const token of forged) {
      const r = await redeem(base, good({ token }));
      assert.equal(r.status, 403, token);
      assert.equal(r.json.code, 'invalid-token');
    }
    const sum = await (await fetch(`${base}/api/redeem/summary`)).json();
    assert.equal(sum.checkins, 0);
  });
});

test('second redemption the same day is refused, and allowed the next day or from another device', async () => {
  let now = DAY1;
  await withServer({ now: () => now }, async (base) => {
    assert.equal((await redeem(base, good())).status, 200);
    const again = await redeem(base, good());
    assert.equal(again.status, 409);
    assert.equal(again.json.code, 'already-redeemed');
    assert.equal((await redeem(base, good({ sid: SID2 }))).status, 200);
    now = DAY2;
    assert.equal((await redeem(base, good())).status, 200);
  });
});

test('refuses an unknown field, a bad variant and a bad source', async () => {
  await withServer({ now: () => DAY1 }, async (base) => {
    for (const extra of [{ note: 'hi' }, { variant: 'other' }, { source: 'nowhere' }, { sid: 'short' }]) {
      assert.equal((await redeem(base, good(extra))).status, 400);
    }
  });
});

test('forced-variant check-ins are left out of the per-variant counts', async () => {
  await withServer({ now: () => DAY1 }, async (base) => {
    await redeem(base, good({ forced: true, variant: 'holdout' }));
    const sum = await (await fetch(`${base}/api/redeem/summary`)).json();
    assert.deepEqual(sum.verified, { nudged: 0, holdout: 0 });
    assert.equal(sum.forcedCheckins, 1);
  });
});
