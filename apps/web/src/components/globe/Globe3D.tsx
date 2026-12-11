'use client';
/**
 * The 3D Street Rate globe. Loaded on demand by GlobeBox and never part of a route's first-load JS.
 * Built on three.js core with precomputed H3 cells (src/globe/cells.json, resolution 3, margin 0.3),
 * so neither h3-js nor three's WebGPU build ships to the browser.
 */
import { useEffect, useRef } from 'react';
import {
  AdditiveBlending,
  BackSide,
  CircleGeometry,
  Color,
  type InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import data from '@/globe/cells.json';
import { homeRegion } from '@/lib/globe';

export interface GlobeCountry {
  fiat: string;
  /** Atlas ids this currency shades: one country, or every euro-area member. */
  ids: string[];
  /** Atlas id its ring and label sit on (Germany for the euro area). */
  anchor: string;
  premium: number;
  kept: number | null;
  /** Pulse: an open High or Medium rift. Dot: an open Low rift. */
  rift: 'pulse' | 'dot' | null;
  label: string;
}

export interface Globe3DProps {
  countries: GlobeCountry[];
  /** A table row under the pointer: turn to it and light it up. */
  focus: string | null;
  /** Atlas id to face first; null faces the user's region, from their time zone. */
  initial: string | null;
  stale: boolean;
  /** Bumped when a rift opens or closes at `fiat`: one larger ring. */
  flare: { fiat: string; n: number } | null;
  onHover: (fiat: string | null, x: number, y: number) => void;
  onSelect: (fiat: string) => void;
  onReady: () => void;
  onLost: () => void;
}

const R = 100;
const D2R = Math.PI / 180;
const ALT_MIN = 1.4;
const ALT_MAX = 3;
const ALT_START = 2.2;
/** H3 resolution 3 edge, about 69 km, on a radius-100 globe, less the 0.3 margin. */
const HEX = (69 / 6371) * R * 0.7;
const RING_MAX = R * Math.tan(4 * D2R);
const SPIN = 0.3; // degrees per second
const RESUME_MS = 6000;
const FADE_MS = 400;

const CELLS = data.cells as number[];
const IDS = data.ids as string[];
const CENTROIDS = data.centroids as unknown as Record<string, [number, number]>;
const N = CELLS.length / 3;

function xyz(lat: number, lng: number, r: number, out = new Vector3()) {
  const phi = (90 - lat) * D2R;
  const th = (lng + 180) * D2R;
  return out.set(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}
function latLng(p: Vector3): [number, number] {
  const r = p.length();
  const lat = 90 - Math.acos(p.y / r) / D2R;
  let lng = Math.atan2(p.z, -p.x) / D2R - 180;
  if (lng < -180) lng += 360;
  return [lat, lng];
}
const atOf = (k: GlobeCountry): [number, number] => CENTROIDS[k.anchor] ?? [0, 0];
const css = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';

interface Palette {
  bg: Color;
  land: Color;
  none: Color;
  neutral: Color;
  up: Color;
  down: Color;
  hot: Color;
  accent: Color;
}
function palette(): Palette {
  const bg = new Color(css('--bg'));
  return {
    bg,
    land: new Color(css('--border')),
    // Uncovered countries: text-3 at 25% over the globe.
    none: new Color(css('--text-3')).lerp(bg, 0.75),
    neutral: new Color(css('--map-neutral')),
    up: new Color(css('--up')),
    down: new Color(css('--down')),
    hot: new Color(css('--text-1')),
    accent: new Color(css('--accent')),
  };
}

/** Premium scale: up above the global price, down below, grey within ±0.5%; intensity capped at 10%. */
function shade(p: number, pal: Palette, out: Color) {
  if (Math.abs(p) < 0.005) return out.copy(pal.neutral);
  const t = Math.min(Math.abs(p), 0.1) / 0.1;
  return out.copy(pal.neutral).lerp(p > 0 ? pal.up : pal.down, 0.35 + 0.65 * t);
}

const ATMO_VERT = `varying vec3 vN; varying vec3 vW;
void main(){ vW=(modelMatrix*vec4(position,1.0)).xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const ATMO_FRAG = `uniform vec3 color; uniform float opacity; varying vec3 vN; varying vec3 vW;
void main(){ vec3 v=normalize((viewMatrix*vec4(vW-cameraPosition,0.0)).xyz); float i=pow(0.1+dot(vN,v),3.5); gl_FragColor=vec4(color, clamp(i,0.0,1.0)*opacity); }`;

export default function Globe3D(props: Globe3DProps) {
  const box = useRef<HTMLDivElement>(null);
  const labelsEl = useRef<HTMLDivElement>(null);
  const api = useRef<{
    setCountries: (c: GlobeCountry[]) => void;
    setFocus: (f: string | null) => void;
    flare: (fiat: string) => void;
  } | null>(null);
  const cb = useRef(props);
  cb.current = props;

  // biome-ignore lint/correctness/useExhaustiveDependencies: the scene is built once; later props flow through api.
  useEffect(() => {
    const el = box.current!;
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.touchAction = 'pan-y';
    el.prepend(canvas);
    const scene = new Scene();
    const camera = new PerspectiveCamera(42, 1, 1, 2000);
    let pal = palette();

    // Globe body and atmosphere.
    const bodyMat = new MeshBasicMaterial({ color: pal.bg });
    const body = new Mesh(new SphereGeometry(R, 64, 48), bodyMat);
    scene.add(body);
    const atmoMat = new ShaderMaterial({
      vertexShader: ATMO_VERT,
      fragmentShader: ATMO_FRAG,
      uniforms: { color: { value: pal.accent.clone() }, opacity: { value: 0.15 } },
      side: BackSide,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const atmo = new Mesh(new SphereGeometry(R * 1.12, 64, 48), atmoMat);
    scene.add(atmo);

    // Land: one instanced hexagon per H3 cell.
    const hexGeo = new CircleGeometry(HEX, 6);
    const hexMat = new MeshBasicMaterial();
    const hexes = new InstancedMesh(hexGeo, hexMat, N);
    const o = new Object3D();
    const v = new Vector3();
    const grid = new Map<string, number[]>();
    const cellLat = new Float32Array(N);
    const cellLng = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const lat = CELLS[i * 3]! / 10;
      const lng = CELLS[i * 3 + 1]! / 10;
      cellLat[i] = lat;
      cellLng[i] = lng;
      xyz(lat, lng, R + 0.15, o.position);
      o.lookAt(xyz(lat, lng, R * 2, v));
      o.updateMatrix();
      hexes.setMatrixAt(i, o.matrix);
      hexes.setColorAt(i, pal.none);
      const k = `${Math.floor(lat)}:${Math.floor(lng)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
    }
    hexes.instanceMatrix.needsUpdate = true;
    scene.add(hexes);
    const colors = hexes.instanceColor as InstancedBufferAttribute;
    const from = new Float32Array(N * 3);
    const to = new Float32Array(N * 3);
    let fadeStart = 0;
    let fadeMs = FADE_MS;

    // State.
    let countries: GlobeCountry[] = [];
    const byAtlas = new Map<string, GlobeCountry>();
    let hover: string | null = null;
    let focus: string | null = null;
    const start = (props.initial && CENTROIDS[props.initial]) || homeRegion();
    const pov = { lat: Math.max(-60, Math.min(70, start[0])), lng: start[1], alt: ALT_START };
    let tween: { from: typeof pov; to: { lat: number; lng: number }; t0: number } | null = null;
    let lastTouch = 0;
    let inside = false;

    const c = new Color();
    function targets(ms: number) {
      from.set(colors.array as Float32Array);
      const hot = hover ?? focus;
      for (let i = 0; i < N; i++) {
        const k = byAtlas.get(IDS[CELLS[i * 3 + 2]!]!);
        if (k) shade(k.premium, pal, c);
        else c.copy(pal.none);
        if (k && k.fiat === hot) c.lerp(pal.hot, 0.35);
        to[i * 3] = c.r;
        to[i * 3 + 1] = c.g;
        to[i * 3 + 2] = c.b;
      }
      fadeStart = performance.now();
      fadeMs = ms;
      wake();
    }

    // Rings: pulsing for open High and Medium rifts, a still dot for Low, one-off flares.
    const ringGeo = new RingGeometry(0.82, 1, 48);
    const dotGeo = new CircleGeometry(1.1, 20);
    type Ring = { mesh: Mesh; mat: MeshBasicMaterial; phase: number; flare?: { t0: number } };
    let rings: Ring[] = [];
    const flares: Ring[] = [];
    function place(mesh: Mesh, at: [number, number], lift: number) {
      xyz(at[0], at[1], R + lift, mesh.position);
      mesh.lookAt(xyz(at[0], at[1], R * 2, v));
    }
    function buildRings() {
      for (const r of rings) {
        scene.remove(r.mesh);
        r.mat.dispose();
      }
      rings = [];
      countries.forEach((k, i) => {
        if (!k.rift) return;
        const mat = new MeshBasicMaterial({ color: pal.up, transparent: true, depthWrite: false });
        const mesh = new Mesh(k.rift === 'pulse' ? ringGeo : dotGeo, mat);
        place(mesh, atOf(k), 0.4);
        scene.add(mesh);
        rings.push({ mesh, mat, phase: k.rift === 'pulse' ? (i * 0.37) % 1 : -1 });
      });
    }

    // Labels: the top five by kept, flag, country and signed premium, hidden when they overlap.
    const lv = new Vector3();
    const camDir = new Vector3();
    function drawLabels(w: number, h: number) {
      const host = labelsEl.current;
      if (!host) return;
      camDir.copy(camera.position).normalize();
      const placed: [number, number, number, number][] = [];
      for (const node of Array.from(host.children) as HTMLElement[]) {
        const k = countries.find((x) => x.fiat === node.dataset.fiat);
        if (!k) continue;
        const at = atOf(k);
        xyz(at[0], at[1], R + 1, lv);
        const facing = lv.clone().normalize().dot(camDir);
        lv.project(camera);
        const x = ((lv.x + 1) / 2) * w;
        const y = ((1 - lv.y) / 2) * h;
        const bw = node.offsetWidth;
        const bh = node.offsetHeight;
        const rect: [number, number, number, number] = [x + 8, y - bh / 2, x + 8 + bw, y + bh / 2];
        const clash = placed.some(
          (p) => rect[0] < p[2] && rect[2] > p[0] && rect[1] < p[3] && rect[3] > p[1],
        );
        const show = facing > 0.4 && !clash && rect[2] < w && rect[0] > 0 && rect[1] > 0 && rect[3] < h;
        if (show) placed.push(rect);
        node.style.transform = `translate(${Math.round(rect[0])}px, ${Math.round(rect[1])}px)`;
        node.style.opacity = show ? '1' : '0';
      }
    }

    // Camera.
    function setCamera() {
      xyz(pov.lat, pov.lng, R * (1 + pov.alt), camera.position);
      camera.lookAt(0, 0, 0);
    }
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
    function turnTo(at: [number, number]) {
      let dl = at[1] - pov.lng;
      dl = ((((dl + 180) % 360) + 360) % 360) - 180;
      tween = {
        from: { ...pov },
        to: { lat: Math.max(-60, Math.min(70, at[0])), lng: pov.lng + dl },
        t0: performance.now(),
      };
      lastTouch = performance.now();
      wake();
    }

    // Size.
    let w = 1;
    let h = 1;
    const ro = new ResizeObserver(() => {
      w = el.clientWidth || 1;
      h = el.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      wake();
    });
    ro.observe(el);

    // Picking: ray to the sphere, then the nearest cell in a one-degree grid.
    const ray = new Raycaster();
    const ndc = new Vector2();
    function pick(px: number, py: number): string | null {
      ndc.set((px / w) * 2 - 1, -(py / h) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObject(body, false)[0];
      if (!hit) return null;
      const [lat, lng] = latLng(hit.point);
      let best = -1;
      let bd = 1.2;
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          let gl = Math.floor(lng) + b;
          if (gl < -180) gl += 360;
          if (gl >= 180) gl -= 360;
          for (const i of grid.get(`${Math.floor(lat) + a}:${gl}`) ?? []) {
            let dl = Math.abs(cellLng[i]! - lng);
            if (dl > 180) dl = 360 - dl;
            const d = Math.hypot(cellLat[i]! - lat, dl * Math.cos(lat * D2R));
            if (d < bd) [bd, best] = [d, i];
          }
        }
      return best < 0 ? null : (byAtlas.get(IDS[CELLS[best * 3 + 2]!]!)?.fiat ?? null);
    }
    function setHover(f: string | null, x: number, y: number) {
      if (f !== hover) {
        hover = f;
        targets(150);
      }
      canvas.style.cursor = f ? 'pointer' : drag ? 'grabbing' : 'grab';
      cb.current.onHover(f, x, y);
    }

    // Input: drag to rotate, pinch or ctrl/cmd + wheel to zoom. Plain wheel and vertical swipes scroll the page.
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; moved: number } | null = null;
    let pinch: { d: number; alt: number } | null = null;
    let pendingMove: { x: number; y: number } | null = null;
    const local = (e: PointerEvent | WheelEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      lastTouch = performance.now();
      tween = null;
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), alt: pov.alt };
        drag = null;
      } else {
        drag = { ...p, moved: 0 };
        canvas.setPointerCapture(e.pointerId);
      }
    };
    const onMove = (e: PointerEvent) => {
      const p = local(e);
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        pov.alt = Math.max(ALT_MIN, Math.min(ALT_MAX, (pinch.alt * pinch.d) / Math.max(d, 1)));
        lastTouch = performance.now();
        wake();
        return;
      }
      if (drag) {
        const dx = p.x - drag.x;
        const dy = p.y - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        const k = (0.25 * pov.alt) / ALT_START;
        pov.lng -= dx * k;
        pov.lat = Math.max(-75, Math.min(75, pov.lat + dy * k));
        drag.x = p.x;
        drag.y = p.y;
        lastTouch = performance.now();
        wake();
      }
      if (e.pointerType === 'mouse') pendingMove = p;
      wake();
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      const d = drag;
      drag = null;
      lastTouch = performance.now();
      if (d && d.moved < 6) {
        const p = local(e);
        const f = pick(p.x, p.y);
        if (f) cb.current.onSelect(f);
      }
    };
    const onEnter = () => {
      inside = true;
    };
    const onLeave = () => {
      inside = false;
      lastTouch = performance.now();
      setHover(null, 0, 0);
    };
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return; // the page scrolls
      e.preventDefault();
      pov.alt = Math.max(ALT_MIN, Math.min(ALT_MAX, pov.alt * Math.exp(e.deltaY * 0.002)));
      lastTouch = performance.now();
      wake();
    };
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerenter', onEnter);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const onLost = (e: Event) => {
      e.preventDefault();
      console.warn('[globe] WebGL context lost: showing the 2D map');
      stop();
      cb.current.onLost();
    };
    canvas.addEventListener('webglcontextlost', onLost);

    // Theme changes re-read the tokens.
    const retheme = () => {
      pal = palette();
      bodyMat.color.copy(pal.bg);
      (atmoMat.uniforms.color!.value as Color).copy(pal.accent);
      for (const r of rings) r.mat.color.copy(pal.up);
      targets(FADE_MS);
    };
    const mo = new MutationObserver(retheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', retheme);

    // Render loop: runs only while the globe is on screen and the tab is visible.
    let raf = 0;
    let visible = true;
    let last = performance.now();
    let ready = false;
    function frame(now: number) {
      raf = 0;
      const dt = Math.min(100, now - last);
      last = now;
      let busy = false;
      if (tween) {
        const t = Math.min(1, (now - tween.t0) / 800);
        const e = ease(t);
        pov.lat = tween.from.lat + (tween.to.lat - tween.from.lat) * e;
        pov.lng = tween.from.lng + (tween.to.lng - tween.from.lng) * e;
        if (t >= 1) tween = null;
        busy = true;
      } else if (!inside && !drag && !pinch && now - lastTouch > RESUME_MS) {
        pov.lng += (SPIN * dt) / 1000;
        busy = true;
      }
      setCamera();
      if (fadeStart) {
        const t = Math.min(1, (now - fadeStart) / fadeMs);
        const a = colors.array as Float32Array;
        for (let i = 0; i < a.length; i++) a[i] = from[i]! + (to[i]! - from[i]!) * t;
        colors.needsUpdate = true;
        if (t >= 1) fadeStart = 0;
        busy = true;
      }
      for (const r of rings) {
        if (r.phase < 0) {
          r.mesh.scale.setScalar(1);
          r.mat.opacity = 0.95;
          continue;
        }
        const p = (((now / 2000 + r.phase) % 1) + 1) % 1;
        r.mesh.scale.setScalar(0.5 + p * (RING_MAX - 0.5));
        r.mat.opacity = 0.9 * (1 - p);
        busy = true;
      }
      for (let i = flares.length - 1; i >= 0; i--) {
        const f = flares[i]!;
        const p = (now - f.flare!.t0) / 1600;
        if (p >= 1) {
          scene.remove(f.mesh);
          f.mat.dispose();
          flares.splice(i, 1);
          continue;
        }
        f.mesh.scale.setScalar(1 + p * RING_MAX * 2);
        f.mat.opacity = 1 - p;
        busy = true;
      }
      if (pendingMove) {
        const p = pendingMove;
        pendingMove = null;
        setHover(pick(p.x, p.y), p.x, p.y);
      }
      renderer.render(scene, camera);
      drawLabels(w, h);
      if (!ready) {
        ready = true;
        cb.current.onReady();
      }
      if (busy || drag || pinch) wake();
    }
    function wake() {
      if (!raf && visible && !document.hidden) {
        last = Math.max(last, performance.now() - 16);
        raf = requestAnimationFrame(frame);
      }
    }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      if (visible) wake();
      else stop();
    });
    io.observe(el);
    const onVis = () => (document.hidden ? stop() : wake());
    document.addEventListener('visibilitychange', onVis);

    api.current = {
      setCountries(list) {
        countries = list;
        byAtlas.clear();
        for (const k of list) for (const id of k.ids) byAtlas.set(id, k);
        buildRings();
        targets(FADE_MS);
      },
      setFocus(f) {
        focus = f;
        targets(150);
        const k = f ? countries.find((x) => x.fiat === f) : null;
        if (k) turnTo(atOf(k));
      },
      flare(fiat) {
        const k = countries.find((x) => x.fiat === fiat);
        if (!k) return;
        const mat = new MeshBasicMaterial({ color: pal.up, transparent: true, depthWrite: false });
        const mesh = new Mesh(ringGeo, mat);
        place(mesh, atOf(k), 0.5);
        scene.add(mesh);
        flares.push({ mesh, mat, phase: 0, flare: { t0: performance.now() } });
        wake();
      },
    };
    api.current.setCountries(cb.current.countries);
    setCamera();
    wake();

    return () => {
      stop();
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      mq.removeEventListener('change', retheme);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('wheel', onWheel);
      for (const m of [bodyMat, atmoMat, hexMat, ...rings.map((r) => r.mat), ...flares.map((r) => r.mat)])
        m.dispose();
      for (const g of [body.geometry, atmo.geometry, hexGeo, ringGeo, dotGeo]) g.dispose();
      hexes.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => api.current?.setCountries(props.countries), [props.countries]);
  useEffect(() => api.current?.setFocus(props.focus), [props.focus]);
  useEffect(() => {
    if (props.flare) api.current?.flare(props.flare.fiat);
  }, [props.flare]);

  const top = [...props.countries]
    .filter((k) => k.kept != null)
    .sort((a, b) => (b.kept ?? 0) - (a.kept ?? 0))
    .slice(0, 5);
  return (
    <div ref={box} className="globe-3d" style={{ filter: props.stale ? 'saturate(0.4)' : undefined }}>
      <div ref={labelsEl} className="globe-labels" aria-hidden="true">
        {top.map((k) => (
          <span key={`${k.fiat}:${k.label}`} data-fiat={k.fiat} className="globe-label">
            {k.label}
          </span>
        ))}
      </div>
    </div>
  );
}
