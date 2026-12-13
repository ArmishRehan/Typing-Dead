import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Quality } from '../../game/store';
import { box, Instances, Patch, Props, signTexture, treeGeometry, useSurface, worldUv, type Spot } from '../kit';
import { MORNING } from '../daylight';
import { seeded, SETTINGS, stage } from '../shared';
import { StillShade } from '../Shade';
import { carShape } from './car';
import { Mist, type Puff } from './mist';
import { Relay } from './Relay';

/*
 * Level 9: the river bridge, the morning after Camp Ardent. The only place seen by day (render3d/daylight.ts).
 * Rook holds the near end of the deck and looks across: a four-lane suspension bridge, its cars left where they stopped,
 * doors open, mist off the river lying over the far half. Halvorsen's tower stands on the far bank, a little to the
 * left, as it did from Camp Ardent. Kai's relay station (Relay.tsx) is behind Rook on the left, before the first span.
 * Built from boxes merged by material; everything repeated is instanced.
 */

const HALF = 11.4;                  // half the deck's width, to the railings
const NEAR = 3;                     // where the land ends and the deck begins
const FAR = -90;                    // and where it reaches the far bank
const LAND = NEAR + 1;               // where the main cables come down to the land
const WATER = -8;
const TOWERS = [-29, -69] as const; // the two towers that carry the cables
const TOP = 23;
/** Halvorsen's tower. */
const MAST = { x: -25, z: -103, high: 58 };

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = v3(0, 1, 0), SIDE = v3(1, 0, 0);

/** A square beam from one point to another, coloured like `box`. */
function beam(out: THREE.BufferGeometry[], color: string, thick: number, a: THREE.Vector3, b: THREE.Vector3) {
  const len = a.distanceTo(b), steep = Math.abs(b.y - a.y) / len > 0.95;
  const at = new THREE.Matrix4().lookAt(a, b, steep ? SIDE : UP).setPosition(a.clone().add(b).multiplyScalar(0.5));
  box(out, at, color, thick, thick, len, 0, 0, 0);
}

/** How high the main cable hangs at z: down from each tower to the ends, sagging between them. */
function cable(z: number): number {
  const [a, b] = TOWERS, mid = (a + b) / 2, half = (a - b) / 2, low = 2.6;
  if (z <= a && z >= b) return low + (TOP - low) * ((z - mid) / half) ** 2;
  const [from, end] = z > a ? [a, LAND] : [b, FAR - 9], k = (z - from) / (end - from);
  return TOP + (0.8 - TOP) * k - Math.sin(Math.PI * k) * 1.1;
}

/* ----- the bridge ----- */

type Part = 'steel' | 'concrete' | 'paint' | 'cables';

// What people dropped when they left their cars: cases and bags, along the sides. [x, z, width, height, depth, colour]
const LEFT: [number, number, number, number, number, string][] = [
  [9.3, -3.4, 0.5, 0.65, 0.24, '#7a3b34'], [-9.2, -6.4, 0.45, 0.35, 0.3, '#41506a'], [9.2, -10.6, 0.4, 0.3, 0.55, '#5b5348'],
  [-9.5, -13, 0.6, 0.45, 0.2, '#6a5a3c'], [6.2, 5.4, 0.5, 0.7, 0.24, '#39524a'], [-7.4, 4.6, 0.4, 0.3, 0.5, '#7c6a52'],
  [4.1, -19, 0.5, 0.65, 0.24, '#46415a'], [-5.6, -21.6, 0.5, 0.35, 0.35, '#7a3b34'],
];

function useBridge() {
  return useMemo(() => {
    const p: Record<Part, THREE.BufferGeometry[]> = { steel: [], concrete: [], paint: [], cables: [] };
    const at = new THREE.Matrix4(), long = NEAR - FAR, mid = (NEAR + FAR) / 2;
    const green = '#5d6f6b', dark = '#4b5a57', rust = '#6e5a4a';

    // The deck: the slab, a deep girder down each side with its bracing, seen from the bank and from below.
    box(p.concrete, at, '#7d7b75', HALF * 2 + 1, 0.5, long, 0, -0.27, mid);
    for (const s of [-1, 1]) {
      const edge = s * (HALF + 0.55);
      box(p.steel, at, green, 0.35, 0.3, long, edge, -0.1, mid);
      box(p.steel, at, dark, 0.35, 0.3, long, edge, -2.3, mid);
      for (let z = NEAR; z > FAR; z -= 6) {
        box(p.steel, at, dark, 0.22, 2.2, 0.22, edge, -1.2, z);
        beam(p.steel, dark, 0.16, v3(edge, -0.2, z), v3(edge, -2.2, z - 6));
      }
      // The kerb, and the railing: posts, a top rail and two thinner ones.
      box(p.concrete, at, '#8d8a83', 0.5, 0.16, long, s * (HALF - 0.1), 0.08, mid);
      box(p.steel, at, green, 0.12, 0.1, long, s * HALF, 1.12, mid);
      for (const y of [0.45, 0.78]) box(p.steel, at, green, 0.05, 0.05, long, s * HALF, y, mid);
      for (let z = NEAR; z > FAR; z -= 2) box(p.steel, at, green, 0.09, 1.1, 0.09, s * HALF, 0.55, z);
      // A guard rail where the deck meets the land.
      for (let z = NEAR; z < NEAR + 15; z += 3) box(p.steel, at, '#8b9092', 0.08, 0.7, 0.12, s * HALF, 0.35, z + 1.5);
      box(p.steel, at, '#9a9fa1', 0.06, 0.3, 15, s * HALF, 0.62, NEAR + 7.5);
    }
    for (let z = NEAR - 3; z > FAR; z -= 6) box(p.steel, at, dark, HALF * 2 + 1, 0.4, 0.25, 0, -2.2, z);

    // The towers: a pier in the water, two legs, cross-braced above the road.
    for (const z of TOWERS) {
      box(p.concrete, at, '#7c7a73', 28, 3.2, 5, 0, WATER + 1, z);
      for (const s of [-1, 1]) {
        box(p.steel, at, green, 1.3, TOP - WATER, 1.7, s * (HALF + 1.5), (TOP + WATER) / 2, z);
        box(p.steel, at, rust, 1.5, 0.35, 1.9, s * (HALF + 1.5), 0.6, z);
        box(p.steel, at, dark, 1.7, 0.5, 2.2, s * (HALF + 1.5), TOP + 0.2, z);
        beam(p.steel, dark, 0.45, v3(-s * (HALF + 1), 9.3, z), v3(s * (HALF + 1), TOP - 1.6, z));
      }
      for (const [y, h] of [[-2.6, 1], [8.6, 1.1], [TOP - 1, 1.3]] as const) box(p.steel, at, green, HALF * 2 + 3, h, 1.1, 0, y, z);
    }
    // The main cables and their hangers.
    for (const s of [-1, 1]) {
      const x = s * (HALF + 1.1);
      for (let z = LAND; z > FAR - 9; z -= 3) beam(p.cables, '#6f7b7d', 0.3, v3(x, cable(z), z), v3(x, cable(z - 3), z - 3));
      for (let z = NEAR; z >= FAR; z -= 3) if (cable(z) > 1.6) box(p.cables, at, '#7d898b', 0.07, cable(z), 0.07, x, cable(z) / 2, z);
      box(p.concrete, at, '#807d76', 3, 1.8, 4, x, 0.4, LAND);   // what holds the cable to the land
    }
    // Where the deck rests on the near bank.
    box(p.concrete, at, '#77746c', HALF * 2 + 4, 9, 2.4, 0, -4.8, NEAR + 1);

    // Lane lines, worn: dashes between lanes, a double line down the middle, the edges.
    const r = seeded(31);
    for (let z = NEAR + 34; z > FAR; z -= 5) for (const x of [-5.6, 5.6]) if (r() > 0.08) box(p.paint, at, '#a7a79e', 0.13, 0.012, 2.4, x, 0.022, z);
    for (const x of [-0.16, 0.16]) box(p.paint, at, '#a08a4c', 0.11, 0.012, long + 34, x, 0.022, mid + 17);
    for (const s of [-1, 1]) box(p.paint, at, '#9d9d95', 0.13, 0.012, long + 34, s * 10.3, 0.022, mid + 17);
    for (const [x, z, w, h, d, c] of LEFT) box(p.paint, new THREE.Matrix4().makeRotationY(x * 3 + z).setPosition(x, 0, z), c, w, h, d, 0, h / 2 + 0.01, 0);

    const out = {} as Record<Part, THREE.BufferGeometry>;
    for (const k of Object.keys(p) as Part[]) { out[k] = worldUv(mergeGeometries(p[k])!); for (const g of p[k]) g.dispose(); }
    return out;
  }, []);
}

/* ----- the cars ----- */

// [x, z, turn]: all leaving the county, so nose to the far bank. Those beside the field stand against the railings; the
// rest are past it, and behind Rook on the way on to the bridge.
const COLORS = ['#8f2f27', '#b9bcb8', '#33475f', '#c9c3b0', '#55605a', '#24282c', '#7d8a94', '#a2834b'];
const OPEN: Spot[] = [
  [10.1, -6.6, 0.05], [-10.15, -10.4, -0.04], [8.2, -19.5, 0.12], [-3, -20.5, -0.1], [2.9, -27, 0.05], [-8.3, -31, 0], [3.1, -41, -0.08],
  [-3, 12.5, 0.06], [8.2, 9.5, -0.05], [2.8, 20, 0.04],
];
const SHUT: Spot[] = [
  [10.15, -13.6, 0.02], [-10.1, -4.6, 0.03], [-8.4, -24.5, 0.05], [8, -25.2, 0], [2.7, -34, -0.35], [-2.9, -28, 0.08], [8.1, -33, 0.1], [-3, -39, 0], [8.3, -46, 0],
  [-8.2, -48, 0.06], [2.8, -53, 0], [-2.8, -60, 0.1], [8, -62, 0], [-8, 18.6, 0], [7.9, 15.8, 0.1], [8, 22.4, 0], [-2.9, 27, 0.04], [-8, 25, -0.05], [2.9, 27.5, 0], [8.1, 29, 0],
];

const CARS = [...OPEN, ...SHUT], CAR_SIZE = [2.3, 5] as const;

function Cars() {
  const shapes = useMemo(() => [carShape(true), carShape(false)], []);
  const placed = useMemo(() => [OPEN, SHUT].map(list => list.map(([x, z, turn]) => new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z))), []);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  useLayoutEffect(() => {
    const c = new THREE.Color();
    placed.forEach((list, k) => {
      const m = refs.current[k]!;
      list.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, c.set(COLORS[(i * 3 + k * 2) % COLORS.length]!)); });
      m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true;
      m.computeBoundingSphere();
    });
  }, [placed]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25 }), []);
  return <>{shapes.map((g, k) => <instancedMesh key={k} ref={m => { refs.current[k] = m; }} args={[g, material, placed[k]!.length]} castShadow receiveShadow />)}</>;
}

/* ----- the river ----- */

/** The water: the morning sky in slow ripples, the sun broken up on it, and haze with distance. One draw. */
const water = new THREE.ShaderMaterial({
  fog: false,
  uniforms: {
    time: { value: 0 }, haze: { value: new THREE.Color(MORNING.haze) }, density: { value: MORNING.density },
    sun: { value: new THREE.Vector3(...MORNING.sun).normalize() },
  },
  vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
  fragmentShader: `
    varying vec3 w; uniform float time, density; uniform vec3 haze, sun;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float wave(vec2 p){ return n(p * vec2(.35, .9) + vec2(time * .25, 0.)) * .6 + n(p * vec2(1.1, 2.3) - vec2(time * .4, time * .1)) * .3 + n(p * 3.7 + time * .5) * .1; }
    void main(){
      vec3 to = w - cameraPosition; float dist = length(to); to /= dist;
      float e = .12, a = wave(w.xz), soft = exp(-dist * .014);
      vec3 nor = normalize(vec3((a - wave(w.xz + vec2(e, 0.))) * 1.6 * soft, 1., (a - wave(w.xz + vec2(0., e))) * 1.6 * soft));
      vec3 r = reflect(to, nor); r.y = abs(r.y);
      // Low down it mirrors the dark far bank, then the haze, then the blue overhead.
      vec3 sky = mix(vec3(.10, .14, .16), haze * .7, smoothstep(.03, .4, r.y));
      sky = mix(sky, vec3(.30, .44, .60), smoothstep(.3, .7, r.y));
      float f = pow(1. - max(dot(-to, nor), 0.), 4.);
      vec3 col = mix(vec3(.03, .06, .07), sky, .16 + .74 * f);
      float s = max(dot(r, sun), 0.);
      col += vec3(1., .72, .42) * (pow(s, 24.) * .22 + pow(s, 420.) * 5.);
      col = mix(haze, col, exp(-density * density * dist * dist));
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/* ----- mist ----- */

/** Off the water, up and down the river and round the bridge's feet. */
const ON_RIVER: Puff[] = (() => {
  const r = seeded(77), out: Puff[] = [];
  for (let i = 0; i < 34; i++) out.push([(r() - 0.5) * 190, WATER + 0.8 + r() * 1.6, -16 - r() * 70, 30 + r() * 26, 2.4 + r() * 2.2, 0.16 + r() * 0.2]);
  return out;
})();
/**
 * Over the deck past the field, where the infected come on: thick enough that each comes out of it, instead of
 * appearing out of nothing in clear daylight.
 */
const ON_DECK: Puff[] = (() => {
  const r = seeded(42), out: Puff[] = [];
  for (let row = 0; row < 5; row++) for (let k = 0; k < 9; k++) {
    out.push([-9.9 + (k + r()) * 2.2, 0.75 + r() * 0.35, -13.4 - row * 0.75 - r() * 0.4, 6 + r() * 2, 2.9 + r() * 0.8, 0.24 + row * 0.07]);
  }
  for (let i = 0; i < 16; i++) out.push([(r() - 0.5) * 14, 0.6 + r() * 0.7, -21 - r() * 60, 9 + r() * 5, 2.4 + r() * 1.5, 0.3]);
  return out;
})();

/* ----- the banks, the woods, the far side ----- */

/** Frosty ground on the near side, flat by the road and the station, rolling up to the woods, dropping to the river. */
function Banks() {
  const maps = useSurface('brown_mud_leaves_01', 1, 1);
  const geometry = useMemo(() => {
    const near = new THREE.PlaneGeometry(240, 90, 60, 45).rotateX(-Math.PI / 2).translate(0, 0, NEAR + 45);
    const p = near.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), side = Math.abs(x);
      const out = Math.min(1, Math.max(0, (side - 24) / 16)) * Math.min(1, (z - NEAR) / 8);
      p.setY(i, -0.02 + out * (1.2 + Math.sin(x * 0.21 + z * 0.1) + Math.sin(z * 0.17) * 0.8 + Math.max(0, z - 34) * 0.12));
    }
    // Down to the water on this side, and the land on the far one.
    const slope = new THREE.PlaneGeometry(240, 12, 30, 2).rotateX(-Math.PI / 2 - 0.85).translate(0, (WATER - 1) / 2, NEAR - 3.7);
    const far = new THREE.PlaneGeometry(260, 40).rotateX(-Math.PI / 2).translate(-10, -0.02, FAR - 20);
    const rise = new THREE.PlaneGeometry(260, 12).rotateX(-Math.PI / 2 + 0.85).translate(-10, (WATER - 1) / 2, FAR + 3.7);
    const g = mergeGeometries([near, slope, far, rise].map(x => x.toNonIndexed()))!;
    g.computeVertexNormals();
    const q = g.attributes.position!, uv = g.attributes.uv!;
    for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i) * 0.25, q.getZ(i) * 0.25);
    return g;
  }, []);
  return <mesh geometry={geometry} receiveShadow><meshStandardMaterial {...maps} color="#cdd3d2" roughness={1} envMapIntensity={0.4} /></mesh>;
}

/**
 * A pine: a trunk and nine skirts of drooping branches, each a little smaller than the one below. Dark near the trunk,
 * lighter at the tips, and lit as one round tree instead of as flat faces.
 */
function pineShape(): THREE.BufferGeometry {
  const r = seeded(13), at: number[] = [], normal: number[] = [], color: number[] = [];
  const dark = new THREE.Color('#1c2a22'), tip = new THREE.Color('#4d6350'), bark = new THREE.Color('#4a3b2e');
  const put = (x: number, y: number, z: number, c: THREE.Color, up: number) => {
    at.push(x, y, z); color.push(c.r, c.g, c.b);
    const d = Math.hypot(x, z) || 1, n = Math.hypot(1, up);
    normal.push(x / d / n, up / n, z / d / n);
  };
  for (let k = 0; k < 9; k++) {
    const wide = 1.9 * (1 - k / 9.6), y = 1 + k * 0.78, teeth = 13 - Math.floor(k / 2), turn = r() * 6;
    const spot = (i: number) => {
      const a = turn + (i / (teeth * 2)) * Math.PI * 2, out = i % 2 ? 0.55 : 0.86 + ((i * 5 + k * 3) % 7) * 0.04;
      return [Math.cos(a) * wide * out, y - (i % 2 ? -0.16 : 0.12 + ((i + k) % 3) * 0.07), Math.sin(a) * wide * out] as const;
    };
    for (let i = 0; i < teeth * 2; i++) {
      const p = spot(i), q = spot((i + 1) % (teeth * 2));
      put(Math.cos(turn) * 0.02, y + 1.5, Math.sin(turn) * 0.02, dark, 1.4);
      put(...q, i % 2 ? tip : dark, 0.5);
      put(...p, i % 2 ? dark : tip, 0.5);
    }
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, b = ((i + 1) / 5) * Math.PI * 2;
    for (const [c, y, w] of [[a, -0.4, 0.2], [a, 1.8, 0.12], [b, 1.8, 0.12], [a, -0.4, 0.2], [b, 1.8, 0.12], [b, -0.4, 0.2]] as const) put(Math.cos(c) * w, y, Math.sin(c) * w, bark, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

/** The woods: bare trees and pines behind Rook, a dark line of pines along the far bank. */
function Woods({ count }: { count: number }) {
  const bark = useSurface('pine_bark', 1, 1);
  const pine = useMemo(pineShape, []), bare = useMemo(() => [11, 58].map(treeGeometry), []);
  // One material for both banks' pines. Lit the same from either side, as needles are.
  const needles = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.3, side: THREE.DoubleSide }), []);
  const { near, far, trees } = useMemo(() => {
    const r = seeded(29), near: THREE.Matrix4[] = [], far: THREE.Matrix4[] = [], trees: THREE.Matrix4[][] = [[], []], o = new THREE.Object3D();
    const add = (list: THREE.Matrix4[], x: number, y: number, z: number, size: number) => {
      o.position.set(x, y, z); o.rotation.set(0, r() * 6.28, 0); o.scale.set(size, size * (0.9 + r() * 0.4), size); o.updateMatrix();
      list.push(o.matrix.clone());
    };
    // Behind Rook, on both sides of the road: clear of the station, its view of the river, and the sun's way to the field.
    for (let i = 0, n = 0; n < count && i < count * 14; i++) {
      const x = (r() - 0.5) * 120, z = NEAR + 4 + r() * 56;
      if (Math.abs(x) < 15 || (x < 0 && x > -31 && z < 17) || (x > 0 && x < 46 && z < 24)) continue;
      add(n % 5 < 2 ? trees[n % 2]! : near, x, -0.1, z, n % 5 < 2 ? 1 + r() * 0.8 : 0.95 + r() * 0.8);
      n++;
    }
    for (let i = 0; i < count * 2; i++) {
      const x = -95 + r() * 190, z = FAR + 4 - r() * 24;
      if (Math.abs(x) < 15 || Math.hypot(x - MAST.x, z - MAST.z) < 7) continue;
      add(far, x, z > FAR ? (FAR - z) * 1.1 - 0.4 : -0.4, z, 0.7 + r() * 0.9);
    }
    return { near, far, trees };
  }, [count]);
  return (
    <>
      <Instances geometry={pine} matrices={near} shadow material={needles} />
      <Instances geometry={pine} matrices={far} material={needles} />
      {bare.map((g, i) => <Instances key={i} geometry={g} matrices={trees[i]!} shadow><meshStandardMaterial {...bark} color="#a39a90" roughness={1} /></Instances>)}
    </>
  );
}

/** Halvorsen's tower: three legs leaning in, braced all the way up, the transmitter house near the top, in red and white bands. */
function Halvorsen() {
  const geometry = useMemo(() => {
    const out: THREE.BufferGeometry[] = [], { x, z, high } = MAST, steps = 12;
    const leg = (k: number, y: number) => {
      const a = (k / 3) * Math.PI * 2 + 0.4, wide = 4.6 + (0.55 - 4.6) * (y / high);
      return v3(x + Math.cos(a) * wide, y, z + Math.sin(a) * wide);
    };
    for (let i = 0; i < steps; i++) {
      const y0 = (i / steps) * high, y1 = ((i + 1) / steps) * high, color = i % 2 ? '#a8aaa6' : '#7c2f28';
      for (let k = 0; k < 3; k++) {
        beam(out, color, 0.5, leg(k, y0), leg(k, y1));
        beam(out, color, 0.22, leg(k, y0), leg((k + 1) % 3, y1));
        beam(out, color, 0.22, leg(k, y1), leg((k + 1) % 3, y1));
      }
    }
    const at = new THREE.Matrix4();
    box(out, at, '#4b5356', 3.6, 2.8, 3.6, x, high - 7, z);
    box(out, at, '#30373a', 4.6, 0.25, 4.6, x, high - 8.5, z);
    box(out, at, '#8f9492', 0.16, 7, 0.16, x, high + 3, z);
    box(out, at, '#6d6a63', 7, 3, 5, x + 7.5, 1.5, z + 3);          // the hut at its foot
    box(out, at, '#3c4244', 7.6, 0.3, 5.6, x + 7.5, 3.1, z + 3);
    const g = mergeGeometries(out)!;
    for (const q of out) q.dispose();
    return g;
  }, []);
  // Its red light still turns on and off, faint by day.
  const light = useMemo(() => new THREE.MeshBasicMaterial({ color: '#000', toneMapped: false, fog: false }), []);
  useFrame(() => { light.color.setRGB(stage.time % 2 < 1.3 ? 2.4 : 0.25, 0.12, 0.09); });
  return (
    <>
      <mesh geometry={geometry}><meshStandardMaterial vertexColors roughness={0.8} /></mesh>
      <mesh position={[MAST.x, MAST.high + 6.6, MAST.z]} material={light}><sphereGeometry args={[0.45, 10, 8]} /></mesh>
    </>
  );
}

/* ----- signs ----- */

/** Two boards by the road, facing those driving on to the bridge. One draw each, with their posts in one. */
function Signs() {
  const { green, amber, posts } = useMemo(() => {
    const make = (lines: Parameters<typeof signTexture>[0], w: number, h: number, back: string) =>
      new THREE.MeshStandardMaterial({ map: signTexture(lines, 1024, Math.round((1024 * h) / w), back), roughness: 0.7 });
    const p: THREE.BufferGeometry[] = [], at = new THREE.Matrix4();
    for (const [x, z, w, h, y] of [[13.8, 11, 4.4, 1.4, 3.1], [-13.6, 15.5, 2.6, 1.1, 2.3]] as const) {
      for (const s of [-1, 1]) box(p, at, '#7d8385', 0.1, y + h / 2, 0.1, x + s * w * 0.38, (y + h / 2) / 2, z - 0.09);
      box(p, at, '#4d5355', w, h, 0.05, x, y, z - 0.03);
    }
    return {
      green: make([{ text: 'RIVER BRIDGE', size: 110, color: '#eef0ea' }, { text: 'HALVORSEN COUNTY LINE', size: 62, color: '#eef0ea' }], 4.3, 1.3, '#2c5a48'),
      amber: make([{ text: 'BRIDGE OPEN', size: 110, color: '#f0c54a' }, { text: 'KEEP RADIO ON', size: 110, color: '#f0c54a' }], 2.5, 1, '#17191a'),
      posts: mergeGeometries(p)!,
    };
  }, []);
  return (
    <>
      <mesh geometry={posts} castShadow><meshStandardMaterial vertexColors roughness={0.6} metalness={0.3} /></mesh>
      <mesh position={[13.8, 3.1, 11.01]} material={green}><planeGeometry args={[4.3, 1.3]} /></mesh>
      <mesh position={[-13.6, 2.3, 15.51]} material={amber}><planeGeometry args={[2.5, 1]} /></mesh>
    </>
  );
}

/* ----- the place ----- */

const BARRIERS: Spot[] = [[-9.9, -2.15, 0.04], [9.95, -2.1, -0.05], [12.9, 4.6, 1.5], [-12.8, 4.4, 1.6]];
const TYRES: Spot[] = [[9.6, 0.6, 0.4], [-9.3, 1.1, 1.2]];

export function Bridge({ quality }: { quality: Quality }) {
  const q = SETTINGS[quality];
  const parts = useBridge();
  const concrete = useSurface('dirty_concrete', 0.3, 0.3);
  useFrame(() => { water.uniforms.time!.value = stage.time; });
  return (
    <>
      <Banks />
      <Patch surface="asphalt_02" x={0} z={(NEAR + FAR) / 2 + 17} width={HALF * 2} depth={NEAR - FAR + 34} repeat={[5, 28]} color="#cfcdc7" />
      <mesh position={[0, WATER, -44]} rotation-x={-Math.PI / 2} material={water}><planeGeometry args={[320, 100]} /></mesh>
      <mesh geometry={parts.concrete} receiveShadow><meshStandardMaterial {...concrete} vertexColors roughness={0.95} /></mesh>
      <mesh geometry={parts.steel} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.6} metalness={0.2} /></mesh>
      <mesh geometry={parts.cables} castShadow><meshStandardMaterial vertexColors roughness={0.6} metalness={0.2} /></mesh>
      <mesh geometry={parts.paint} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} /></mesh>
      <Cars />
      {q.shadow === 0 && <StillShade spots={CARS} size={CAR_SIZE} />}
      <Relay />
      <Signs />
      <Halvorsen />
      <Woods count={Math.round(q.trees * 0.9)} />
      <Props file="/models/barrier.glb" spots={BARRIERS} />
      <Props file="/models/tyre.glb" spots={TYRES} />
      <Mist puffs={ON_RIVER} order={1} floor={WATER} />
      <Mist puffs={ON_DECK} order={2} floor={0} />
    </>
  );
}
