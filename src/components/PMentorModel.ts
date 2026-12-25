import * as THREE from 'three';
import { PM, pmentorRig, ySpan } from '../data/pmentorShape';

/**
 * Tecnam P-Mentor, built in code for this app (an original model, not derived from
 * any third-party mesh). Published dimensions: length 6.74 m, span 9.00 m,
 * height 2.50 m, wing area 11.9 m² (128 sq ft), cabin width 1.19 m, two-blade MT
 * constant-speed propeller. Canopy, gear and cowling details follow photos of N92CF.
 *
 * Model frame (same as every model in the app): nose −Z, right wing +X, up +Y,
 * metres, origin at the CG. Movable parts are separate named objects so the app
 * can hinge them: aileronL/R, flapL/R, elevator (the all-moving stabilator),
 * rudder, prop. Hinge lines and the prop hub are exported for the rig.
 */

// ── Materials ────────────────────────────────────────────────────────────────
function materials() {
  return {
    // Double-sided so every generated surface shades correctly whichever way it was wound.
    white: new THREE.MeshStandardMaterial({ name: 'paint', color: '#f5f6f4', roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide }),
    grey: new THREE.MeshStandardMaterial({ name: 'grey', color: '#8a9096', roughness: 0.5, metalness: 0.4 }),
    dark: new THREE.MeshStandardMaterial({ name: 'interior', color: '#2b2f34', roughness: 0.85 }),
    tire: new THREE.MeshStandardMaterial({ name: 'tire', color: '#151617', roughness: 0.95 }),
    prop: new THREE.MeshStandardMaterial({ name: 'prop', color: '#eceeec', roughness: 0.45, side: THREE.DoubleSide }),
    tipPaint: new THREE.MeshStandardMaterial({ name: 'tips', color: '#c8283a', roughness: 0.5, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ name: 'glass', color: '#5d7380', roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }),
  };
}

// ── Airfoils ─────────────────────────────────────────────────────────────────
/** NACA 4-digit section as a closed loop (upper TE→LE, lower LE→TE), chord 0..1. */
function naca(m: number, p: number, t: number, n = 28, from = 0, to = 1): [number, number][] {
  const pts = (side: 1 | -1) => {
    const out: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const b = (i / n) * Math.PI;
      const xn = (1 - Math.cos(b)) / 2;                 // cosine spacing: dense at LE and TE
      const x = from + (to - from) * xn;
      const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
      const yc = p > 0 ? (x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x)) : 0;
      out.push([x, yc + side * yt]);
    }
    return out;
  };
  const up = pts(1).reverse(), lo = pts(-1);
  return [...up, ...lo.slice(from === 0 ? 1 : 0)];
}

/**
 * Extrude a closed 2D loop (u along the chord, v thickness) between stations.
 * Each station maps (u, v) to a point in the model frame. Smooth around the loop,
 * flat caps at both ends.
 */
function extrude(loop: [number, number][], stations: ((u: number, v: number) => THREE.Vector3)[], mat: THREE.Material, name: string) {
  const L = loop.length, S = stations.length;
  const pos: number[] = [], idx: number[] = [];
  for (const st of stations) for (const [u, v] of loop) { const p = st(u, v); pos.push(p.x, p.y, p.z); }
  for (let s = 0; s < S - 1; s++) for (let i = 0; i < L; i++) {
    const a = s * L + i, b = s * L + ((i + 1) % L), c = (s + 1) * L + i, d = (s + 1) * L + ((i + 1) % L);
    idx.push(a, c, b, b, c, d);
  }
  const side = new THREE.BufferGeometry();
  side.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  side.setIndex(idx);
  side.computeVertexNormals();
  const group = new THREE.Group();
  group.name = name;
  group.add(new THREE.Mesh(side, mat));
  // End caps
  const tri = THREE.ShapeUtils.triangulateShape(loop.map(([u, v]) => new THREE.Vector2(u, v)), []);
  for (const [k, st] of [[0, stations[0]], [1, stations[S - 1]]] as const) {
    const cp: number[] = [];
    for (const [u, v] of loop) { const p = st(u, v); cp.push(p.x, p.y, p.z); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    g.setIndex(tri.flatMap(([a, b, c]) => (k === 0 ? [a, b, c] : [a, c, b])));
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, mat));
  }
  return group;
}

// ── Lofted bodies ────────────────────────────────────────────────────────────
interface Section { z: number; w: number; top: number; bot: number; n?: number }

/**
 * Section at z: each dimension follows a monotone cubic (PCHIP) through the control
 * sections, so the surface is smooth with no flat spots and no overshoot.
 */
function sectionAt(secs: Section[], z: number): Section {
  const zs = secs.map((s) => s.z);
  const f = (key: 'w' | 'top' | 'bot' | 'n') => pchip(zs, secs.map((s) => (key === 'n' ? s.n ?? 2.4 : s[key])), z);
  return { z, w: f('w'), top: f('top'), bot: f('bot'), n: f('n') };
}
function pchip(xs: number[], ys: number[], x: number) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  const h = xs.slice(1).map((v, i) => v - xs[i]);
  const d = h.map((hi, i) => (ys[i + 1] - ys[i]) / hi);
  const m = ys.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    if (d[i - 1] * d[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  let i = 0; while (x > xs[i + 1]) i++;
  const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
}

/** Superellipse loft along Z. `half` builds only the upper half (for the canopy). */
function loft(secs: Section[], rings: number, seg: number, mat: THREE.Material, name: string, half = false) {
  const z0 = secs[0].z, z1 = secs[secs.length - 1].z;
  const pos: number[] = [], idx: number[] = [];
  const M = half ? seg + 1 : seg;
  for (let r = 0; r <= rings; r++) {
    const s = sectionAt(secs, z0 + ((z1 - z0) * r) / rings);
    const mid = (s.top + s.bot) / 2, hh = (s.top - s.bot) / 2, e = 2 / (s.n ?? 2.4);
    for (let j = 0; j < M; j++) {
      const th = half ? (j / seg) * Math.PI : (j / seg) * Math.PI * 2;
      const c = Math.cos(th), sn = Math.sin(th);
      const x = s.w * Math.sign(c) * Math.abs(c) ** e;
      const y = half ? s.bot + (s.top - s.bot) * Math.abs(sn) ** e : mid + hh * Math.sign(sn) * Math.abs(sn) ** e;
      pos.push(x, y, s.z);
    }
  }
  for (let r = 0; r < rings; r++) for (let j = 0; j < (half ? seg : M); j++) {
    const jn = half ? j + 1 : (j + 1) % M;
    const a = r * M + j, b = r * M + jn, c = (r + 1) * M + j, d = (r + 1) * M + jn;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.name = name;
  return m;
}

// ── Cabin and canopy ─────────────────────────────────────────────────────────
/**
 * The canopy is one shell that grows out of the fuselage: its lower edge follows a sill
 * curve cut into the fuselage, so the front and rear edges sweep round by themselves.
 * A drawn mask splits it into black frame, white fairing and clear glass.
 */
const CAN = { z0: -1.06, z1: 1.52 };
function canopyAt(fus: Section[], z: number) {
  const f = sectionAt(fus, z), at = (pts: [number, number][]) => pchip(pts.map((p) => p[0]), pts.map((p) => p[1]), z);
  const drop = at([[CAN.z0, 0], [-0.9, 0.012], [-0.65, 0.07], [-0.3, 0.145], [0.1, 0.17], [0.5, 0.2], [0.85, 0.28], [1.15, 0.24], [1.38, 0.1], [CAN.z1, 0]]);
  const top = at([[CAN.z0, f.top + 0.002], [-1.0, 0.252], [-0.9, 0.305], [-0.68, 0.46], [-0.4, 0.595], [-0.05, 0.69], [0.3, 0.715], [0.65, 0.69], [1.0, 0.62], [1.3, 0.52], [CAN.z1, f.top + 0.002]]);
  const sill = f.top - drop, mid = (f.top + f.bot) / 2, hh = (f.top - f.bot) / 2, n = f.n ?? 2.4;
  const w = f.w * Math.max(0, 1 - Math.abs(Math.min(1, (sill - mid) / hh)) ** n) ** (1 / n);
  return { sill, top: Math.max(top, f.top + 0.002), w: w + 0.008 };
}

function canopyShell(fus: Section[], inset: number) {
  const R = 110, S = 64, pos: number[] = [], uv: number[] = [], idx: number[] = [], arc: number[] = [];
  for (let r = 0; r <= R; r++) {
    const z = CAN.z0 + ((CAN.z1 - CAN.z0) * r) / R, c = canopyAt(fus, z), e = 2 / 2.25;
    let len = 0, px = 0, py = 0;
    for (let j = 0; j <= S; j++) {
      const th = (j / S) * Math.PI, cs = Math.cos(th), sn = Math.max(0, Math.sin(th));
      const x = (c.w - inset) * Math.sign(cs) * Math.abs(cs) ** e, y = c.sill + (c.top - inset - c.sill) * sn ** e;
      if (j && j <= S / 2) len += Math.hypot(x - px, y - py);
      px = x; py = y;
      pos.push(x, y, z); uv.push(r / R, j / S);
      if (r && j) { const a = (r - 1) * (S + 1) + j - 1; idx.push(a, a + 1, a + S + 1, a + 1, a + S + 2, a + S + 1); }
    }
    arc.push(len);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return { g, arc };
}

/** Black frame and white fairing, transparent where the glass is. x runs along the canopy, y from sill over the top to sill. */
function canopyMask(arc: number[]) {
  const W = 1024, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, im = g.createImageData(W, H);
  // Signed distance to a rounded box, metres; negative inside.
  const box = (z: number, s: number, za: number, zb: number, sa: number, sb: number, r: number) => {
    const dx = Math.max(za + r - z, z - zb + r), dy = Math.max(sa + r - s, s - sb + r);
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - r;
  };
  const soft = (d: number) => Math.min(1, Math.max(0, 0.5 - d / 0.006));
  for (let x = 0; x < W; x++) {
    const z = CAN.z0 + ((CAN.z1 - CAN.z0) * (x + 0.5)) / W, k = ((x + 0.5) / W) * (arc.length - 1), i = Math.min(arc.length - 2, Math.floor(k));
    const half = arc[i] + (arc[i + 1] - arc[i]) * (k - i);
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H, s = Math.min(v, 1 - v) * 2 * half;            // metres up from the sill
      const fromTop = half - s;
      const shield = box(z, s, -2, -0.02, 0.07, 9, 0.2);                       // windshield, one piece over the top
      const side = Math.max(box(z, s, 0.06, 1.04, 0.075, 9, 0.24), 0.2 - fromTop);   // sliding canopy, black roof strip left between the sides
      const glass = Math.max(soft(shield), soft(side));
      const black = soft(Math.min(z - 0.07, box(z, s, -0.2, 1.1, 0.03, 9, 0.3)));
      const col = 26 + (240 - 26) * (1 - black), o = (y * W + x) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = col; im.data[o + 3] = 255 * (1 - glass);
    }
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function buildCabin(root: THREE.Group, fus: Section[], mat: ReturnType<typeof materials>) {
  // Open the fuselage above the sill, pulling the edge of the cut onto the sill curve so it is clean.
  const cut = (m: THREE.Mesh) => {
    const p = m.geometry.attributes.position, idx = m.geometry.index!, keep: number[] = [];
    const above = Array.from({ length: p.count }, (_, i) => {
      const z = p.getZ(i);
      return z > CAN.z0 && z < CAN.z1 && p.getY(i) >= canopyAt(fus, z).sill;
    });
    for (let i = 0; i < idx.count; i += 3) {
      const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
      if (!t.every((k) => above[k])) keep.push(...t);
    }
    above.forEach((a, i) => { if (a) { const c = canopyAt(fus, p.getZ(i)); p.setXYZ(i, Math.sign(p.getX(i)) * Math.min(Math.abs(p.getX(i)), c.w - 0.008), Math.min(p.getY(i), c.sill), p.getZ(i)); } });
    // Vertices of cut triangles that were nearer the middle slide out to the sill's edge.
    const edge = new Set(keep.filter((k) => above[k]));
    edge.forEach((k) => { const c = canopyAt(fus, p.getZ(k)); if (Math.abs(p.getX(k)) > 1e-4) p.setX(k, Math.sign(p.getX(k)) * (c.w - 0.008)); });
    m.geometry.setIndex(keep);
    return m;
  };
  root.add(cut(loft(fus, 220, 120, mat.white, 'fuselage')));
  const liner = new THREE.MeshStandardMaterial({ name: 'interior', color: '#3a3f45', roughness: 0.9, side: THREE.DoubleSide });
  root.add(cut(loft(fus.map((s) => ({ ...s, w: s.w * 0.965, top: s.top - 0.012, bot: s.bot + 0.02 })), 220, 120, liner, 'liner')));

  // Cabin: coaming and panel with two displays, seats with headrests, centre console, rear shelf.
  const seatMat = new THREE.MeshStandardMaterial({ name: 'seat', color: '#a79f8f', roughness: 0.9 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; root.add(o); return o; };
  // Coaming: follows the inside of the windshield base and rises gently to the panel.
  {
    const pos: number[] = [], idx: number[] = [], N = 14, M = 12;
    for (let i = 0; i <= N; i++) for (let k = 0; k <= M; k++) {
      const z = -1.0 + (0.52 * i) / N, c = canopyAt(fus, z), u = (k / M) * 2 - 1;
      pos.push(u * Math.max(0, c.w - 0.02), Math.min(c.top - 0.015, c.sill + 0.005 + (0.02 + 0.09 * (i / N)) * (1 - u * u)), z);
      if (i && k) { const a = (i - 1) * (M + 1) + k - 1; idx.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    root.add(new THREE.Mesh(g, liner));
  }
  add(new THREE.BoxGeometry(0.92, 0.24, 0.03), mat.dark, 0, 0.1, -0.5, -0.12);
  const screen = new THREE.MeshStandardMaterial({ name: 'screen', color: '#23507a', emissive: '#173a5c', roughness: 0.3 });
  for (const x of [-0.22, 0.22]) add(new THREE.BoxGeometry(0.26, 0.15, 0.01), screen, x, 0.13, -0.48, -0.12);
  for (const x of [-0.27, 0.27]) {
    const cushion = new THREE.SphereGeometry(1, 18, 12); cushion.scale(0.215, 0.07, 0.25); add(cushion, seatMat, x, -0.14, 0.12, 0.08);
    const back = new THREE.SphereGeometry(1, 20, 14); back.scale(0.215, 0.33, 0.065); add(back, seatMat, x, 0.12, 0.42, 0.2);
    const head = new THREE.SphereGeometry(1, 16, 12); head.scale(0.12, 0.09, 0.045); add(head, seatMat, x, 0.46, 0.5, 0.15);
  }
  add(new THREE.BoxGeometry(1.12, 0.02, 1.25), liner, 0, -0.24, 0.12);      // floor, over the wing roots
  add(new THREE.BoxGeometry(0.1, 0.12, 0.7), mat.dark, 0, -0.12, -0.1);
  add(new THREE.BoxGeometry(0.9, 0.03, 0.55), liner, 0, 0.12, 0.85);

  const inner = canopyShell(fus, 0.006), outer = canopyShell(fus, 0);
  const glass = new THREE.Mesh(inner.g, mat.glass); glass.name = 'canopy'; glass.renderOrder = 6;
  const frame = new THREE.Mesh(outer.g, new THREE.MeshStandardMaterial({ name: 'canopyFrame', map: canopyMask(outer.arc), alphaTest: 0.5, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide }));
  frame.name = 'canopyFrame';
  root.add(frame, glass);
}

// ── The airplane ─────────────────────────────────────────────────────────────
export function buildPMentor(): THREE.Group {
  const mat = materials();
  const root = new THREE.Group();
  root.name = 'p-mentor';

  // Fuselage: cowling behind the spinner, wide cabin, turtle deck behind the canopy, slim tail cone.
  const fuselage: Section[] = [
    { z: -1.97, w: 0.2, top: 0.07, bot: -0.2, n: 2.2 },
    { z: -1.75, w: 0.36, top: 0.13, bot: -0.36, n: 2.4 },
    { z: -1.35, w: 0.45, top: 0.19, bot: -0.45, n: 2.6 },
    { z: -0.95, w: 0.52, top: 0.24, bot: -0.5, n: 2.8 },
    { z: -0.55, w: 0.6, top: 0.27, bot: -0.53, n: 3 },
    { z: 0.05, w: 0.62, top: 0.28, bot: -0.53, n: 3 },
    { z: 0.6, w: 0.6, top: 0.36, bot: -0.5, n: 3 },
    { z: 1.0, w: 0.52, top: 0.5, bot: -0.43, n: 2.8 },
    { z: 1.6, w: 0.36, top: 0.42, bot: -0.3, n: 2.6 },
    { z: 2.4, w: 0.22, top: 0.32, bot: -0.15, n: 2.4 },
    { z: 3.2, w: 0.14, top: 0.28, bot: -0.04, n: 2.3 },
    { z: 3.9, w: 0.09, top: 0.27, bot: 0.03, n: 2.2 },
    { z: 4.42, w: 0.03, top: 0.24, bot: 0.12, n: 2 },
  ];
  buildCabin(root, fuselage, mat);

  // Cowling details: cheek inlets either side of the spinner, two lower intakes, landing light.
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat.dark);
    eye.scale.set(0.06, 0.032, 0.06); eye.position.set(s * 0.215, 0.0, -1.915); eye.rotation.y = -s * 0.75; root.add(eye);
    const inlet = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat.dark);
    inlet.scale.set(0.085, 0.036, 0.06); inlet.position.set(s * 0.15, -0.215, -1.9); inlet.rotation.set(0.35, -s * 0.55, 0); root.add(inlet);
  }
  const chin = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), mat.dark);
  chin.scale.set(0.12, 0.026, 0.05); chin.position.set(0, -0.285, -1.845); chin.rotation.x = 0.6; root.add(chin);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 10), new THREE.MeshStandardMaterial({ name: 'lamp', color: '#f4f4ec', roughness: 0.2, metalness: 0.3 }));
  lamp.position.set(0, -0.35, -1.755); root.add(lamp);

  // Spinner and two-blade propeller.
  const sp = PM.spinner;
  // Pointed ogive spinner, turned from its profile.
  const spinner = new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 19 }, (_, i) => {
    const t = i / 18; return new THREE.Vector2(sp.r * (1 - t ** 1.75), t * (sp.baseZ - sp.tipZ));
  }), 32), mat.white);
  spinner.rotation.x = -Math.PI / 2;                 // axis (+Y) now points forward (−Z)
  spinner.position.set(0, sp.y, sp.baseZ);
  const prop = new THREE.Group(); prop.name = 'prop';
  const hub = pmentorRig().propHub;
  for (const s of [1, -1]) {
    const blade = extrude(naca(0, 0, 0.12, 10), [0.13, 0.3, 0.5, 0.7, 0.86, 1].map((r) => {
      const chord = r < 0.2 ? 0.075 : 0.155 - 0.075 * r ** 3;
      const twist = (35 - 22 * r) * Math.PI / 180;
      return (u: number, v: number) => {
        // Chord in the plane of rotation, turned by the blade angle; thickness perpendicular to it.
        const cu = (u - 0.3) * chord, cv = v * chord;
        const x = cu * Math.cos(twist) - cv * Math.sin(twist), z = cu * Math.sin(twist) + cv * Math.cos(twist);
        return new THREE.Vector3(s * x, s * r * PM.propRadius, z);
      };
    }), mat.prop, 'blade');
    prop.add(blade);
    // Red tip with a thin second stripe.
    for (const [r, h] of [[0.955, 0.075], [0.875, 0.018]]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.108, h, 0.018), mat.tipPaint);
      tip.position.set(s * 0.02, s * PM.propRadius * r, 0.008); tip.rotation.y = -s * 0.24; prop.add(tip);
    }
  }
  prop.position.set(...hub);
  root.add(prop, spinner);

  // Wing: fixed front 73 % of chord over the whole span; flaps and ailerons aft of the hinge.
  const w = PM.wing;
  const at = (x: number) => (u: number, v: number) => new THREE.Vector3(x, ySpan(x) + v * w.chord, w.le + u * w.chord);
  const front = naca(0.04, 0.4, 0.15, 30, 0, w.hingeAt - 0.01);
  for (const s of [-1, 1]) {
    root.add(extrude(front, [at(s * w.rootX), at(s * w.tipX)], mat.white, 'wing'));
    // Rounded tip
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8), mat.white);
    tip.scale.set(0.16, 0.19, w.chord * 0.95);
    tip.position.set(s * (w.tipX + 0.01), ySpan(w.tipX) + 0.025, w.le + w.chord * 0.48); root.add(tip);
    const aft = naca(0.04, 0.4, 0.15, 14, w.hingeAt, 1);
    const L = s < 0 ? 'L' : 'R';
    for (const [name, [a, b]] of [[`flap${L}`, PM.flapSpan], [`aileron${L}`, PM.aileronSpan]] as const) {
      root.add(extrude(aft, [at(s * a), at(s * b)], mat.white, name));
    }
    // Short fixed trailing edge between flap and aileron, and outboard of the aileron.
    root.add(extrude(aft, [at(s * PM.flapSpan[1]), at(s * PM.aileronSpan[0])], mat.white, 'wingTe'));
    root.add(extrude(aft, [at(s * PM.aileronSpan[1]), at(s * w.tipX)], mat.white, 'wingTe'));
  }

  // All-moving stabilator.
  const st = PM.stab;
  const stabAt = (x: number) => (u: number, v: number) => new THREE.Vector3(x, st.y + v * st.chord * (1 - 0.15 * Math.abs(x) / st.span), st.le + u * st.chord * (1 - 0.15 * Math.abs(x) / st.span) + 0.06 * Math.abs(x) / st.span);
  root.add(extrude(naca(0, 0, 0.1, 22), [stabAt(-st.span), stabAt(0), stabAt(st.span)], mat.white, 'elevator'));

  // Fin and rudder.
  const f = PM.fin;
  const finAt = (y: number) => {
    const u0 = (y - f.rootY) / (f.tipY - f.rootY);
    const le = f.rootLe + (f.tipLe - f.rootLe) * u0, c = f.rootChord + (f.tipChord - f.rootChord) * u0;
    return (u: number, v: number) => new THREE.Vector3(v * c, y, le + u * c);
  };
  root.add(extrude(naca(0, 0, 0.1, 24, 0, f.hingeAt - 0.01), [finAt(f.rootY - 0.05), finAt(f.tipY)], mat.white, 'fin'));
  root.add(extrude(naca(0, 0, 0.1, 12, f.hingeAt, 1), [finAt(f.rootY - 0.2), finAt(f.tipY)], mat.white, 'rudder'));
  const finCap = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 6), mat.white);
  finCap.scale.set(0.035, 0.05, f.tipChord * 0.98); finCap.position.set(0, f.tipY, f.tipLe + f.tipChord * 0.5); root.add(finCap);

  // Fixed tricycle gear, no wheel fairings (as the school flies it).
  const wh = PM.wheels;
  const wheel = (x: number, z: number, r: number) => {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(r - 0.062, 0.062, 12, 28), mat.tire);
    tire.rotation.y = Math.PI / 2; tire.scale.z = 1.15; g.add(tire);
    const hubM = new THREE.Mesh(new THREE.CylinderGeometry(r - 0.06, r - 0.06, 0.09, 16), mat.grey);
    hubM.rotation.z = Math.PI / 2; g.add(hubM);
    g.position.set(x, wh.groundY + r, z);
    return g;
  };
  for (const s of [-1, 1]) {
    root.add(wheel(s * wh.mainX, wh.mainZ, wh.mainR));
    // Spring-steel leg from the fuselage side to the axle.
    const top = new THREE.Vector3(s * 0.42, -0.46, wh.mainZ), bot = new THREE.Vector3(s * (wh.mainX - 0.08), wh.groundY + wh.mainR + 0.05, wh.mainZ);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, top.distanceTo(bot), 0.12), mat.white);
    leg.position.copy(top).add(bot).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bot).normalize());
    root.add(leg);
  }
  root.add(wheel(0, wh.noseZ, wh.noseR));
  // Nose leg: tapered white fairing raked forward, with a fork down to the axle.
  const between = (a: THREE.Vector3, b: THREE.Vector3, geo: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(geo, m); o.position.copy(a).add(b).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize()); root.add(o);
  };
  const axle = new THREE.Vector3(0, wh.groundY + wh.noseR, wh.noseZ), knee = new THREE.Vector3(0, axle.y + wh.noseR + 0.06, wh.noseZ - 0.09), legTop = new THREE.Vector3(0, -0.4, wh.noseZ + 0.12);
  const fairing = new THREE.CylinderGeometry(0.085, 0.055, legTop.distanceTo(knee), 16); fairing.scale(0.62, 1, 1.25);
  between(legTop, knee, fairing, mat.white);
  const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 10), mat.white); kneeCap.position.copy(knee); root.add(kneeCap);
  for (const s of [-1, 1]) between(knee.clone().setX(s * 0.05), axle.clone().setX(s * 0.085), new THREE.BoxGeometry(0.02, knee.distanceTo(axle), 0.045), mat.white);

  root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return root;
}
