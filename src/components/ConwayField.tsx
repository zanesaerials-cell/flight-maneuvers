import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FT } from '../engine/kinematics';
import type { Frame, RunwaySpec } from '../engine/types';
import { CONWAY, type XZ } from '../data/conwayMap';
import { addGroundGrain } from './Terrain';

/*
 * Conway Regional (KCXW) around the runway. Positions come from data/conwayMap.ts.
 * Published facts: 2-light PAPI on the left at 3.0° (threshold crossing height 44 ft on
 * runway 4, 40 ft on runway 22), REIL and MIRL at both ends, two lighted wind cones, beacon.
 *
 * Runway frame, metres: −z toward the runway 22 threshold (northeast), −x northwest.
 */

const D2R = Math.PI / 180;
/**
 * Flat ground layers, 0 (terrain) to 3 (pavement paint). Each is pushed away from the camera,
 * lower layers further, so they never flicker against each other. Nothing is pulled toward
 * the camera: that would draw pavement over the tires standing on it.
 */
export const overlay = (layer: number) => ({ polygonOffset: true, polygonOffsetFactor: 4 - layer, polygonOffsetUnits: 4 * (4 - layer) });

const TWY_W = 11;
type Box = [x: number, z: number, sx: number, sy: number, sz: number, wall: string, roof?: string];

function Slab({ x, z, w, l, color, layer = 2, y = 0.2 }: { x: number; z: number; w: number; l: number; color: string; layer?: number; y?: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, y, z]} renderOrder={layer}>
      <planeGeometry args={[w, l, 1, Math.max(1, Math.round(l / 40))]} />
      <meshStandardMaterial color={color} roughness={1} {...overlay(layer)} />
    </mesh>
  );
}

/** Mown grass with the same grain as the fields around it. */
function Grass({ x, w, l, color, layer, y }: { x: number; w: number; l: number; color: string; layer: number; y: number }) {
  const mat = useMemo(() => { const m = new THREE.MeshStandardMaterial({ color, roughness: 1, ...overlay(layer) }); addGroundGrain(m); return m; }, [color, layer]);
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, y, 0]} renderOrder={layer} material={mat}><planeGeometry args={[w, l, 1, 80]} /></mesh>;
}

/** Many copies of one small shape in a single draw call. */
function Dots({ at, size, color, emissive }: { at: [number, number, number][]; size: number; color: string; emissive?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    at.forEach((p, i) => ref.current?.setMatrixAt(i, m.makeTranslation(...p)));
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [at]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, at.length]} frustumCulled={false}>
      <sphereGeometry args={[size, 8, 6]} />
      {emissive ? <meshBasicMaterial color={color} toneMapped={false} /> : <meshStandardMaterial color={color} />}
    </instancedMesh>
  );
}

/** Metal building with a shallow gable roof and a big door on the ramp side (+x). */
function Building({ b: [x, z, sx, sy, sz, wall, roof = '#8d959c'] }: { b: Box }) {
  const gable = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-sz / 2 - 0.4, 0); s.lineTo(sz / 2 + 0.4, 0); s.lineTo(0, Math.min(3, sz * 0.09)); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: sx + 0.8, bevelEnabled: false });
    g.rotateY(Math.PI / 2); g.translate(-sx / 2 - 0.4, 0, 0);
    return g;
  }, [sx, sz]);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, sy / 2, 0]}><boxGeometry args={[sx, sy, sz]} /><meshStandardMaterial color={wall} roughness={0.75} /></mesh>
      <mesh position={[0, sy, 0]} geometry={gable}><meshStandardMaterial color={roof} roughness={0.6} metalness={0.15} /></mesh>
      <mesh position={[sx / 2 + 0.05, sy * 0.42, 0]}><boxGeometry args={[0.1, sy * 0.8, sz * 0.7]} /><meshStandardMaterial color="#b9c0c6" roughness={0.6} /></mesh>
    </group>
  );
}

function ParkedPlane({ x, z, turn }: { x: number; z: number; turn: number }) {
  const white = <meshStandardMaterial color="#eef0ef" roughness={0.5} />;
  return (
    <group position={[x, 0, z]} rotation={[0, turn, 0]}>
      <mesh position={[0, 1.2, 0]}><boxGeometry args={[1.1, 1.1, 3.4]} />{white}</mesh>
      <mesh position={[0, 1.3, 2.9]}><boxGeometry args={[0.5, 0.5, 3]} />{white}</mesh>
      <mesh position={[0, 2, -0.2]}><boxGeometry args={[10.6, 0.16, 1.5]} />{white}</mesh>
      <mesh position={[0, 1.4, 4]}><boxGeometry args={[3.3, 0.1, 0.9]} />{white}</mesh>
      <mesh position={[0, 2.1, 4.1]}><boxGeometry args={[0.1, 1.5, 0.9]} />{white}</mesh>
      <mesh position={[0, 0.35, -0.2]}><boxGeometry args={[2.2, 0.5, 0.4]} /><meshStandardMaterial color="#333" /></mesh>
    </group>
  );
}

/** Red-and-white hold sign, readable from the taxiway side. */
function HoldSign({ x, z }: { x: number; z: number }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = '#b3141b'; g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#fff'; g.font = 'bold 76px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('4-22', 128, 52);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  return (
    <group position={[x, 0.7, z]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh><planeGeometry args={[2.4, 0.9]} /><meshBasicMaterial map={tex} /></mesh>
      <mesh rotation={[0, Math.PI, 0]}><planeGeometry args={[2.4, 0.9]} /><meshStandardMaterial color="#4a4d50" /></mesh>
    </group>
  );
}

/** Two-box PAPI for one end. Each box shows white above its angle and red below it, as seen from the airplane. */
function Papi({ end, lengthM, widthM, getFrame, center, heading, elevFt }: { end: 1 | -1 } & Pick<RunwaySpec, 'center' | 'heading' | 'lengthM' | 'widthM'> & { getFrame: () => Frame; elevFt: number }) {
  // end −1: runway 22 threshold (−z). The landing pilot's left is +x there, −x at the runway 4 end.
  // Set back so the 3° path crosses the threshold at the published height.
  const z = end * (lengthM / 2 - ((end === 1 ? 44 : 40) * FT) / Math.tan(3 * D2R)), side = -end;
  // Closer than this the pilot is beside the beams, not in them, so the reading stops climbing.
  const NEAR = 135;
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]), lamps = useRef<(THREE.Mesh | null)[]>([]);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const f = getFrame(), h = heading * D2R;
    const de = f.east - center[0], dn = f.north - center[1];
    const alongZ = -(de * Math.sin(h) + dn * Math.cos(h));
    const dist = (alongZ - z) * end;
    const ang = Math.atan2((f.altFt - elevFt + 5) * FT, Math.max(NEAR, dist)) / D2R;
    // Outer box 2.75°, inner box 3.25°: one white and one red on the 3.00° path.
    [3.25, 2.75].forEach((a, i) => mats.current[i]?.color.set(dist < 0 ? '#555' : ang > a ? '#ffffff' : '#ff1d10'));
    // The lamps are far brighter than their size: keep them visible down the approach.
    lamps.current.forEach((l) => l?.scale.setScalar(THREE.MathUtils.clamp(l.getWorldPosition(at).distanceTo(camera.position) / 85, 1, 11)));
  });
  return (
    <group>
      {[15, 24].map((d, i) => (
        <group key={d} position={[side * (widthM / 2 + d), 0.8, z]}>
          <mesh><boxGeometry args={[1.8, 0.7, 1]} /><meshStandardMaterial color="#e9e9e4" /></mesh>
          <mesh ref={(l) => { lamps.current[i] = l; }} position={[0, 0.3, end * 0.55]}><sphereGeometry args={[0.55, 12, 8]} /><meshBasicMaterial ref={(m) => { mats.current[i] = m; }} toneMapped={false} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Wind cone, optionally inside the segmented circle. Hangs nearly limp when the scene has no wind. */
function WindIndicator({ x, z, heading, wind, circle }: { x: number; z: number; heading: number; circle?: boolean; wind?: { fromDeg: number; kt: number } }) {
  const turn = wind ? -(wind.fromDeg + 180 - heading) * D2R : -0.6;
  const droop = wind ? THREE.MathUtils.clamp(1.2 - wind.kt * 0.085, 0.05, 1.2) : 1.25;
  return (
    <group position={[x, 0, z]}>
      {circle && Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[Math.cos(i * 30 * D2R) * 15, 0.25, Math.sin(i * 30 * D2R) * 15]} rotation={[0, -i * 30 * D2R, 0]}>
          <boxGeometry args={[1, 0.4, 3.6]} /><meshStandardMaterial color="#f4f4f0" />
        </mesh>
      ))}
      <mesh position={[0, 4, 0]}><cylinderGeometry args={[0.12, 0.16, 8, 10]} /><meshStandardMaterial color="#e8e8e8" /></mesh>
      <group rotation={[0, turn, 0]}>
        <group position={[0, 7.8, 0]} rotation={[-Math.PI / 2 - droop, 0, 0]}>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[0, 0.6 + i * 1.1, 0]}>
              <cylinderGeometry args={[0.75 - (i + 1) * 0.09, 0.75 - i * 0.09, 1.1, 16, 1, true]} />
              <meshStandardMaterial color={i % 2 ? '#ffffff' : '#ff6a13'} side={THREE.DoubleSide} roughness={0.9} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/** Flat shape on the ground from runway-frame points. */
function Patch({ pts, color, layer, y, water }: { pts: XZ[]; color: string; layer: number; y: number; water?: boolean }) {
  const geo = useMemo(() => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)))), [pts]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} geometry={geo} renderOrder={layer}>
      <meshStandardMaterial color={color} roughness={water ? 0.35 : 1} metalness={0} side={THREE.DoubleSide} {...overlay(layer)} />
    </mesh>
  );
}

/** Ribbon of constant width along a line: roads, taxilanes, streams. */
function Ribbon({ pts, w, color, layer, y, smooth, water }: { pts: XZ[]; w: number; color: string; layer: number; y: number; smooth?: boolean; water?: boolean }) {
  const geo = useMemo(() => {
    const line = smooth ? new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getPoints(pts.length * 8) : pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const pos: number[] = [], idx: number[] = [], t = new THREE.Vector3();
    line.forEach((p, i) => {
      t.copy(line[Math.min(line.length - 1, i + 1)]).sub(line[Math.max(0, i - 1)]).normalize();
      pos.push(p.x - t.z * w / 2, 0, p.z + t.x * w / 2, p.x + t.z * w / 2, 0, p.z - t.x * w / 2);
      if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(idx);
    return g;
  }, [pts, w, smooth]);
  return (
    <mesh position={[0, y, 0]} geometry={geo} renderOrder={layer}>
      <meshStandardMaterial color={color} roughness={water ? 0.35 : 1} side={THREE.DoubleSide} {...overlay(layer)} />
    </mesh>
  );
}

const WATER = '#5f7f78', PAVE = '#b9b6ae', LINE = '#d9b21c';

export function ConwayField({ center, heading, lengthM, widthM, wind, getFrame, elevFt }: RunwaySpec & { wind?: { fromDeg: number; kt: number }; getFrame: () => Frame; elevFt: number }) {
  const H = lengthM / 2, TWY = CONWAY.taxiwayX;
  const twyEnd = CONWAY.connectors[CONWAY.connectors.length - 1], twyMid = (twyEnd - H) / 2, twyL = twyEnd + H;
  const lights = useMemo(() => {
    const edge: [number, number, number][] = [], taxi: [number, number, number][] = [], green: [number, number, number][] = [];
    for (let z = -H; z <= H + 1; z += (2 * H) / 30) for (const s of [-1, 1]) edge.push([s * (widthM / 2 + 2), 0.6, z]);
    for (let z = -H + 30; z <= twyEnd - 20; z += 61) for (const s of [-1, 1]) taxi.push([TWY + s * (TWY_W / 2 + 1.5), 0.5, z]);
    for (const e of [-1, 1]) for (const k of [-14, -11, -8, 8, 11, 14]) green.push([k, 0.5, e * (H + 1.5)]);
    return { edge, taxi, green };
  }, [H, widthM, TWY, twyEnd]);
  const [tx, tz] = CONWAY.terminal;
  const buildings: Box[] = [
    ...CONWAY.hangars.map(([x, z, sx, sz], i): Box => [x, z, sx, i > 4 ? 10.5 : 9, sz, ['#e4e6e4', '#d9dcdc', '#e7e6e0'][i % 3], '#c9d3da']),
    [CONWAY.community[0], CONWAY.community[1], CONWAY.community[2], 9, CONWAY.community[3], '#dfe2e2', '#aab2b8'],
    ...CONWAY.tHangars.map(([x, z]): Box => [x, z, 91, 4.6, 16, '#dcdedb', '#c3c9cd']),
    [tx, tz, 17, 5.2, 35, '#cdbfa8', '#5f6f7c'],
  ];
  const ramp = CONWAY.aprons[1];
  const rampX = Math.max(...ramp.map((p) => p[0])), rampZ = ramp.reduce((a, p) => a + p[1], 0) / ramp.length;
  return (
    <group position={[center[0], 0, -center[1]]} rotation={[0, -heading * D2R, 0]}>
      {/* River, side channel and woods northwest of the field */}
      {CONWAY.woods.map((w, i) => <Patch key={i} pts={w} color="#56693f" layer={0.6} y={0.05} />)}
      <Patch pts={CONWAY.river} color={WATER} layer={1} y={0.08} water />
      {CONWAY.channels.map((c, i) => <Ribbon key={i} pts={c.pts} w={c.w} color={WATER} layer={1.2} y={0.09} smooth water />)}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[CONWAY.pond[0], 0.1, CONWAY.pond[1]]} renderOrder={1}><circleGeometry args={[25, 24]} /><meshStandardMaterial color={WATER} roughness={0.35} {...overlay(1)} /></mesh>
      {/* Mown airfield, then a lighter strip along the runway */}
      <Grass x={-60} w={330} l={lengthM + 420} color="#7f9a58" layer={1} y={0.08} />
      <Grass x={0} w={150} l={lengthM + 300} color="#8ea864" layer={1.5} y={0.12} />
      {CONWAY.roads.map((r, i) => <Ribbon key={i} pts={r} w={i > 3 ? 7 : 8} color="#8d8b86" layer={2} y={0.18} />)}
      {/* Taxiway A, connectors, taxilanes and aprons */}
      <Slab x={TWY} z={twyMid} w={TWY_W} l={twyL} color={PAVE} />
      <Slab x={TWY} z={twyMid} w={0.4} l={twyL} color={LINE} layer={3} y={0.24} />
      {CONWAY.connectors.map((z) => (
        <group key={z}>
          <Slab x={TWY / 2} z={z} w={-TWY + TWY_W} l={12} color={PAVE} />
          <Slab x={TWY / 2 - 5} z={z} w={-TWY - 24} l={0.4} color={LINE} layer={3} y={0.24} />
          {/* Hold-short lines */}
          {[-61.6, -60.7, -59.5, -58.6].map((x) => <Slab key={x} x={x} z={z} w={0.35} l={12} color={LINE} layer={3} y={0.24} />)}
          <HoldSign x={-61} z={z + (z === twyEnd ? -9 : 9)} />
        </group>
      ))}
      {CONWAY.aprons.map((a, i) => <Patch key={i} pts={a} color={i === 1 ? '#bdbbb4' : PAVE} layer={2} y={0.2} />)}
      {CONWAY.carparks.map((a, i) => <Patch key={i} pts={a} color="#c4c3be" layer={2} y={0.19} />)}
      {CONWAY.taxiways.map((t, i) => <Ribbon key={i} pts={t} w={12} color={PAVE} layer={2} y={0.2} />)}
      {buildings.map((b, i) => <Building key={i} b={b} />)}
      {/* Terminal windows */}
      <mesh position={[tx + 8.7, 2.4, tz]}><boxGeometry args={[0.3, 2.2, 27]} /><meshStandardMaterial color="#36506a" roughness={0.2} metalness={0.4} /></mesh>
      {/* Self-serve fuel at the northwest side of the terminal ramp */}
      <group position={[tx + 14, 0, tz - 34]}>
        <mesh position={[0, 1.6, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[1.4, 1.4, 8, 16]} /><meshStandardMaterial color="#f3f3f0" /></mesh>
        <mesh position={[4, 1, 0]}><boxGeometry args={[0.8, 2, 1]} /><meshStandardMaterial color="#c0282d" /></mesh>
      </group>
      {/* Beacon */}
      <mesh position={[CONWAY.beacon[0], 9, CONWAY.beacon[1]]}><cylinderGeometry args={[0.35, 0.6, 18, 8]} /><meshStandardMaterial color="#d8d8d4" /></mesh>
      <mesh position={[CONWAY.beacon[0], 18.6, CONWAY.beacon[1]]}><boxGeometry args={[1.4, 1.2, 1.4]} /><meshStandardMaterial color="#3a8f5a" /></mesh>
      {[-48, -34, -20, 14, 28, 42].map((dz, i) => <ParkedPlane key={dz} x={rampX - (i % 3 === 1 ? 46 : 50)} z={rampZ + dz} turn={Math.PI / 2 + 0.06 * (i - 2)} />)}
      {CONWAY.windCones.map(([x, z], i) => <WindIndicator key={i} x={x} z={z} heading={heading} wind={wind} circle={i === 1} />)}
      {([-1, 1] as const).map((end) => (
        <group key={end}>
          <Papi end={end} lengthM={lengthM} widthM={widthM} center={center} heading={heading} getFrame={getFrame} elevFt={elevFt} />
          {/* REIL: one each side of the threshold */}
          {[-1, 1].map((s) => <mesh key={s} position={[s * (widthM / 2 + 13), 0.7, end * H]}><boxGeometry args={[0.9, 0.9, 0.7]} /><meshBasicMaterial color="#fffbe8" /></mesh>)}
        </group>
      ))}
      <Dots at={lights.edge} size={0.32} color="#fffdf0" emissive />
      <Dots at={lights.green} size={0.3} color="#25d366" emissive />
      <Dots at={lights.taxi} size={0.26} color="#2b62ff" emissive />
    </group>
  );
}
