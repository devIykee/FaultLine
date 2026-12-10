// Builds the static picture assets for the Faultline design canvas.
// Outputs: map.svg, seismo-main.svg, seismo-quake.svg, rift-argentina.svg, anchors.json
const fs = require('fs');
const topo = require('world-atlas/countries-110m.json');
const { feature } = require('topojson-client');
const d3 = require('d3-geo');

const out = (name, s) => fs.writeFileSync(__dirname + '/out/' + name, s);
fs.mkdirSync(__dirname + '/out', { recursive: true });

// ---------- deterministic noise ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f1 = (n) => Math.round(n * 10) / 10;

// ---------- world map ----------
const world = feature(topo, topo.objects.countries);
world.features = world.features.filter((f) => f.id !== '010'); // drop Antarctica

const W = 1200;
const proj = d3.geoEqualEarth().fitWidth(W - 24, { type: 'Sphere' });
proj.translate([proj.translate()[0] + 12, proj.translate()[1]]);
const path = d3.geoPath(proj);
const [[, y0], [, y1]] = path.bounds(world);
const top = Math.floor(y0 - 14), height = Math.ceil(y1 - y0 + 28);

// Sample rifts (illustrative values for the mockup)
const rifts = {
  '032': { name: 'Argentina', code: 'ARS', p: 4.1 },
  '862': { name: 'Venezuela', code: 'VES', p: 6.8 },
  '566': { name: 'Nigeria', code: 'NGN', p: 2.7 },
  '818': { name: 'Egypt', code: 'EGP', p: 3.3 },
  '792': { name: 'Turkey', code: 'TRY', p: 1.9 },
  '586': { name: 'Pakistan', code: 'PKR', p: 2.2 },
  '410': { name: 'South Korea', code: 'KRW', p: 1.2 },
  '076': { name: 'Brazil', code: 'BRL', p: -0.4 },
  '392': { name: 'Japan', code: 'JPY', p: -0.3 },
};

const LAND = '#E1E6E3', BORDER = '#A9B5B8', GRAT = '#C9D6DB';
const RED = '#C8341F', RED_TINT = '#F4D6CC', BLUE = '#1F6FA8', BLUE_TINT = '#D3E3F1';

function inside(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function perimeter(r) { let s = 0; for (let i = 1; i < r.length; i++) s += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return s; }

// Walk a projected ring and call fn(point, unit tangent, inward normal) every `step` units.
function walk(ring, step, fn) {
  let carry = step / 2;
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const tx = dx / len, ty = dy / len;
    let d = carry;
    while (d < len) {
      const p = [a[0] + tx * d, a[1] + ty * d];
      let nx = -ty, ny = tx;
      if (!inside([p[0] + nx * 2, p[1] + ny * 2], ring)) { nx = -nx; ny = -ny; }
      fn(p, [tx, ty], [nx, ny]);
      d += step;
    }
    carry = d - len;
  }
}

function projectedRings(f) {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return polys.map((poly) => poly[0].map((c) => proj(c))).filter((r) => perimeter(r) > 24);
}

let teeth = '', ticks = '';
const anchors = {};
for (const f of world.features) {
  const r = rifts[f.id];
  if (!r) continue;
  const c = path.centroid(f);
  anchors[r.code] = { name: r.name, p: r.p, x: f1(c[0]), y: f1(c[1] - top), xPct: f1((c[0] / W) * 100), yPct: f1(((c[1] - top) / height) * 100) };
  for (const ring of projectedRings(f)) {
    if (r.p > 0) {
      walk(ring, 12.5, (p, t, n) => {
        const b1 = [p[0] - t[0] * 3.1, p[1] - t[1] * 3.1], b2 = [p[0] + t[0] * 3.1, p[1] + t[1] * 3.1];
        const ap = [p[0] + n[0] * 4.6, p[1] + n[1] * 4.6];
        teeth += `M${f1(b1[0])} ${f1(b1[1])}L${f1(ap[0])} ${f1(ap[1])}L${f1(b2[0])} ${f1(b2[1])}Z`;
      });
    } else {
      walk(ring, 15, (p, t, n) => {
        const e = [p[0] + n[0] * 4.2, p[1] + n[1] * 4.2];
        ticks += `M${f1(p[0])} ${f1(p[1])}L${f1(e[0])} ${f1(e[1])}`;
        ticks += `<circle cx="${f1(e[0] + n[0] * 1.3)}" cy="${f1(e[1] + n[1] * 1.3)}" r="1.4"/>`;
      });
    }
  }
}
// ticks holds path data and circles mixed; split them
const tickPath = ticks.replace(/<circle[^>]*\/>/g, '');
const tickDots = (ticks.match(/<circle[^>]*\/>/g) || []).join('');

const grat = d3.geoGraticule().step([20, 20]);
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${top} ${W} ${height}" width="${W}" height="${height}">`;
svg += `<path d="${path(grat())}" fill="none" stroke="${GRAT}" stroke-width="0.6"/>`;
for (const f of world.features) {
  const r = rifts[f.id];
  const fill = !r ? LAND : r.p > 0 ? RED_TINT : BLUE_TINT;
  svg += `<path d="${path(f)}" fill="${fill}" stroke="${BORDER}" stroke-width="0.55" stroke-linejoin="round"/>`;
}
for (const f of world.features) {
  const r = rifts[f.id];
  if (!r) continue;
  svg += `<path d="${path(f)}" fill="none" stroke="${r.p > 0 ? RED : BLUE}" stroke-width="${r.p > 0 ? 1.7 : 1.4}" stroke-linejoin="round"/>`;
}
svg += `<path d="${teeth}" fill="${RED}"/>`;
svg += `<path d="${tickPath}" stroke="${BLUE}" stroke-width="1.2" fill="none"/><g fill="${BLUE}">${tickDots}</g>`;
svg += `</svg>`;
out('map.svg', svg);

// ---------- seismograms ----------
function seismo({ w, h, minutes, events, seed, noise, stroke, samples }) {
  const rnd = mulberry32(seed);
  const mid = h / 2;
  const pts = [];
  let drift = 0;
  for (let i = 0; i <= samples; i++) {
    const x = 8 + (i / samples) * (w - 16);
    const t = -minutes + (i / samples) * minutes; // minutes, 0 = now
    drift = drift * 0.82 + (rnd() - 0.5) * noise;
    let y = drift + (rnd() - 0.5) * noise * 0.6;
    for (const e of events) {
      const dt = t - e.t;
      if (dt > -e.lead && dt < 0) y += Math.sin(dt * e.freq * 2.3) * e.amp * 0.12 * (1 + dt / e.lead); // faint P-wave
      if (dt >= 0) y += Math.sin(dt * e.freq) * e.amp * Math.exp(-dt / e.decay) * (0.75 + rnd() * 0.5);
    }
    pts.push([x, mid + y]);
  }
  const d = pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${stroke}" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

const mainEvents = [
  { t: -47, amp: 20, decay: 1.4, freq: 18, lead: 0.8 },
  { t: -31, amp: 33, decay: 1.8, freq: 16, lead: 1.0 },
  { t: -12, amp: 62, decay: 2.6, freq: 14, lead: 1.4 },
];
out('seismo-main.svg', seismo({ w: 1200, h: 170, minutes: 60, events: mainEvents, seed: 7, noise: 4.2, stroke: '#1B2A4A', samples: 520 }));

const quakeEvents = [{ t: -12, amp: 70, decay: 2.2, freq: 7.5, lead: 1.2 }];
out('seismo-quake.svg', seismo({ w: 1200, h: 200, minutes: 20, events: quakeEvents, seed: 11, noise: 3.6, stroke: '#1B2A4A', samples: 420 }));

// ---------- 24h premium trace for the Argentina rift ----------
(function () {
  const w = 1200, h = 260, rnd = mulberry32(21);
  const yOf = (pct) => h - 16 - (pct / 6) * (h - 32); // 0..6 %
  let v = 1.4;
  const pts = [];
  for (let i = 0; i <= 288; i++) {
    const x = 8 + (i / 288) * (w - 16);
    const hour = (i / 288) * 24;
    const target = hour < 9 ? 1.5 : hour < 14 ? 2.6 : hour < 19 ? 3.4 : 4.1;
    v += (target - v) * 0.06 + (rnd() - 0.5) * 0.22;
    pts.push([x, yOf(Math.max(0.2, v))]);
  }
  const line = pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
  const thr = yOf(0.9);
  const area = `M${f1(pts[0][0])} ${f1(thr)}` + pts.map((p) => 'L' + f1(p[0]) + ' ' + f1(Math.min(p[1], thr))).join('') + `L${f1(pts[pts.length - 1][0])} ${f1(thr)}Z`;
  out('rift-argentina.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path d="${area}" fill="#C8341F" fill-opacity="0.12"/><path d="${line}" fill="none" stroke="#C8341F" stroke-width="2" stroke-linejoin="round"/></svg>`);
  anchors.__rift = { thresholdPct: f1((thr / h) * 100), lastY: f1((pts[pts.length - 1][1] / h) * 100) };
})();

anchors.__map = { width: W, height, top };
out('anchors.json', JSON.stringify(anchors, null, 1));
console.log(JSON.stringify(anchors, null, 1));
for (const n of fs.readdirSync(__dirname + '/out')) console.log(n, fs.statSync(__dirname + '/out/' + n).size);
