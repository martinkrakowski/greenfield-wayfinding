'use strict';

// The catalogue must match src/data/tenants.json: every store name, its sells list, and the slug
// the client derives with storeSlug (src/lib/plan.ts). The tenants file is the single source of truth;
// catalogue.json is generated from it by `npm run catalogue`.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { CATALOGUE, storeSlug } = require('../lib/catalogue');

const TENANTS_PATH = path.join(__dirname, '../../src/data/tenants.json');
const CATALOGUE_PATH = path.join(__dirname, '../catalogue.json');

const loadTenants = () => JSON.parse(fs.readFileSync(TENANTS_PATH, 'utf8'));
const parseTenants = () => {
  const [records] = Object.values(loadTenants());
  return Object.values(records).map((r) => ({ name: r.name, sells: r.sells }));
};

test('catalogue.json is exactly what scripts/build-catalogue.mjs generates from tenants.json', async () => {
  const { buildCatalogue } = await import('../../scripts/build-catalogue.mjs');
  assert.equal(
    fs.readFileSync(CATALOGUE_PATH, 'utf8'),
    buildCatalogue(loadTenants()),
    'server/catalogue.json is out of date or hand-edited: run `npm run catalogue` at the repo root',
  );
});

test('every store in tenants.ts is in catalogue.json with the right slug and sells list', () => {
  const stores = parseTenants();
  assert.ok(stores.length > 0, 'parsed at least one store');
  for (const { name, sells } of stores) {
    const entry = CATALOGUE.find((s) => s.name === name);
    assert.ok(entry, `missing from catalogue: ${name}`);
    assert.equal(entry.slug, storeSlug(name), `slug for ${name}`);
    assert.deepEqual(entry.sells, sells, `sells for ${name}`);
  }
});

test('catalogue has exactly the tenants.ts stores, with unique slugs', () => {
  const stores = parseTenants();
  assert.equal(CATALOGUE.length, stores.length);
  assert.equal(new Set(CATALOGUE.map((s) => s.slug)).size, CATALOGUE.length, 'slugs are unique');
  for (const entry of CATALOGUE) {
    assert.ok(stores.some((s) => s.name === entry.name), `extra catalogue entry: ${entry.name}`);
    assert.ok(entry.sells.length > 0, `${entry.name} sells something`);
  }
});

test('storeSlug follows the plan.ts rules', () => {
  assert.equal(storeSlug("Bob's Burger Club"), 'bobs-burger-club');
  assert.equal(storeSlug('Mall Office'), 'mall-office');
  assert.equal(storeSlug('The Korean BBQ Corner'), 'the-korean-bbq-corner');
  assert.equal(storeSlug("Vanessa's Craft Store"), 'vanessas-craft-store');
  assert.equal(storeSlug('Gamespot'), 'gamespot');
});
