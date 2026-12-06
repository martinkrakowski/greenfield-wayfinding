// Dev-only: list stores and start points for a map, then route start -> every store.
// Run: node --env-file=.env.local scripts/probe-routes.mjs (reads the Mappedin key and secret from .env.local).
// Usage: node scripts/probe-routes.mjs <mapId> [startDoorId]
import { getMapData } from '@mappedin/mappedin-js';
const md = await getMapData({ key: process.env.VITE_MAPPEDIN_KEY, secret: process.env.VITE_MAPPEDIN_SECRET, mapId: process.argv[2] });
const out = [];
const pois = md.getByType('point-of-interest');
out.push('POIs: ' + pois.map(p => p.name).join(', '));
const profiles = md.getByType('location-profile');
out.push('profiles: ' + profiles.map(p => `${p.name}{${p.categories.map(c => c.name).join('/')}}${p.spaces?.length ? '' : '(nospace)'}`).join('; '));
const ext = md.getByType('door').filter(d => d.isExterior);
out.push('exterior doors: ' + ext.map(d => `${d.name || d.id}`).join(', '));
const start = (process.argv[3] && md.getById('door', process.argv[3])) ?? pois.find(p => /parking/i.test(p.name)) ?? ext[0];
out.push('START = ' + (start.name || start.id));
let ok = 0; const fail = []; const lens = [];
for (const p of profiles) {
  const sp = p.spaces?.[0]; if (!sp) continue;
  try { const r = await md.getDirections(start, sp); if (!r) fail.push(p.name + ':undefined'); else { ok++; lens.push(r.instructions.length); } }
  catch (e) { fail.push(p.name + ':' + String(e.message).slice(0, 80)); }
}
out.push(`routed ${ok}, failed ${JSON.stringify(fail)}, instruction counts ${lens.join(',')}`);
console.error(out.join('\n'));
process.exit(0);
