import * as THREE from 'three';

/*
 * Paint schemes for the school's airplanes, drawn in code from photos and projected
 * onto the models from the side. Drawings are in model metres: z runs nose (−) to
 * tail (+), y up. Left and right sides are drawn separately so lettering reads correctly.
 * Maker and school logos are left off on purpose.
 */

type Pt = [z: number, y: number];
interface Pen {
  /** Closed smooth shape through an upper and a lower edge, both nose → tail. */
  band(upper: Pt[], lower: Pt[], fill: string | [at: number, color: string][]): void;
  poly(pts: Pt[], fill: string): void;
  /** Lettering centred at (z, y), `height` metres tall. */
  text(s: string, z: number, y: number, height: number, fill: string, o?: { slant?: number; shadow?: string; squeeze?: number }): void;
}
export interface Livery {
  /** Side-view window covered by the drawing. */
  z: [number, number]; y: [number, number];
  /** Half-width of the fuselage and fin; parts further out are not painted by `side`. */
  halfWidth: number;
  /** Repaint the model's own markings plain white inside halfWidth. */
  cover?: boolean;
  side(p: Pen): void;
  /** Engine nacelles, for parts between these distances from the centreline. */
  nacelle?: { x: [number, number]; draw(p: Pen): void };
}

const PX_Z = 2048, PX_Y = 1024;

function draw(l: Livery, right: boolean, paint: (p: Pen) => void) {
  const c = document.createElement('canvas');
  c.width = PX_Z; c.height = PX_Y;
  const g = c.getContext('2d')!;
  const X = (z: number) => { const u = (z - l.z[0]) / (l.z[1] - l.z[0]); return (right ? 1 - u : u) * PX_Z; };
  const Y = (y: number) => (1 - (y - l.y[0]) / (l.y[1] - l.y[0])) * PX_Y;
  const smooth = (pts: Pt[], move: boolean) => {
    // Catmull-Rom through the points.
    const q = pts.map(([z, y]) => [X(z), Y(y)]);
    if (move) g.moveTo(q[0][0], q[0][1]); else g.lineTo(q[0][0], q[0][1]);
    for (let i = 0; i < q.length - 1; i++) {
      const a = q[Math.max(0, i - 1)], b = q[i], d = q[i + 1], e = q[Math.min(q.length - 1, i + 2)];
      g.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
    }
  };
  paint({
    band(upper, lower, fill) {
      if (typeof fill === 'string') g.fillStyle = fill;
      else {
        const gr = g.createLinearGradient(X(upper[0][0]), 0, X(upper[upper.length - 1][0]), 0);
        fill.forEach(([at, col]) => gr.addColorStop(at, col));
        g.fillStyle = gr;
      }
      g.beginPath(); smooth(upper, true); smooth([...lower].reverse(), false); g.closePath(); g.fill();
    },
    poly(pts, fill) { g.fillStyle = fill; g.beginPath(); pts.forEach(([z, y], i) => (i ? g.lineTo(X(z), Y(y)) : g.moveTo(X(z), Y(y)))); g.closePath(); g.fill(); },
    text(s, z, y, height, fill, o = {}) {
      const pz = PX_Z / (l.z[1] - l.z[0]), py = PX_Y / (l.y[1] - l.y[0]);
      g.save();
      g.translate(X(z), Y(y));
      // 0.72: cap height of a bold sans at 1 em.
      g.transform(pz * (o.squeeze ?? 1) / 100, 0, -(o.slant ?? 0) * pz / 100, py / 100, 0, 0);
      g.font = `800 ${(height / 0.72) * 100}px 'Arial Narrow', Arial, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (o.shadow) { g.fillStyle = o.shadow; g.fillText(s, height * 7, height * 6); }
      g.fillStyle = fill; g.fillText(s, 0, 0);
      g.restore();
    },
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// A little lighter than the real paint: the scene's film-style tone curve deepens them.
const BLUE = '#3f62d6', INK = '#39404c', GOLD = '#c9a75a';

export const LIVERIES: Record<string, Livery> = {
  // White with a navy-to-sky swoosh falling from the cowling to the tailcone.
  c172s: {
    z: [-2.5, 6], y: [-1, 1.7], halfWidth: 0.62,
    side(p) {
      const cols: [number, string][] = [[0, '#443c9e'], [0.2, '#4149ae'], [0.38, '#3d74cc'], [0.6, '#46a4de'], [0.85, '#62c4e6'], [1, '#4c9ed8']];
      p.band([[-2.0, 0.34], [-1.3, 0.3], [-0.4, 0.17], [0.8, -0.02], [2.2, -0.17], [3.6, -0.2], [5.0, -0.13]],
        [[-2.0, 0.08], [-1.3, 0.08], [-0.4, -0.01], [0.8, -0.18], [2.2, -0.31], [3.6, -0.3], [5.0, -0.17]], cols);
      p.band([[-1.95, -0.02], [-1.3, 0.0], [-0.4, -0.09], [0.8, -0.25], [2.4, -0.36]],
        [[-1.95, -0.14], [-1.3, -0.11], [-0.4, -0.17], [0.8, -0.3], [2.4, -0.365]], cols);
      p.text('N407MD', 3.25, 0.06, 0.25, '#4a86dc', { slant: 0.1, squeeze: 0.8 });
      p.band([[4.55, 0.35], [5.0, 0.62], [5.5, 1.08], [5.75, 1.45]], [[4.75, 0.3], [5.25, 0.55], [5.7, 0.95], [5.95, 1.35]], [[0, '#62c4e6'], [1, '#4149ae']]);
    },
  },
  // White with gold and black arrowheads trailing swept lines back to the tail number.
  'p-mentor': {
    z: [-2.4, 4.7], y: [-0.8, 1.5], halfWidth: 0.62,
    side(p) {
      p.band([[-1.3, -0.07], [-0.75, 0.0], [0.1, 0.045], [1.0, 0.1], [2.0, 0.19]], [[-1.3, -0.075], [-0.75, -0.035], [0.1, 0.025], [1.0, 0.085], [2.0, 0.165]], GOLD);
      p.poly([[-1.3, -0.072], [-0.98, -0.085], [-0.72, -0.2], [-0.98, -0.12]], GOLD);
      p.band([[-0.98, -0.075], [-0.45, -0.02], [0.3, 0.02], [1.1, 0.055], [2.0, 0.13]], [[-0.98, -0.08], [-0.45, -0.055], [0.3, -0.005], [1.1, 0.04], [2.0, 0.115]], INK);
      p.poly([[-0.98, -0.077], [-0.84, -0.085], [-0.7, -0.18], [-0.85, -0.115]], INK);
      p.band([[-0.6, -0.17], [0.1, -0.075], [0.9, -0.005], [2.0, 0.085]], [[-0.6, -0.175], [0.1, -0.095], [0.9, -0.045], [2.0, 0.035]], GOLD);
      p.band([[-0.35, -0.165], [0.4, -0.085], [1.1, -0.05], [2.0, 0.01]], [[-0.35, -0.17], [0.4, -0.105], [1.1, -0.085], [2.0, -0.04]], INK);
      p.text('N92CF', 2.38, 0.08, 0.27, '#4a4a4c', { slant: 0.13, squeeze: 0.66 });
      for (const [y, c] of [[0.19, INK], [0.145, GOLD], [0.095, INK]] as const) p.band([[2.76, y], [3.1, y + 0.012], [3.5, y + 0.05]], [[2.76, y - 0.018], [3.1, y], [3.5, y + 0.045]], c);
      p.band([[3.62, 0.42], [3.85, 0.56], [4.05, 0.82], [4.4, 1.0]], [[3.62, 0.415], [3.88, 0.53], [4.08, 0.78], [4.4, 0.99]], GOLD);
      p.band([[3.75, 0.5], [3.95, 0.72], [4.15, 0.9]], [[3.75, 0.495], [3.97, 0.69], [4.15, 0.89]], INK);
    },
  },
  // White with a blue spear along the nose and blue and black flashes on the tail.
  da42: {
    z: [-3, 5.8], y: [-0.7, 1.4], halfWidth: 0.72, cover: true,
    side(p) {
      p.band([[-2.3, 0.02], [-1.4, 0.07], [-0.4, 0.13], [0.8, 0.1], [1.6, 0.02]], [[-2.3, 0.015], [-1.4, -0.03], [-0.4, -0.07], [0.8, -0.04], [1.6, 0.01]], BLUE);
      p.band([[1.0, 0.16], [1.6, 0.27], [2.1, 0.42]], [[1.0, 0.15], [1.7, 0.2], [2.1, 0.41]], BLUE);
      p.band([[1.35, 0.13], [1.85, 0.21], [2.3, 0.36]], [[1.35, 0.125], [1.95, 0.16], [2.3, 0.355]], INK);
      p.text('N327TS', 3.1, -0.01, 0.2, '#3a58c8', { squeeze: 0.85 });
      p.band([[4.0, -0.02], [4.6, 0.12], [5.05, 0.42], [5.3, 0.78]], [[4.0, -0.03], [4.75, 0.02], [5.2, 0.3], [5.32, 0.76]], '#4f78dc');
      p.band([[4.5, -0.02], [4.95, 0.1], [5.25, 0.35], [5.42, 0.66]], [[4.5, -0.03], [5.05, 0.02], [5.36, 0.28], [5.44, 0.64]], INK);
      p.band([[4.1, -0.09], [4.8, -0.06], [5.5, -0.07]], [[4.1, -0.1], [4.8, -0.11], [5.5, -0.09]], '#4f78dc');
    },
    nacelle: {
      x: [0.95, 2.25],
      draw(p) { p.band([[-0.55, 0.1], [0.1, 0.1], [0.8, 0.03], [1.45, -0.06]], [[-0.55, 0.09], [0.1, 0.03], [0.8, -0.03], [1.45, -0.07]], BLUE); },
    },
  },
};

/** Paint every mesh under `root` that `isSkin` accepts. Call while all parts are at rest. */
export function applyLivery(root: THREE.Object3D, l: Livery, isSkin: (m: THREE.Mesh, mat: THREE.Material) => boolean) {
  const blank = () => {};
  const tex = {
    uL: { value: draw(l, false, l.side.bind(l)) }, uR: { value: draw(l, true, l.side.bind(l)) },
    uNL: { value: draw(l, false, l.nacelle?.draw ?? blank) }, uNR: { value: draw(l, true, l.nacelle?.draw ?? blank) },
  };
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || !isSkin(mesh, mesh.material)) return;
    const mat = mesh.material.clone() as THREE.MeshStandardMaterial;
    const rest = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, tex, {
        uRest: { value: rest }, uBox: { value: new THREE.Vector4(l.z[0], l.z[1], l.y[0], l.y[1]) },
        uHalf: { value: l.halfWidth }, uCover: { value: l.cover ? 1 : 0 }, uNac: { value: new THREE.Vector2(...(l.nacelle?.x ?? [99, 100])) },
      });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uRest;\nvarying vec3 vLivP;\nvarying vec3 vLivN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLivP = (uRest * vec4(position, 1.0)).xyz;\nvLivN = mat3(uRest) * normal;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uL; uniform sampler2D uR; uniform sampler2D uNL; uniform sampler2D uNR;
          uniform vec4 uBox; uniform float uHalf; uniform float uCover; uniform vec2 uNac;
          varying vec3 vLivP; varying vec3 vLivN;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            vec3 ln = normalize(vLivN);
            float ax = abs(vLivP.x);
            vec2 q = vec2((vLivP.z - uBox.x) / (uBox.y - uBox.x), (vLivP.y - uBox.z) / (uBox.w - uBox.z));
            // Parts in the middle (fin, tail) are too thin to tell sides by position, so go by the surface normal.
            bool right = ax > 0.12 && ax < uHalf ? vLivP.x > 0.0 : ln.x > 0.0;
            vec2 uv2 = right ? vec2(1.0 - q.x, q.y) : q;
            vec4 body = right ? texture2D(uR, uv2) : texture2D(uL, uv2);
            vec4 nac = right ? texture2D(uNR, uv2) : texture2D(uNL, uv2);
            float facing = smoothstep(0.12, 0.3, abs(ln.x));
            float onBody = facing * (1.0 - step(uHalf, ax));
            float onNac = facing * step(uNac.x, ax) * step(ax, uNac.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.91, 0.91), uCover * (1.0 - step(uHalf, ax)));
            diffuseColor.rgb = mix(diffuseColor.rgb, body.rgb, body.a * onBody);
            diffuseColor.rgb = mix(diffuseColor.rgb, nac.rgb, nac.a * onNac);
          }`);
    };
    mat.customProgramCacheKey = () => 'livery';
    mesh.material = mat;
  });
}
