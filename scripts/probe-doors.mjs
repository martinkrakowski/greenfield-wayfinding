// Dev-only: locate exterior doors (compass position + nearest named store) to choose parking entrances.
// Run: node --env-file=.env.local scripts/probe-doors.mjs (reads the Mappedin key and secret from .env.local).
import { getMapData } from '@mappedin/mappedin-js';
const md = await getMapData({ key: process.env.VITE_MAPPEDIN_KEY, secret: process.env.VITE_MAPPEDIN_SECRET, mapId: '660c0c6e7c0c4fe5b4cc484c' });
const named = md.getByType('space').filter(s => s.name);
const doors = md.getByType('door').filter(d => d.isExterior);
const cs = doors.map(d => d.center);
const lat0 = cs.reduce((a, c) => a + c.latitude, 0) / cs.length, lon0 = cs.reduce((a, c) => a + c.longitude, 0) / cs.length;
const rows = doors.map(d => {
  const c = d.center; const dy = (c.latitude - lat0) * 111000, dx = (c.longitude - lon0) * 111000 * Math.cos(lat0 * Math.PI / 180);
  const near = named.map(s => [s.name, md.getDistance(d, s)]).sort((a, b) => a[1] - b[1])[0];
  return `${d.id} name="${d.name}" x=${dx.toFixed(0)}m y=${dy.toFixed(0)}m near=${near[0]} (${near[1]?.toFixed(0)}m)`;
});
console.error(rows.join('\n')); process.exit(0);
