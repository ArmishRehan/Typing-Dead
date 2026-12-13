import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Give every corner of a shape one colour. */
export function paint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color), n = g.getAttribute('position').count, list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(list, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(list, 3));
  return g;
}

/**
 * A family car, facing -z, its wheels on the ground at the origin. Painted white where the body is, so each copy can be
 * given its own colour. open: the two front doors stand open and the inside shows dark.
 */
export function carShape(open: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, color: string) => parts.push(paint(g.index ? g.toNonIndexed() : g, color));
  /** A side view, drawn as [toward the nose, up] points, given a width. */
  const slab = (points: [number, number][], width: number, color: string, round = 0.05) => {
    const s = new THREE.Shape(points.map(([along, y]) => new THREE.Vector2(along, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: width - round * 2, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelSegments: 2, steps: 1 });
    add(g.translate(0, 0, -(width - round * 2) / 2).rotateY(Math.PI / 2), color);   // the drawing's +x becomes -z: the nose
  };
  slab([[-2.1, 0.34], [2.05, 0.34], [2.12, 0.55], [2.02, 0.78], [1.0, 0.93], [-1.55, 0.97], [-2.08, 0.9], [-2.16, 0.6]], 1.76, '#ffffff', 0.07);
  slab([[1.02, 0.9], [0.32, 1.38], [-0.95, 1.4], [-1.62, 0.94]], 1.5, '#12181c', 0.05);      // the glass
  slab([[0.36, 1.37], [0.28, 1.44], [-0.9, 1.46], [-0.97, 1.39]], 1.46, '#ffffff', 0.03);     // the roof
  for (const s of [-1, 1]) {
    // The posts between the windows: windscreen, middle, rear. [z, y] at the bottom and the top.
    for (const [z0, y0, z1, y1] of [[-1.02, 0.92, -0.33, 1.4], [0.1, 0.92, 0.1, 1.4], [1.6, 0.94, 0.95, 1.4]] as const) {
      const len = Math.hypot(z1 - z0, y1 - y0);
      add(new THREE.BoxGeometry(0.05, len, 0.08).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(s * 0.745, (y0 + y1) / 2, (z0 + z1) / 2), '#ffffff');
    }
    for (const z of [-1.32, 1.3]) {
      add(new THREE.CylinderGeometry(0.41, 0.41, 0.06, 16, 1).rotateZ(Math.PI / 2).translate(s * 0.865, 0.36, z), '#0c0d0e');   // the wheel arch
      add(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16).rotateZ(Math.PI / 2).translate(s * 0.8, 0.33, z), '#131313');
      add(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 10).rotateZ(Math.PI / 2).translate(s * 0.8, 0.33, z), '#6d7072');
    }
    add(new THREE.BoxGeometry(0.34, 0.14, 0.06).translate(s * 0.62, 0.68, -2.16), '#c9cdc8');   // headlights
    add(new THREE.BoxGeometry(0.3, 0.16, 0.06).translate(s * 0.66, 0.78, 2.17), '#6a1712');     // tail lights
    add(new THREE.BoxGeometry(0.12, 0.1, 0.16).translate(s * 0.96, 1.0, -0.78), '#2a2d2f');     // mirrors
    if (open) {
      add(new THREE.BoxGeometry(0.03, 0.6, 1.02).translate(s * 0.885, 0.66, -0.36), '#0a0c0d'); // the gap the door left
      // The door, swung out on its front edge: its skin, its dark lining, the window frame above.
      const swing = new THREE.Matrix4().makeRotationY(s * 1.08).setPosition(s * 0.88, 0, -0.86);
      for (const [w, h, d, x, y, z, color] of [
        [0.06, 0.6, 1, 0, 0.66, 0.5, '#ffffff'], [0.03, 0.5, 0.9, -0.045, 0.66, 0.5, '#2a2a28'],
        [0.04, 0.05, 0.7, 0, 1.36, 0.62, '#ffffff'], [0.04, 0.44, 0.05, 0, 1.15, 0.94, '#ffffff'],
      ] as const) add(new THREE.BoxGeometry(w, h, d).translate(s * x, y, z).applyMatrix4(swing), color);
    } else add(new THREE.BoxGeometry(0.02, 0.02, 1).translate(s * 0.89, 0.8, -0.36), '#26292b');
  }
  add(new THREE.BoxGeometry(1.6, 0.2, 0.1).translate(0, 0.47, -2.17), '#2b2e30');    // bumpers
  add(new THREE.BoxGeometry(1.6, 0.2, 0.1).translate(0, 0.5, 2.19), '#2b2e30');
  add(new THREE.BoxGeometry(0.5, 0.12, 0.02).translate(0, 0.66, 2.24), '#d8d6c8');   // number plate
  add(new THREE.BoxGeometry(0.7, 0.14, 0.04).translate(0, 0.68, -2.17), '#15181a');  // grille
  for (const g of parts) g.deleteAttribute('uv');
  const g = mergeGeometries(parts)!;
  for (const x of parts) x.dispose();
  return g;
}
