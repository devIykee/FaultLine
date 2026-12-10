// Sample chart pictures for the journey screens (Evaluate pages and the revised rift chart).
// Outputs to out/: market-gobchair.svg, venue-tango.svg, rift-argentina-v2.svg, journey-anchors.json
const fs = require('fs');
const out = (name, s) => fs.writeFileSync(__dirname + '/out/' + name, s);
fs.mkdirSync(__dirname + '/out', { recursive: true });

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f1 = (n) => Math.round(n * 10) / 10;
const anchors = {};

// ---------- GOBCHAIR price since launch, 15-second steps, 17:18:00 to 17:31:00 ----------
(function () {
  const w = 1200, h = 300, steps = 52, rnd = mulberry32(5);
  const priceTop = 16, priceBottom = 220, volTop = 238, volBottom = 292;
  const pMax = 0.0004;
  const yOf = (p) => priceBottom - (p / pMax) * (priceBottom - priceTop);
  const xOf = (i) => 8 + (i / steps) * (w - 16);
  // anchor prices: launch, detection (17:19:41 = step 6.73), peak around 17:27, now
  const keys = [[0, 0.000028], [6.73, 0.00011], [12, 0.000165], [20, 0.000232], [28, 0.000262], [36, 0.000352], [41, 0.000338], [46, 0.000296], [52, 0.00031]];
  const lerp = (i) => {
    for (let k = 1; k < keys.length; k++) {
      if (i <= keys[k][0]) {
        const [a, pa] = keys[k - 1], [b, pb] = keys[k];
        return pa + ((i - a) / (b - a)) * (pb - pa);
      }
    }
    return keys[keys.length - 1][1];
  };
  const pts = [], vols = [];
  for (let i = 0; i <= steps; i++) {
    const base = lerp(i);
    const wobble = i === 0 || i === steps ? 0 : (rnd() - 0.5) * base * 0.09;
    pts.push([xOf(i), yOf(base + wobble)]);
    if (i < steps) vols.push(0.25 + rnd() * 0.5 + (i > 5 && i < 30 ? 0.35 : 0) + (i > 33 && i < 40 ? 0.25 : 0));
  }
  const line = pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
  const area = line + `L${f1(pts[pts.length - 1][0])} ${priceBottom}L${f1(pts[0][0])} ${priceBottom}Z`;
  const vmax = Math.max(...vols);
  const bw = (w - 16) / steps;
  let bars = '';
  vols.forEach((v, i) => {
    const bh = (v / vmax) * (volBottom - volTop);
    bars += `M${f1(xOf(i) + 1.5)} ${volBottom}h${f1(bw - 3)}v${f1(-bh)}h${f1(-(bw - 3))}Z`;
  });
  out('market-gobchair.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none"><path d="${area}" fill="#1B2A4A" fill-opacity="0.07"/><path d="${line}" fill="none" stroke="#1B2A4A" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><path d="M8 ${priceBottom}H${w - 8}" stroke="#A9B5B8" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="${bars}" fill="#A9B5B8"/></svg>`);
  anchors.market = {
    yPct: { p4: f1((yOf(0.0004) / h) * 100), p2: f1((yOf(0.0002) / h) * 100), p0: f1((yOf(0) / h) * 100), vol: f1((volTop / h) * 100) },
    detectXPct: f1((xOf(6.73) / w) * 100),
    nowYPct: f1((pts[pts.length - 1][1] / h) * 100),
    detectYPct: f1((yOf(0.00011) / h) * 100),
  };
})();

// ---------- 24h premium traces: rift median (v2) and Tango Exchange ----------
function premiumTrace(name, seed, targets, costPct, key) {
  const w = 1200, h = 260, rnd = mulberry32(seed);
  const yOf = (pct) => h - 16 - (pct / 6) * (h - 32);
  let v = targets[0][1];
  const pts = [];
  for (let i = 0; i <= 288; i++) {
    const x = 8 + (i / 288) * (w - 16);
    const hour = (i / 288) * 24;
    let target = targets[targets.length - 1][1];
    for (const [until, t] of targets) { if (hour < until) { target = t; break; } }
    v += (target - v) * 0.06 + (rnd() - 0.5) * 0.22;
    if (i > 270) v += (targets[targets.length - 1][1] - v) * ((i - 270) / 18);
    pts.push([x, yOf(Math.max(0.2, v))]);
  }
  const line = pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
  const thr = yOf(costPct);
  const area = `M${f1(pts[0][0])} ${f1(thr)}` + pts.map((p) => 'L' + f1(p[0]) + ' ' + f1(Math.min(p[1], thr))).join('') + `L${f1(pts[pts.length - 1][0])} ${f1(thr)}Z`;
  out(name, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none"><path d="${area}" fill="#C8341F" fill-opacity="0.12"/><path d="${line}" fill="none" stroke="#C8341F" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`);
  anchors[key] = {
    costPct: f1((thr / h) * 100),
    lastYPct: f1((pts[pts.length - 1][1] / h) * 100),
    y6: f1((yOf(6) / h) * 100), y4: f1((yOf(4) / h) * 100), y2: f1((yOf(2) / h) * 100),
  };
}
premiumTrace('rift-argentina-v2.svg', 21, [[9, 1.5], [14, 2.6], [19, 3.4], [24, 4.1]], 1.1, 'rift');
premiumTrace('venue-tango.svg', 33, [[9, 1.6], [14, 2.7], [19, 3.5], [24, 4.2]], 1.1, 'venue');

out('journey-anchors.json', JSON.stringify(anchors, null, 1));
console.log(JSON.stringify(anchors, null, 1));
