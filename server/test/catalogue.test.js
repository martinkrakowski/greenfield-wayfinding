'use strict';

// The catalogue is derived from the venue data by `npm run venue-data` at the repo root, and the client test
// (src/venues/commons/data.test.ts) checks it against the venue. This job cannot see the SDK, so these tests
// check only that the file is consistent with itself and with the data the server reads beside it.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CATALOGUE, BY_ID, SLUGS, catalogueText } = require('../lib/catalogue');

const EVENT_SLUG = /^[a-z0-9-]{1,64}$/;
const MAP_ID = 'greenfield-commons';

test('catalogue: slugs are unique and match the events pattern', () => {
  assert.ok(CATALOGUE.length > 0);
  assert.equal(new Set(CATALOGUE.map((s) => s.slug)).size, CATALOGUE.length, 'slugs are unique');
  assert.equal(new Set(CATALOGUE.map((s) => s.id)).size, CATALOGUE.length, 'ids are unique');
  for (const entry of CATALOGUE) {
    assert.match(entry.slug, EVENT_SLUG);
    assert.equal(entry.slug, entry.id.replace(/^occ-/, ''), `slug of ${entry.id}`);
    assert.ok(entry.sells.length > 0, `${entry.name} sells something`);
    assert.ok(['low', 'medium', 'high'].includes(entry.traffic), `tier of ${entry.id}`);
  }
  assert.equal(SLUGS.size, CATALOGUE.length);
  assert.equal(BY_ID.size, CATALOGUE.length);
});

test('needs: every row belongs to greenfield-commons and to a catalogue id', () => {
  const lines = fs.readFileSync(path.join(__dirname, '../data/needs.csv'), 'utf8').split('\n').filter((l) => l.trim() !== '');
  const rows = lines.slice(1).map((l) => l.split(',').map((c) => c.trim()));
  assert.equal(rows.length, CATALOGUE.length, 'one row per catalogue entry');
  for (const [map, id] of rows) {
    assert.equal(map, MAP_ID);
    assert.ok(BY_ID.has(id), `needs row for an unknown id: ${id}`);
  }
});

test('catalogue: the prompt text lists each slug and marks low-traffic stores quiet', () => {
  const lines = catalogueText().split('\n');
  assert.equal(lines.length, CATALOGUE.length);
  for (const entry of CATALOGUE) {
    const line = lines.find((l) => l.startsWith(`- ${entry.slug}: `));
    assert.ok(line, `missing line for ${entry.slug}`);
    assert.equal(line.includes('[quiet]'), entry.traffic === 'low', entry.slug);
  }
});
