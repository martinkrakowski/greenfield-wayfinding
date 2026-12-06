'use strict';

// The catalogue must match src/config/tenants.ts: every store name, its sells list, and the slug
// the client derives with storeSlug (src/lib/plan.ts). The tenants file is parsed with a regex
// because it is TypeScript, not a module this server can import.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { CATALOGUE, storeSlug } = require('../lib/catalogue');

const TENANTS_PATH = path.join(__dirname, '../../src/config/tenants.ts');

const parseTenants = () => {
  const source = fs.readFileSync(TENANTS_PATH, 'utf8');
  const body = source.slice(source.indexOf('export const tenants'));
  const keyRe = /^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_]\w*))\s*:\s*\{/;
  const stores = [];
  for (const line of body.split('\n')) {
    const m = line.match(keyRe);
    if (!m) continue;
    const name = m[1] ?? m[2] ?? m[3];
    const sellsMatch = line.match(/sells: \[(.*?)\]/);
    const sells = sellsMatch ? [...sellsMatch[1].matchAll(/'([^']*)'|"([^"]*)"/g)].map((x) => x[1] ?? x[2]) : [];
    stores.push({ name, sells });
  }
  return stores;
};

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
