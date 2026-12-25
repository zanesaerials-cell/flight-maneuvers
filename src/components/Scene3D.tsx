import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Line2 } from 'three-stdlib';
import type { Frame, ManeuverRun, RunwaySpec, SceneLabel, SceneMarker } from '../engine/types';
import { D2R, FT, angDiff, sampleAt } from '../engine/kinematics';
import { playback } from '../store/playback';
import type { AircraftProfile } from '../data/aircraft';
import { AircraftModel, wheelContactsFor } from './AircraftModel';

export type ViewMode = 'chase' | 'side' | 'top';

const SKY = '#a9c7e3';
const MAGENTA = '#e23ad8';

/** Top of the runway paint layer; the tires rest exactly on it. */
const SURFACE_Y = 0.3;
/** Height of the airplane's centre of gravity above the tire contact points at zero pitch. */
let WHEEL_CONTACTS: THREE.Vector3[] = [new THREE.Vector3(0, -1.06, 0)];
let CG_HEIGHT = 1.06;
/** Use the airplane on screen for ground contact. One scene is shown at a time. */
function useAirplane(ac: AircraftProfile) {
  WHEEL_CONTACTS = wheelContactsFor(ac);
  CG_HEIGHT = -WHEEL_CONTACTS[0].y;
}
/** Scene position of the CG. Altitude is measured to the wheels, so 0 ft AGL = tires on the runway. */
const toWorld = (f: Pick<Frame, 'east' | 'north' | 'altFt'>, elevFt: number, out = new THREE.Vector3()) =>
  out.set(f.east, (f.altFt - elevFt) * FT + SURFACE_Y + CG_HEIGHT, -f.north);

const _contact = new THREE.Vector3();
/**
 * Lowest tire point below the CG for the airplane's current attitude.
 * Used to keep the wheels exactly on the surface while pitched up in the
 * flare, on rotation, or with the nosewheel down.
 */
function lowestWheel(rot: THREE.Euler, scale: number) {
  let lo = Infinity;
  for (const p of WHEEL_CONTACTS) lo = Math.min(lo, _contact.copy(p).multiplyScalar(scale).applyEuler(rot).y);
  return lo;
}

// Render resolution: phones and tablets start lower, and any device drops to 1× if
// the frame rate sags, then climbs back when there is headroom.
const TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
const DPR_MAX = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, TOUCH ? 1.5 : 2) : 1;

export function Scene3D({ run, mode, ac }: { run: ManeuverRun; mode: ViewMode; ac: AircraftProfile }) {
  useAirplane(ac);
  const [dpr, setDpr] = useState(DPR_MAX);
  return (
    <Canvas
      dpr={dpr}
      camera={{ fov: 50, near: 1.5, far: 40000, position: [0, 300, 60] }}
      gl={{ antialias: true }}
      style={{ touchAction: 'none' }}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(DPR_MAX)} flipflops={3} onFallback={() => setDpr(1)} />
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 2500, 14000]} />
      <hemisphereLight args={["#dfeeff", "#7d8a6a", 0.9]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-3000, 5000, 2000]} intensity={1.6} />
      <World run={run} mode={mode} ac={ac} />
    </Canvas>
  );
}

function World({ run, mode, ac }: { run: ManeuverRun; mode: ViewMode; ac: AircraftProfile }) {
  const elev = run.scene.groundElevFt;
  // Every part of the scene (airplane, camera, control surfaces, gear) samples the
  // same instant: the frame is computed once per clock time, whoever asks first.
  const cache = useRef<{ t: number; f: Frame }>({ t: -1, f: run.frames[0] });
  const getFrame = useMemo(() => () => {
    const t = playback.time;
    if (cache.current.t !== t) cache.current = { t, f: sampleAt(run.frames, run.dt, t) };
    return cache.current.f;
  }, [run]);
  const plane = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const flown = useRef<Line2>(null);

  const shadowTex = useMemo(() => {
    // Soft high-wing silhouette: a wide ellipse for the wing over a narrow one for the fuselage.
    const c = document.createElement('canvas');
    c.width = 256; c.height = 192;
    const g = c.getContext('2d')!;
    g.filter = 'blur(6px)';
    g.fillStyle = 'rgba(0,0,0,0.32)';
    g.beginPath(); g.ellipse(128, 70, 118, 18, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(128, 100, 16, 82, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(128, 172, 40, 9, 0, 0, Math.PI * 2); g.fill();
    return new THREE.CanvasTexture(c);
  }, []);
  const pathPts = useMemo(() => run.frames.filter((_, i) => i % 4 === 0).map((f) => toWorld(f, elev)), [run, elev]);
  const groundPts = useMemo(() => pathPts.map((p) => new THREE.Vector3(p.x, 0.6, p.z)), [pathPts]);

  useFrame(() => {
    const f = getFrame();
    const g = plane.current;
    if (g) {
      const scale = mode === 'top' ? 9 : 1;
      g.rotation.set(f.pitch * D2R, -f.heading * D2R, -f.bank * D2R, 'YXZ');
      g.scale.setScalar(scale);
      const agl = (f.altFt - elev) * FT;
      // On the ground the lowest wheel rests on the surface; in the air the airplane
      // pivots about its CG, so the tires' contact law fades out with height.
      const onGround = 1 - THREE.MathUtils.smoothstep(agl, 1.5, 12);
      const lift = THREE.MathUtils.lerp(CG_HEIGHT * scale, -lowestWheel(g.rotation, scale), onGround);
      g.position.set(f.east, SURFACE_Y + agl + lift, -f.north);
    }
    if (shadow.current) {
      shadow.current.position.set(f.east, SURFACE_Y + 0.02, -f.north);
      shadow.current.rotation.set(-Math.PI / 2, 0, -f.heading * D2R);
      shadow.current.scale.setScalar(mode === 'top' ? 9 : 1);
    }
    const line = flown.current;
    if (line) {
      const idx = Math.max(1, Math.floor(playback.time / run.dt / 4));
      (line.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min(idx, pathPts.length - 1);
    }
  });

  return (
    <>
      <Ground />
      {run.scene.roads.map((r, i) => <RoadStrip key={i} {...r} />)}
      {run.scene.runways?.map((r, i) => <Runway key={i} {...r} />)}
      {run.scene.labels?.map((l, i) => <LegLabel key={i} label={l} elevFt={elev} />)}
      {run.scene.markers?.map((m, i) => <Marker key={i} {...m} />)}
      {/* At the runway the windsock shows the wind; the big arrow is only for the top-down view. */}
      {run.scene.wind && (!run.scene.runways || mode === 'top') && (
        <WindArrow fromDeg={run.scene.wind.fromDeg} kt={run.scene.wind.kt} at={run.scene.runways
          ? [run.scene.frameCenter[0] - run.scene.frameRadius * 0.4, -run.scene.frameCenter[1] - run.scene.frameRadius * 0.4]
          : [run.scene.frameCenter[0] - 700, -run.scene.frameCenter[1] - 500]} />
      )}

      {/* Planned path (faint) and flown path (magenta, like a G1000 active leg). */}
      <Line points={pathPts} color={MAGENTA} lineWidth={1.5} transparent opacity={0.25} />
      <Line ref={flown} points={pathPts} color={MAGENTA} lineWidth={3.5} />
      <Line points={groundPts} color="#3b2f45" lineWidth={1.5} transparent opacity={0.45} />

      <mesh ref={shadow} renderOrder={4}>
        <planeGeometry args={[11.5, 8.6]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-5} polygonOffsetUnits={-20} />
      </mesh>
      <group ref={plane}><AircraftModel ac={ac} getFrame={getFrame} /></group>

      <CameraRig run={run} mode={mode} getFrame={getFrame} />
    </>
  );
}

function CameraRig({ run, mode, getFrame }: { run: ManeuverRun; mode: ViewMode; getFrame: () => Frame }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, size } = useThree();
  const state = useRef({ mode: '' as ViewMode | '', heading: 0 });
  const elev = run.scene.groundElevFt;
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => { state.current.mode = ''; }, [run, mode]);

  useFrame(() => {
    const ctl = controls.current;
    if (!ctl) return;
    const f = getFrame();
    const p = toWorld(f, elev, tmp);
    const cam = camera as THREE.PerspectiveCamera;

    if (state.current.mode !== mode) {
      if (mode === 'top') {
        const [ce, cn] = run.scene.frameCenter;
        const fitV = run.scene.frameRadius / Math.tan((cam.fov / 2) * D2R);
        const fit = size.width < size.height ? fitV * (size.height / size.width) : fitV;
        ctl.target.set(ce, 0, -cn);
        cam.position.set(ce, fit * 1.05, -cn + fit * 0.02);
      } else {
        const off = mode === 'chase'
          ? new THREE.Vector3(0, 6, 26).applyAxisAngle(new THREE.Vector3(0, 1, 0), -f.heading * D2R)
          : new THREE.Vector3(70, 6, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), -run.bugs.heading * D2R);
        ctl.target.copy(p);
        cam.position.copy(p).add(off);
      }
      state.current = { mode, heading: f.heading };
      ctl.update();
      return;
    }

    if (mode !== 'top') {
      const offset = cam.position.clone().sub(ctl.target);
      if (mode === 'chase') {
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -angDiff(state.current.heading, f.heading) * D2R);
      }
      ctl.target.copy(p);
      cam.position.copy(p).add(offset);
    }
    state.current.heading = f.heading;
    ctl.update();
  });

  return (
    <OrbitControls
      ref={controls}
      enableDamping={false}
      enablePan={mode === 'top'}
      minDistance={mode === 'top' ? 200 : 12}
      maxDistance={mode === 'top' ? 9000 : 900}
      maxPolarAngle={Math.PI * 0.495}
    />
  );
}

function Ground() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 1024;
    const g = c.getContext('2d')!;
    const fields = ['#7c9a54', '#8aa65d', '#6f8f4a', '#a8a065', '#98a85f', '#b5a974', '#7a9350', '#8d9d58'];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const cell = 128;
    for (let y = 0; y < 1024; y += cell) {
      for (let x = 0; x < 1024; x += cell) {
        const split = rnd() > 0.5;
        const k = 0.35 + rnd() * 0.3;
        g.fillStyle = fields[Math.floor(rnd() * fields.length)];
        g.fillRect(x, y, cell, cell);
        g.fillStyle = fields[Math.floor(rnd() * fields.length)];
        if (split) g.fillRect(x, y, cell * k, cell); else g.fillRect(x, y, cell, cell * k);
        // crop rows
        g.strokeStyle = 'rgba(40,55,25,0.08)';
        g.lineWidth = 1;
        for (let r = 4; r < cell; r += 6) {
          g.beginPath();
          if (split) { g.moveTo(x + r, y); g.lineTo(x + r, y + cell); } else { g.moveTo(x, y + r); g.lineTo(x + cell, y + r); }
          g.stroke();
        }
      }
    }
    g.strokeStyle = 'rgba(70,60,40,0.35)';
    g.lineWidth = 2;
    for (let i = 0; i <= 1024; i += cell) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(24, 24);
    t.anisotropy = 8;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    // Subdivided: huge single triangles lose depth precision when clipped near the camera,
    // which let the terrain show through the runway close to the airplane.
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[40000, 40000, 100, 100]} />
      <meshStandardMaterial map={tex} roughness={1} />
    </mesh>
  );
}

function RoadStrip({ from, to, width }: { from: [number, number]; to: [number, number]; width: number }) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
  return (
    <mesh position={[(from[0] + to[0]) / 2, 0.3, -(from[1] + to[1]) / 2]} rotation={[-Math.PI / 2, 0, ang]} renderOrder={2}>
      <planeGeometry args={[len, width]} />
      <meshStandardMaterial color="#5d5a55" roughness={1} {...overlay(2)} />
    </mesh>
  );
}

function WindArrow({ fromDeg, kt, at }: { fromDeg: number; kt: number; at: [number, number] }) {
  const shape = useMemo(() => {
    const s = new THREE.Shape();
    // Arrow pointing +Y in shape space (downwind direction after rotation).
    s.moveTo(-25, -120); s.lineTo(25, -120); s.lineTo(25, 40); s.lineTo(70, 40);
    s.lineTo(0, 140); s.lineTo(-70, 40); s.lineTo(-25, 40); s.closePath();
    return s;
  }, []);
  const toward = (fromDeg + 180) * D2R;
  return (
    <group position={[at[0], 1, at[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, -toward]}>
        <shapeGeometry args={[shape]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.85} />
      </mesh>
      <Html position={[0, 40, 0]} center distanceFactor={2400} zIndexRange={[5, 0]}>
        <div className="wind-tag">Wind {String(fromDeg).padStart(3, '0')}° at {kt} kt</div>
      </Html>
    </group>
  );
}

function LegLabel({ label, elevFt }: { label: SceneLabel; elevFt: number }) {
  return (
    <Html position={[label.east, (label.altFt - elevFt) * FT, -label.north]} center zIndexRange={[5, 0]}>
      <div className="leg-tag">{label.text}</div>
    </Html>
  );
}

/**
 * Runway with FAA non-precision markings: threshold bars, runway numbers,
 * dashed centerline and aiming-point markers 1,000 ft in. Plus a mown
 * safety area and a full-length parallel taxiway on the left of the low end.
 */
/** Ground overlays: drawn after the terrain and pulled toward the camera so they never flicker or vanish at shallow angles. */
const overlay = (layer: number) => ({ polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -4 * layer });

function Runway({ center, heading, lengthM, widthM, ends }: RunwaySpec) {
  const tex = useMemo(() => {
    const W = 256, H = 4096;
    const pxW = W / widthM, pxL = H / lengthM;
    const ft = 0.3048;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.fillStyle = '#b9b7b1';
    g.fillRect(0, 0, W, H);
    // Concrete panel joints
    g.strokeStyle = 'rgba(90,88,84,0.25)';
    g.lineWidth = 1;
    for (let x = W / 4; x < W; x += W / 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 6 * pxL) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // Tire marks in the touchdown zones
    g.fillStyle = 'rgba(40,38,36,0.18)';
    for (const sgn of [1, -1]) {
      const y0 = sgn === 1 ? H - 900 * ft * pxL : 900 * ft * pxL;
      g.fillRect(W / 2 - 22, Math.min(y0, y0 - sgn * 500 * ft * pxL), 44, 500 * ft * pxL);
    }
    g.fillStyle = '#fafafa';
    const stripeW = 5.75 * ft * pxW, stripeL = 150 * ft * pxL;
    const margin = 6 * ft * pxL;
    const drawEnd = (bottom: boolean, label: string) => {
      // y measured from the threshold toward the runway middle
      const Y = (d: number, len: number) => (bottom ? H - d - len : d);
      // Threshold bars: 8 stripes for a 100 ft runway, 4 each side of centre.
      const gap = (W - 8 * stripeW) / 10;           // edge, seven gaps between bars (doubled at the centerline), edge
      for (let i = 0; i < 8; i++) {
        const x = gap + i * (stripeW + gap) + (i >= 4 ? gap : 0);
        g.fillRect(x, Y(margin, stripeL), stripeW, stripeL);
      }
      // Runway number, 60 ft tall, 20 ft after the bars.
      const numTop = margin + stripeL + 20 * ft * pxL;
      const numH = 60 * ft * pxL;
      g.save();
      g.translate(W / 2, bottom ? H - numTop - numH / 2 : numTop + numH / 2);
      if (!bottom) g.rotate(Math.PI);
      g.scale(1, numH / 120);
      g.font = 'bold 150px Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label, 0, 6);
      g.restore();
      // Aiming point: two broad bars starting 1,020 ft from the threshold.
      const apL = 150 * ft * pxL, apW = 20 * ft * pxW;
      g.fillRect(W / 2 - 36 * ft * pxW - apW, Y(1020 * ft * pxL, apL), apW, apL);
      g.fillRect(W / 2 + 36 * ft * pxW, Y(1020 * ft * pxL, apL), apW, apL);
    };
    drawEnd(true, ends[0].replace(/^0/, ''));
    drawEnd(false, ends[1].replace(/^0/, ''));
    // Centerline: 120 ft stripes, 80 ft gaps, between the numbers.
    const clW = Math.max(2, 3 * ft * pxW);
    const startD = margin + 150 * ft * pxL + 100 * ft * pxL;
    for (let y = startD; y < H - startD - 120 * ft * pxL; y += 200 * ft * pxL) {
      g.fillRect(W / 2 - clW / 2, y, clW, 120 * ft * pxL);
    }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 16;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [lengthM, widthM, ends]);

  // Plane +Y is the runway's low-end → high-end direction after rotation.
  const rotY = -heading * D2R;
  const [ce, cn] = center;
  const twy = 120;
  return (
    <group position={[ce, 0, -cn]} rotation={[0, rotY, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, 0]} renderOrder={1}>
        <planeGeometry args={[150, lengthM + 300, 2, 80]} />
        <meshStandardMaterial color="#86a35e" roughness={1} {...overlay(1)} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, SURFACE_Y, 0]} renderOrder={3}>
        <planeGeometry args={[widthM, lengthM, 2, 80]} />
        <meshStandardMaterial map={tex} roughness={0.95} {...overlay(3)} />
      </mesh>
      {/* Parallel taxiway and connectors */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-twy, 0.2, 0]} renderOrder={2}>
        <planeGeometry args={[11, lengthM, 1, 80]} />
        <meshStandardMaterial color="#8f8d88" roughness={1} {...overlay(2)} />
      </mesh>
      {[-0.5, -0.17, 0.17, 0.5].map((k) => (
        <mesh key={k} rotation={[-Math.PI / 2, 0, 0]} position={[-twy / 2, 0.2, -k * lengthM]} renderOrder={2}>
          <planeGeometry args={[twy, 11]} />
          <meshStandardMaterial color="#8f8d88" roughness={1} {...overlay(2)} />
        </mesh>
      ))}
      {/* Apron and a few hangars beside the taxiway's midpoint */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-twy - 90, 0.2, 60]} renderOrder={2}>
        <planeGeometry args={[150, 220]} />
        <meshStandardMaterial color="#9a9893" roughness={1} {...overlay(2)} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-twy - 150, 5, -20 + i * 55]}>
          <boxGeometry args={[30, 10, 40]} />
          <meshStandardMaterial color={i === 1 ? '#c9ccd0' : '#a9b0b8'} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/** Ground features a maneuver refers to: a silo for turns around a point, a field for the rectangular course or a forced landing. */
function Marker({ east, north, kind, width = 100, length = 400, heading = 0 }: SceneMarker) {
  if (kind === 'silo') {
    return (
      <group position={[east, 0, -north]}>
        {/* Ground ring, wide enough to find from the top-down camera on a phone. */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.4, 0]} renderOrder={2}>
          <ringGeometry args={[38, 56, 48]} />
          <meshBasicMaterial color="#ffb020" {...overlay(2)} />
        </mesh>
        <mesh position={[0, 11, 0]}><cylinderGeometry args={[3.2, 3.2, 22, 20]} /><meshStandardMaterial color="#c9c3b8" roughness={0.8} /></mesh>
        <mesh position={[0, 22, 0]}><sphereGeometry args={[3.2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#8e9aa5" roughness={0.5} metalness={0.3} /></mesh>
        <mesh position={[9, 4, 3]}><boxGeometry args={[10, 8, 14]} /><meshStandardMaterial color="#a33a2c" roughness={0.9} /></mesh>
        <mesh position={[9, 9.5, 3]} rotation={[0, 0, Math.PI / 4]}><boxGeometry args={[7.2, 7.2, 14.2]} /><meshStandardMaterial color="#4a4f55" roughness={0.9} /></mesh>
      </group>
    );
  }
  if (kind === 'windsock') {
    // `heading` is the direction the wind blows toward; the sock droops a little at 10 kt.
    return (
      <group position={[east, 0, -north]} rotation={[0, -heading * D2R, 0]}>
        <mesh position={[0, 4, 0]}><cylinderGeometry args={[0.12, 0.16, 8, 10]} /><meshStandardMaterial color="#e8e8e8" /></mesh>
        <group position={[0, 7.8, 0]} rotation={[-Math.PI / 2 - 0.35, 0, 0]}>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[0, 0.6 + i * 1.1, 0]}>
              <cylinderGeometry args={[0.75 - (i + 1) * 0.09, 0.75 - i * 0.09, 1.1, 16, 1, true]} />
              <meshStandardMaterial color={i % 2 ? '#ffffff' : '#ff6a13'} side={THREE.DoubleSide} roughness={0.9} />
            </mesh>
          ))}
        </group>
      </group>
    );
  }
  return (
    <group position={[east, 0, -north]} rotation={[0, -heading * D2R, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.12, 0]} renderOrder={1}>
        <planeGeometry args={[width, length, 2, 20]} />
        <meshStandardMaterial color="#a7b46f" roughness={1} {...overlay(1)} />
      </mesh>
    </group>
  );
}
