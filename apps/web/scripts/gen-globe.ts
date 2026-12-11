// pnpm gen:globe: precomputes the 3D globe's land. Every country of the Natural Earth 110m atlas is
// filled with H3 cells at resolution 3, the same grid three-globe's hexPolygons draws, so the browser
// never loads h3-js. Writes src/globe/cells.json:
//   ids: atlas ids in order; cells: flat [lat*10, lng*10, idIndex, ...]; centroids: id -> [lat, lng].
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { geoArea, geoCentroid, geoContains } from 'd3-geo';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { cellToLatLng, latLngToCell, polygonToCells } from 'h3-js';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const topo = require('world-atlas/countries-110m.json');
const world = feature(topo, topo.objects.countries) as unknown as FeatureCollection<Polygon | MultiPolygon>;
const RES = 3;
/** Places too small for the 110m atlas: one cell at their longitude and latitude. */
const SMALL: Record<string, [number, number]> = {
  '344': [22.32, 114.17],
  '702': [1.35, 103.82],
  '470': [35.9, 14.4],
};

/** H3 fails on rings that cross the antimeridian (Russia, Fiji): sample a 0.25° grid instead. */
function cellsOf(p: Polygon['coordinates']): string[] {
  try {
    return polygonToCells(p, RES, true);
  } catch {
    const g: Feature<Polygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: p },
    };
    const out = new Set<string>();
    const lats = p[0]!.map((c) => c[1]!);
    for (let lat = Math.min(...lats); lat <= Math.max(...lats); lat += 0.25)
      for (let lng = -180; lng < 180; lng += 0.25) {
        const h = latLngToCell(lat, lng, RES);
        if (out.has(h)) continue;
        const [la, ln] = cellToLatLng(h);
        if (geoContains(g, [ln, la])) out.add(h);
      }
    return [...out];
  }
}

const ids: string[] = [];
const cells: number[] = [];
const centroids: Record<string, [number, number]> = {};
const seen = new Set<string>();
/** Where each cell sits in `cells`, so a small place can take over its cell. */
const at = new Map<string, number>();
const r1 = (n: number) => Math.round(n * 10);
for (const f of world.features) {
  const id = String(f.id ?? '');
  if (!id || id === '010') continue; // Antarctica would be a white cap of cells with no data
  const idx = ids.push(id) - 1;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let best: [number, number] | null = null;
  let bestArea = -1;
  let n = 0;
  for (const p of polys) {
    for (const h of cellsOf(p)) {
      if (seen.has(h)) continue;
      seen.add(h);
      const [la, ln] = cellToLatLng(h);
      at.set(h, cells.length);
      cells.push(r1(la), r1(ln), idx);
      n++;
    }
    const g: Feature<Polygon> = {
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: p },
    };
    const a = geoArea(g);
    if (a > bestArea) {
      bestArea = a;
      const [lng, lat] = geoCentroid(g);
      best = [Math.round(lat * 100) / 100, Math.round(lng * 100) / 100];
    }
  }
  if (!n && best) {
    // Too small for one cell centre: give it the cell under its centroid.
    const h = latLngToCell(best[0], best[1], RES);
    if (!seen.has(h)) {
      seen.add(h);
      const [la, ln] = cellToLatLng(h);
      cells.push(r1(la), r1(ln), idx);
    }
  }
  if (best) centroids[id] = best;
}
for (const [id, [lat, lng]] of Object.entries(SMALL)) {
  const idx = ids.includes(id) ? ids.indexOf(id) : ids.push(id) - 1;
  const h = latLngToCell(lat, lng, RES);
  if (at.has(h)) cells[at.get(h)! + 2] = idx;
  else {
    seen.add(h);
    const [la, ln] = cellToLatLng(h);
    cells.push(r1(la), r1(ln), idx);
  }
  centroids[id] = [lat, lng];
}
writeFileSync(
  new URL('../src/globe/cells.json', import.meta.url),
  `${JSON.stringify({ res: RES, ids, cells, centroids })}\n`,
);
console.log(`globe: ${cells.length / 3} cells, ${ids.length} countries`);
