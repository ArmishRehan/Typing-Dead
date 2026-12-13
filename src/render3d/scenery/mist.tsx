import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { stage } from '../shared';

/** One puff of mist: [x, y, z, width, height, thickness 0 to 1]. */
export type Puff = [number, number, number, number, number, number];

/**
 * Daytime mist: soft puffs that always face the camera, all in one draw, drifting slowly along the river. They fade out
 * close to the camera, so it never looks at the world through a sheet of white, and toward the ground (`floor`), so no
 * puff shows a hard line where it meets the road.
 */
export function Mist({ puffs, order, floor }: { puffs: Puff[]; order: number; floor: number }) {
  const { geometry, material } = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { time: { value: 0 }, ground: { value: floor }, color: { value: new THREE.Color('#c9d1d5') } },
      vertexShader: `attribute vec4 puff; attribute vec2 size; uniform float time, ground; varying vec2 at; varying float a, up;
        void main(){ vec3 c = puff.xyz; float k = fract(sin(c.x * 12.9 + c.z * 7.3) * 4375.5);
          c.x += sin(time * (.05 + .05 * k) + k * 40.) * 2.2; c.y += sin(time * .11 + k * 20.) * .12;
          vec4 p = viewMatrix * vec4(c, 1.); float far = -p.z;
          p.xy += position.xy * size; at = position.xy * 2.; up = c.y + position.y * size.y - ground; a = puff.w * smoothstep(3., 10., far);
          gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform vec3 color; varying vec2 at; varying float a, up;
        void main(){ float s = max(0., 1. - dot(at, at)); gl_FragColor = vec4(color, s * s * a * smoothstep(0., 1.1, up));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const g = new THREE.InstancedBufferGeometry(), plane = new THREE.PlaneGeometry(1, 1);
    g.index = plane.index;
    g.setAttribute('position', plane.attributes.position!);
    // The farthest first, as they are mostly seen from the near end.
    const list = [...puffs].sort((a, b) => a[2] - b[2]);
    g.setAttribute('puff', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([x, y, z, , , a]) => [x, y, z, a])), 4));
    g.setAttribute('size', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([, , , w, h]) => [w, h])), 2));
    g.instanceCount = list.length;
    return { geometry: g, material };
  }, [puffs, floor]);
  useFrame(() => { material.uniforms.time!.value = stage.time; });
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={order} />;
}
