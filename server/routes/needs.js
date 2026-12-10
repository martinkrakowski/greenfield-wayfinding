// GET /api/needs?map=<map id>: the tenant-need scores for one mall, from the weekly CSV feed
// (server/data/needs.csv, or NEEDS_CSV). Cached in memory for a short time and re-read when the
// file changes, so swapping the feed changes the answer without a rebuild. The client falls back to
// its bundled file on any non-200 answer, and for any store this answer leaves out.
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { parseNeedsCsv } = require('../lib/needs');

const MAP_ID = /^[A-Za-z0-9_-]{1,64}$/;
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_CSV = path.join(__dirname, '..', 'data', 'needs.csv');

const createNeedsRouter = (deps = {}) => {
  const router = express.Router();
  const cfg = deps.config || {};
  const file = deps.needsCsv || cfg.NEEDS_CSV || process.env.NEEDS_CSV || DEFAULT_CSV;
  const ttl = deps.needsTtlMs ?? DEFAULT_TTL_MS;
  const now = deps.now || Date.now;
  let cache = null; // { at, mtimeMs, byMap }

  const load = () => {
    const t = now();
    if (cache && t - cache.at < ttl) return cache;
    const { mtimeMs } = fs.statSync(file);
    if (cache && cache.mtimeMs === mtimeMs) {
      cache.at = t;
      return cache;
    }
    cache = { at: t, mtimeMs, byMap: parseNeedsCsv(fs.readFileSync(file, 'utf8')) };
    return cache;
  };

  router.get('/needs', (req, res) => {
    const map = req.query.map;
    if (typeof map !== 'string' || !MAP_ID.test(map)) return res.status(400).json({ code: 'invalid' });
    let loaded;
    try {
      loaded = load();
    } catch {
      return res.status(503).json({ code: 'unavailable' });
    }
    const needs = loaded.byMap[map];
    if (!needs) return res.status(404).json({ code: 'unknown_map' });
    res.set('Cache-Control', 'public, max-age=300');
    return res.json({ map, asOf: new Date(loaded.mtimeMs).toISOString(), needs });
  });

  return router;
};

module.exports = { createNeedsRouter };
