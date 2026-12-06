// Dev-only: dump what the demo map contains (stores, categories, entrances, floors).
// Run: node --env-file=.env.local scripts/probe-map.mjs (reads the Mappedin key and secret from .env.local).
import { getMapData } from '@mappedin/mappedin-js';
const mapId = process.argv[2] ?? '660c0c6e7c0c4fe5b4cc484c';
const md = await getMapData({ key: process.env.VITE_MAPPEDIN_KEY, secret: process.env.VITE_MAPPEDIN_SECRET, mapId });
const floors = md.getByType('floor');
console.log('floors', floors.map(f => `${f.name}(${f.elevation})`));
const profiles = md.getByType('location-profile');
console.log('profiles', profiles.length, profiles.slice(0, 8).map(p => `${p.name} | cats=${p.categories.map(c=>c.name)} | logo=${!!p.logo} | spaces=${p.spaces?.length}`));
console.log('categories', md.getByType('location-category').map(c => c.name));
const spaces = md.getByType('space');
const byType = {}; spaces.forEach(s => byType[s.type] = (byType[s.type]||0)+1);
console.log('spaces', spaces.length, byType, 'named', spaces.filter(s=>s.name).length);
console.log('parking/entrance-ish spaces', spaces.filter(s => /park|entr|garage|lot/i.test(s.name)).map(s => `${s.name} [${s.floor.name}] type=${s.type}`));
const pois = md.getByType('point-of-interest');
console.log('pois', pois.length, pois.filter(p => /park|entr|garage|lot/i.test(p.name)).map(p => `${p.name} [${p.floor.name}]`));
const conns = md.getByType('connection'); const ct = {}; conns.forEach(c => ct[c.type]=(ct[c.type]||0)+1);
console.log('connections', ct);
console.log('doors', md.getByType('door').length, 'exterior', md.getByType('door').filter(d=>d.isExterior).length);
process.exit(0);
