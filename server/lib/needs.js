'use strict';

// Tenant-need score. A store's need is how badly it needs visits, from 0 (busy without help) to 1
// (at risk). It is a weighted sum of three signals from Greenfield's weekly feed, each scaled to 0..1:
//
//   footfall   weight 0.4   weekly visitors; 0 scores 1, FOOTFALL_REF or more scores 0
//   sales      weight 0.3   sales trend as a fraction (-0.2 = down 20%); -0.2 or worse scores 1, +0.2 or better 0
//   lease      weight 0.3   months to lease expiry; 0 or less scores 1, LEASE_REF_MONTHS or more scores 0
//
// The weights are placeholders for Greenfield to confirm. The reason names the signal that
// contributed most, for the leasing team's dashboard.

const WEIGHTS = { footfall: 0.4, sales: 0.3, lease: 0.3 };
const FOOTFALL_REF = 5000;
const SALES_BAND = 0.2;
const LEASE_REF_MONTHS = 24;

const clamp01 = (n) => Math.min(1, Math.max(0, n));

const REASONS = {
  footfall: 'low footfall',
  sales: 'sales falling',
  lease: 'lease expiring soon',
};

/** `{ score, reason }` for one row, or null when an input is missing or not a finite number. */
const scoreStore = ({ footfall, salesTrend, monthsToExpiry }) => {
  if (![footfall, salesTrend, monthsToExpiry].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const parts = {
    footfall: clamp01(1 - footfall / FOOTFALL_REF),
    sales: clamp01((SALES_BAND - salesTrend) / (2 * SALES_BAND)),
    lease: clamp01(1 - monthsToExpiry / LEASE_REF_MONTHS),
  };
  const weighted = Object.entries(parts).map(([k, v]) => [k, v * WEIGHTS[k]]);
  const score = Math.round(clamp01(weighted.reduce((sum, [, v]) => sum + v, 0)) * 1000) / 1000;
  const top = weighted.reduce((best, cur) => (cur[1] > best[1] ? cur : best), weighted[0]);
  return { score, reason: top[1] > 0 ? REASONS[top[0]] : 'no pressure signals' };
};

const num = (s) => (s !== undefined && s.trim() !== '' ? Number(s) : Number.NaN);

/**
 * Parse the weekly CSV: `map,store_id,weekly_footfall,sales_trend,months_to_lease_expiry`, with a
 * header row. Returns `{ [map]: { [storeId]: { score, reason } } }`. A row with a missing or bad
 * input is left out, so the client falls back to the bundled tier for that store.
 */
const parseNeedsCsv = (text) => {
  const out = {};
  const lines = String(text).split(/\r?\n/).filter((l) => l.trim() !== '');
  for (const line of lines.slice(1)) {
    const [map, id, footfall, salesTrend, monthsToExpiry] = line.split(',').map((c) => c.trim());
    if (!map || !id) continue;
    const scored = scoreStore({ footfall: num(footfall), salesTrend: num(salesTrend), monthsToExpiry: num(monthsToExpiry) });
    if (!scored) continue;
    out[map] ??= {};
    out[map][id] = scored;
  }
  return out;
};

module.exports = { WEIGHTS, FOOTFALL_REF, LEASE_REF_MONTHS, scoreStore, parseNeedsCsv };
