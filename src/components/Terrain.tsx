import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CONWAY, type XZ } from '../data/conwayMap';
import { D2R } from '../engine/kinematics';
import type { ManeuverRun } from '../engine/types';

/*
 * River-bottom farmland: fields divided on a one-mile section grid with gravel roads on
 * the section lines, tree lines and a few farmsteads. One texture covers 2 × 2 sections;
 * the shader adds slow colour drift so the repeat does not show, and fine grain up close.
 */

const SECTION = 1609.34, TILE = SECTION * 2;
const PHONE = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

const rng = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function fieldTexture(roads: boolean) {
  const S = 2048, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, r = rng(41);
  const crops = ['#7e9654', '#8b9f5e', '#6f8a4b', '#a39c66', '#b3a676', '#94a062', '#8a7f5c', '#7b9150', '#9da66c', '#86985a'];
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    const min = 190;
    if (depth > 0 && Math.max(w, h) > min * 1.6 && r() > 0.12) {
      const k = [0.5, 0.5, 0.33, 0.66][Math.floor(r() * 4)];
      if (w * (0.8 + r() * 0.4) > h) { split(x, y, w * k, h, depth - 1); split(x + w * k, y, w * (1 - k), h, depth - 1); }
      else { split(x, y, w, h * k, depth - 1); split(x, y + h * k, w, h * (1 - k), depth - 1); }
      return;
    }
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = crops[Math.floor(r() * crops.length)]; g.fillRect(x, y, w, h);
    // Damp and dry patches
    for (let i = 0; i < 5; i++) {
      const px = x + r() * w, py = y + r() * h, pr = 30 + r() * 110;
      const gr = g.createRadialGradient(px, py, 0, px, py, pr);
      const dark = r() > 0.5;
      gr.addColorStop(0, dark ? 'rgba(50,62,30,0.07)' : 'rgba(214,200,150,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x, y, w, h);
    }
    // Rows
    g.strokeStyle = `rgba(45,55,28,${0.05 + r() * 0.08})`; g.lineWidth = 1;
    const across = r() > 0.5, gap = 4 + Math.floor(r() * 3);
    g.beginPath();
    for (let k = 0; k < (across ? h : w); k += gap) { if (across) { g.moveTo(x, y + k); g.lineTo(x + w, y + k); } else { g.moveTo(x + k, y); g.lineTo(x + k, y + h); } }
    g.stroke();
    // Ditch or fence line around the field
    g.strokeStyle = 'rgba(74,88,46,0.55)'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
    g.restore();
  };
  for (const x of [0, S / 2]) for (const y of [0, S / 2]) split(x, y, S / 2, S / 2, 4);
  // Gravel roads with grass verges on the section lines (texture edges and middle)
  const road = (w: number, col: string) => {
    g.fillStyle = col;
    for (const k of [0, S / 2, S]) { g.fillRect(k - w / 2, 0, w, S); g.fillRect(0, k - w / 2, S, w); }
  };
  if (roads) { road(16, '#7f9458'); road(5, '#c0b397'); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Slow colour drift across the landscape plus fine grain near the camera. */
export function addGroundGrain(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vGround;
        float gh(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
        float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec2 w = vGround + 30000.0;
          float drift = gn(w / 1300.0) * 0.65 + gn(w / 430.0) * 0.35;
          diffuseColor.rgb *= mix(vec3(0.86, 0.95, 0.84), vec3(1.12, 1.05, 0.98), drift);
          float d = length(vViewPosition);
          float near = 1.0 - smoothstep(60.0, 700.0, d);
          diffuseColor.rgb *= 1.0 + near * (gn(w * 0.9) * 0.5 + gn(w * 0.17) * 0.5 - 0.5) * 0.34;
        }`);
  };
  m.customProgramCacheKey = () => 'ground';
}

export function Terrain({ run }: { run: ManeuverRun }) {
  const { scene } = run;
  // Put the maneuver in the middle of a section. A long road in the scene lies on a section line instead.
  const longRoad = scene.roads.find((r) => Math.hypot(r.to[0] - r.from[0], r.to[1] - r.from[1]) > 3000);
  const ox = SECTION / 2, oz = longRoad ? 0 : SECTION / 2;     // world position of a section corner
  const size = TILE * 12, airport = !!scene.runways;
  const mat = useMemo(() => {
    const map = fieldTexture(!airport);   // Conway draws its own roads
    const m = new THREE.MeshStandardMaterial({ map, roughness: 1, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 16 });   // ground layer 0
    addGroundGrain(m);
    return m;
  }, [airport]);
  const geo = useMemo(() => {
    // Subdivided: huge single triangles lose depth precision when clipped near the camera.
    const g = new THREE.PlaneGeometry(size, size, 96, 96);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 12);
    return g;
  }, [size]);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[ox, 0, oz]} geometry={geo} material={mat} />
      <Trees run={run} ox={ox} oz={oz} />
    </>
  );
}

const inside = (p: XZ, poly: XZ[]) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j];
    if (az > p[1] !== bz > p[1] && p[0] < ((bx - ax) * (p[1] - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};
const nearLine = (p: XZ, line: XZ[], d: number) => line.some(([bx, bz], i) => {
  if (!i) return false;
  const [ax, az] = line[i - 1], u = THREE.MathUtils.clamp(((p[0] - ax) * (bx - ax) + (p[1] - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
  return Math.hypot(p[0] - ax - u * (bx - ax), p[1] - az - u * (bz - az)) < d;
});

/** Tree lines, woods and farmsteads around the scene, kept clear of the runway, markers and roads. */
function Trees({ run, ox, oz }: { run: ManeuverRun; ox: number; oz: number }) {
  const { trees, barns } = useMemo(() => {
    const r = rng(977), { scene } = run;
    const [ce, cn] = scene.frameCenter, R = Math.min(4200, Math.max(2600, scene.frameRadius * 1.6));
    const rw = scene.runways?.[0];
    const clear = (x: number, z: number) => {
      if (rw) {
        const h = rw.heading * D2R, dx = x - rw.center[0], dz = z + rw.center[1];
        const along = Math.abs(dx * Math.sin(h) - dz * Math.cos(h)), across = dx * Math.cos(h) + dz * Math.sin(h);
        if (along < rw.lengthM / 2 + 330 && across > -560 && across < 240) return false;
        if (Math.abs(across) < 170) return false;                       // approach and departure paths
        const q: XZ = [across, -(dx * Math.sin(h) - dz * Math.cos(h))];
        if (inside(q, CONWAY.river) || CONWAY.channels.some((c) => nearLine(q, c.pts, c.w / 2 + 6)) || CONWAY.roads.some((l) => nearLine(q, l, 14))) return false;
      }
      for (const m of scene.markers ?? []) if (Math.hypot(x - m.east, z + m.north) < (m.kind === 'silo' ? 70 : Math.hypot(m.width ?? 100, m.length ?? 400) / 2 + 40)) return false;
      for (const q of scene.roads) {
        const [ax, az, bx, bz] = [q.from[0], -q.from[1], q.to[0], -q.to[1]];
        const u = THREE.MathUtils.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
        if (Math.hypot(x - ax - u * (bx - ax), z - az - u * (bz - az)) < 14) return false;
      }
      return true;
    };
    const trees: [number, number, number, number][] = [], barns: [number, number, number][] = [];
    const add = (x: number, z: number, s: number) => { if (Math.hypot(x - ce, z + cn) < R && clear(x, z)) trees.push([x, z, s, r()]); };
    const max = PHONE ? 1300 : 2400;
    if (rw) {
      // River woods: fill the traced outlines, thinner on phones.
      const h = rw.heading * D2R, gap = PHONE ? 42 : 30;
      for (const w of CONWAY.woods) {
        const xs = w.map((p) => p[0]), zs = w.map((p) => p[1]);
        for (let x = Math.min(...xs); x < Math.max(...xs); x += gap) for (let z = Math.min(...zs); z < Math.max(...zs); z += gap) {
          const q: XZ = [x + (r() - 0.5) * gap, z + (r() - 0.5) * gap];
          if (inside(q, w)) add(rw.center[0] + q[0] * Math.cos(h) - q[1] * Math.sin(h), -rw.center[1] + q[0] * Math.sin(h) + q[1] * Math.cos(h), (PHONE ? 2 : 1.6) + r() * 0.8);
        }
      }
    }
    const base = trees.length;
    for (let tries = 0; tries < 900 && trees.length < base + max * (rw ? 0.5 : 1); tries++) {
      // Lines beside section roads and half-section fences, or loose woods.
      const x0 = ce + (r() * 2 - 1) * R, z0 = -cn + (r() * 2 - 1) * R;
      const kind = r();
      if (kind < 0.7) {
        const ns = r() > 0.5, step = r() > 0.45 ? SECTION / 2 : SECTION;
        const snap = (v: number, o: number) => Math.round((v - o) / step) * step + o + (r() > 0.5 ? 13 : -13);
        const n = 8 + Math.floor(r() * 26), gap = 9 + r() * 8;
        const x = ns ? snap(x0, ox) : x0, z = ns ? z0 : snap(z0, oz);
        for (let i = 0; i < n; i++) add(x + (ns ? r() * 5 : i * gap), z + (ns ? i * gap : r() * 5), 0.7 + r() * 0.7);
      } else if (kind < 0.93) {
        const n = 14 + Math.floor(r() * 34), rad = 25 + r() * 70;
        for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * rad; add(x0 + Math.cos(a) * d * 1.6, z0 + Math.sin(a) * d, 0.8 + r() * 0.8); }
      } else if (barns.length < 26 && clear(x0, z0) && clear(x0 + 30, z0 + 30)) {
        barns.push([x0, z0, r()]);
        for (let i = 0; i < 6; i++) add(x0 + 25 + r() * 25, z0 - 25 + r() * 50, 0.9 + r() * 0.5);
      }
    }
    return { trees, barns };
  }, [run, ox, oz]);

  const crowns = useRef<THREE.InstancedMesh>(null), walls = useRef<THREE.InstancedMesh>(null), roofs = useRef<THREE.InstancedMesh>(null);
  const crown = useMemo(() => {
    // Rough rounded crown, darker underneath, reaching the ground so no trunk is needed at a distance.
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = 1 + 0.16 * Math.sin(v.x * 7 + v.y * 5) * Math.cos(v.z * 6 - v.y * 3);
      p.setXYZ(i, v.x * k, v.y * k * 1.15 + 0.95, v.z * k);
      const c = THREE.MathUtils.lerp(0.55, 1.12, (v.y + 1) / 2);
      col.set([c, c, c], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color();
    trees.forEach(([x, z, s, k], i) => {
      o.position.set(x, 0, z); o.rotation.set(0, k * 6.28, 0); o.scale.set(4.6 * s * (0.85 + k * 0.4), 5.6 * s, 4.6 * s); o.updateMatrix();
      crowns.current!.setMatrixAt(i, o.matrix);
      crowns.current!.setColorAt(i, c.setHSL(0.24 + k * 0.05, 0.3 + k * 0.1, 0.24 + k * 0.08));
    });
    barns.forEach(([x, z, k], i) => {
      o.rotation.set(0, k > 0.5 ? 0 : Math.PI / 2, 0); o.position.set(x, 0, z); o.scale.set(9 + k * 6, 4.5, 16 + k * 14); o.updateMatrix();
      walls.current!.setMatrixAt(i, o.matrix); roofs.current!.setMatrixAt(i, o.matrix);
      walls.current!.setColorAt(i, c.set(['#a5473a', '#d9d6cc', '#c3c7c9', '#e6e1d3'][Math.floor(k * 3.99)]));
    });
    for (const m of [crowns, walls, roofs]) if (m.current) { m.current.instanceMatrix.needsUpdate = true; if (m.current.instanceColor) m.current.instanceColor.needsUpdate = true; }
  }, [trees, barns]);
  const [wall, roof] = useMemo(() => {
    const w = new THREE.BoxGeometry(1, 1, 1); w.translate(0, 0.5, 0);
    const s = new THREE.Shape(); s.moveTo(-0.54, 0.98); s.lineTo(0.54, 0.98); s.lineTo(0, 1.6); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.04, bevelEnabled: false }); g.translate(0, 0, -0.52);
    return [w, g];
  }, []);
  const key = `${run.id}-${trees.length}-${barns.length}`;
  return (
    <group key={key}>
      <instancedMesh ref={crowns} args={[crown, undefined, trees.length]} frustumCulled={false}><meshStandardMaterial vertexColors roughness={1} flatShading /></instancedMesh>
      <instancedMesh ref={walls} args={[wall, undefined, barns.length]} frustumCulled={false}><meshStandardMaterial roughness={0.9} /></instancedMesh>
      <instancedMesh ref={roofs} args={[roof, undefined, barns.length]} frustumCulled={false}><meshStandardMaterial color="#8b9196" roughness={0.6} /></instancedMesh>
    </group>
  );
}
