import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FT } from '../engine/kinematics';
import type { Frame, RunwaySpec } from '../engine/types';
import { addGroundGrain } from './Terrain';

/*
 * Conway Regional (KCXW) around the runway. Published facts: 2-light PAPI on the left at
 * 3.00°, REIL and MIRL at both ends, full-length parallel taxiway on the northwest side,
 * lighted wind indicator with a segmented circle, beacon; terminal ramp midfield with
 * self-serve fuel at its northwest corner, corporate apron at the north end and a
 * 46-unit T-hangar complex at the south end. Exact building and connector positions
 * are approximate.
 *
 * Runway frame, metres: −z toward the runway 22 threshold (northeast), −x northwest.
 */

const D2R = Math.PI / 180;
/** Ground overlays: drawn after the terrain and pulled toward the camera so they never flicker or vanish at shallow angles. */
export const overlay = (layer: number) => ({ polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -4 * layer });

const TWY = -120, TWY_W = 11;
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
    <mesh position={[x, 0.7, z]} rotation={[0, -Math.PI / 2, 0]}><planeGeometry args={[2.4, 0.9]} /><meshBasicMaterial map={tex} side={THREE.DoubleSide} /></mesh>
  );
}

/** Two-box PAPI for one end. Each box shows white above its angle and red below it, as seen from the airplane. */
function Papi({ end, lengthM, widthM, getFrame, center, heading, elevFt }: { end: 1 | -1 } & Pick<RunwaySpec, 'center' | 'heading' | 'lengthM' | 'widthM'> & { getFrame: () => Frame; elevFt: number }) {
  // end −1: runway 22 threshold (−z). The landing pilot's left is +x there, −x at the runway 4 end.
  const z = end * (lengthM / 2 - 1000 * FT), side = -end;
  const mats = useRef<(THREE.MeshBasicMaterial | null)[]>([]), lamps = useRef<(THREE.Mesh | null)[]>([]);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    const f = getFrame(), h = heading * D2R;
    const de = f.east - center[0], dn = f.north - center[1];
    const alongZ = -(de * Math.sin(h) + dn * Math.cos(h));
    const dist = (alongZ - z) * end;
    const ang = Math.atan2((f.altFt - elevFt + 5) * FT, Math.max(1, dist)) / D2R;
    // Outer box 2.75°, inner box 3.25°: one white and one red on the 3.00° path.
    [3.25, 2.75].forEach((a, i) => mats.current[i]?.color.set(dist < 0 ? '#555' : ang > a ? '#ffffff' : '#ff1d10'));
    // The lamps are far brighter than their size: keep them visible down the approach.
    lamps.current.forEach((l) => l?.scale.setScalar(THREE.MathUtils.clamp(l.getWorldPosition(at).distanceTo(camera.position) / 110, 1, 5)));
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

/** Wind indicator inside its segmented circle. Hangs nearly limp when the scene has no wind. */
function WindIndicator({ x, z, heading, wind }: { x: number; z: number; heading: number; wind?: { fromDeg: number; kt: number } }) {
  const turn = wind ? -(wind.fromDeg + 180 - heading) * D2R : -0.6;
  const droop = wind ? THREE.MathUtils.clamp(1.2 - wind.kt * 0.085, 0.05, 1.2) : 1.25;
  return (
    <group position={[x, 0, z]}>
      {Array.from({ length: 12 }, (_, i) => (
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

export function ConwayField({ center, heading, lengthM, widthM, wind, getFrame, elevFt }: RunwaySpec & { wind?: { fromDeg: number; kt: number }; getFrame: () => Frame; elevFt: number }) {
  const H = lengthM / 2;
  const mid = -77;                                  // midfield before the runway 4 end was extended
  const connectors = [-H + 6, -H * 0.5, mid, H * 0.42, H - 6];
  const lights = useMemo(() => {
    const edge: [number, number, number][] = [], taxi: [number, number, number][] = [], green: [number, number, number][] = [];
    for (let z = -H; z <= H + 1; z += (2 * H) / 30) for (const s of [-1, 1]) edge.push([s * (widthM / 2 + 2), 0.6, z]);
    for (let z = -H; z <= H; z += 61) for (const s of [-1, 1]) taxi.push([TWY + s * (TWY_W / 2 + 1.5), 0.5, z]);
    for (const e of [-1, 1]) for (const k of [-14, -11, -8, 8, 11, 14]) green.push([k, 0.5, e * (H + 1.5)]);
    return { edge, taxi, green };
  }, [H, widthM]);
  const buildings: Box[] = [
    // Terminal ramp: terminal (6,300 sq ft) and community hangar.
    [-262, mid - 38, 17, 5.2, 35, '#cdbfa8', '#5f6f7c'],
    [-268, mid + 42, 32, 9, 38, '#e2e4e3', '#7d8890'],
    // Corporate apron, north end.
    ...[0, 1, 2, 3].map((i): Box => [-268, -H + 190 + i * 52, 34, 9.5, 40, i % 2 ? '#d9dcdc' : '#e7e6e0', '#6f7b84']),
    // T-hangars, south end: four rows, 46 units.
    ...[0, 1, 2, 3].map((i): Box => [-215, H - 420 + i * 42, i < 2 ? 78 : 72, 4.6, 14, '#dcdedb', '#9aa3aa']),
  ];
  const line = '#d9b21c';
  return (
    <group position={[center[0], 0, -center[1]]} rotation={[0, -heading * D2R, 0]}>
      {/* Mown airfield, then a lighter strip along the runway. */}
      <Grass x={-95} w={620} l={lengthM + 620} color="#7f9a58" layer={1} y={0.08} />
      <Grass x={0} w={150} l={lengthM + 300} color="#8ea864" layer={1.5} y={0.12} />
      {/* Taxiway and connectors */}
      <Slab x={TWY} z={0} w={TWY_W} l={lengthM} color="#b0aea8" />
      <Slab x={TWY} z={0} w={0.4} l={lengthM} color={line} layer={3} y={0.24} />
      {connectors.map((z) => (
        <group key={z}>
          <Slab x={TWY / 2} z={z} w={-TWY} l={12} color="#b0aea8" />
          <Slab x={TWY / 2 - 5} z={z} w={-TWY - 24} l={0.4} color={line} layer={3} y={0.24} />
          {/* Hold-short lines */}
          {[-61.6, -60.7, -59.5, -58.6].map((x) => <Slab key={x} x={x} z={z} w={0.35} l={12} color={line} layer={3} y={0.24} />)}
          <HoldSign x={-61} z={z + 9} />
        </group>
      ))}
      {/* Terminal ramp, corporate apron, T-hangar lanes */}
      <Slab x={-187} z={mid} w={125} l={170} color="#bbb9b3" />
      <Slab x={-187} z={-H + 268} w={125} l={220} color="#b6b4ae" />
      <Slab x={-190} z={H - 357} w={145} l={185} color="#a9a7a2" />
      {/* Car park and access road */}
      <Slab x={-310} z={mid} w={40} l={90} color="#6e6e6e" />
      <Slab x={-345} z={0} w={7} l={lengthM + 620} color="#74726e" />
      {buildings.map((b, i) => <Building key={i} b={b} />)}
      {/* Terminal windows */}
      <mesh position={[-253.3, 2.4, mid - 38]}><boxGeometry args={[0.3, 2.2, 27]} /><meshStandardMaterial color="#36506a" roughness={0.2} metalness={0.4} /></mesh>
      {/* Self-serve fuel, northwest corner of the terminal ramp */}
      <group position={[-238, 0, mid - 76]}>
        <mesh position={[0, 1.6, 0]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[1.4, 1.4, 8, 16]} /><meshStandardMaterial color="#f3f3f0" /></mesh>
        <mesh position={[4, 1, 0]}><boxGeometry args={[0.8, 2, 1]} /><meshStandardMaterial color="#c0282d" /></mesh>
      </group>
      {/* Beacon */}
      <mesh position={[-300, 9, mid + 75]}><cylinderGeometry args={[0.35, 0.6, 18, 8]} /><meshStandardMaterial color="#d8d8d4" /></mesh>
      <mesh position={[-300, 18.6, mid + 75]}><boxGeometry args={[1.4, 1.2, 1.4]} /><meshStandardMaterial color="#3a8f5a" /></mesh>
      {[-62, -46, -30, 12, 28, 44].map((dz, i) => <ParkedPlane key={dz} x={i % 3 === 1 ? -200 : -205} z={mid + dz} turn={Math.PI / 2 + 0.06 * (i - 2)} />)}
      <WindIndicator x={85} z={-H + 370} heading={heading} wind={wind} />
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
