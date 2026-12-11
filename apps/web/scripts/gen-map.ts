// pnpm gen:map: precomputes the Street Rate map (B12 "The map"). Equal Earth fitted to the sheet width,
// Antarctica removed, 20° graticule. Writes src/map/paths.json and src/map/anchors.json.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { geoArea, geoEqualEarth, geoGraticule, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import { COUNTRY_IDS } from '../src/lib/currencies.js';

const require = createRequire(import.meta.url);
const topo = require('world-atlas/countries-110m.json');
const world = feature(topo, topo.objects.countries) as unknown as FeatureCollection<Polygon | MultiPolygon>;
world.features = world.features.filter((f) => f.id !== '010');

const W = 640;
const proj = geoEqualEarth().fitWidth(W - 16, { type: 'Sphere' });
proj.translate([proj.translate()[0] + 8, proj.translate()[1]]);
const path = geoPath(proj).digits(1);
const [[, y0], [, y1]] = path.bounds(world);
const top = Math.floor(y0 - 6);
const height = Math.ceil(y1 - y0 + 12);
const r1 = (n: number) => Math.round(n * 10) / 10;

const ids = new Set(Object.values(COUNTRY_IDS).flat());
/** Places too small for the 110m atlas get a dot only, at their longitude and latitude. */
const SMALL: Record<string, [number, number]> = {
  '344': [114.17, 22.32],
  '702': [103.82, 1.35],
  '470': [14.4, 35.9],
};
const countries: Record<string, string> = {};
const anchors: Record<string, { x: number; y: number }> = {};
let land = '';
for (const f of world.features) {
  const id = String(f.id);
  const d = path(f) ?? '';
  if (!ids.has(id)) {
    land += d;
    continue;
  }
  countries[id] = d;
  // Anchor on the largest polygon so the dot sits on the mainland.
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best: Feature<Polygon> | null = null;
  let bestArea = -1;
  for (const p of polys) {
    const g: Feature<Polygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: p },
    };
    const a = geoArea(g);
    if (a > bestArea) [best, bestArea] = [g, a];
  }
  const [cx, cy] = path.centroid(best!);
  anchors[id] = { x: r1(cx), y: r1(cy) };
}
for (const [id, ll] of Object.entries(SMALL)) {
  if (!ids.has(id) || anchors[id]) continue;
  const [x, y] = proj(ll)!;
  anchors[id] = { x: r1(x), y: r1(y) };
}
// The euro area's dot sits on Germany, its largest economy.
const missing = [...ids].filter((id) => !countries[id] && !anchors[id]);
if (missing.length) throw new Error(`Countries not in world-atlas: ${missing.join(', ')}`);
const shift = (d: string) => d; // paths stay in projected units; the viewBox carries the top offset
writeFileSync(
  new URL('../src/map/paths.json', import.meta.url),
  `${JSON.stringify({ width: W, height, top, graticule: shift(path(geoGraticule().step([20, 20])()) ?? ''), land, countries })}\n`,
);
writeFileSync(new URL('../src/map/anchors.json', import.meta.url), `${JSON.stringify(anchors, null, 1)}\n`);
console.log(
  `map: ${W}×${height}, ${Object.keys(countries).length} countries, land ${(land.length / 1024).toFixed(0)} KB`,
);
