import * as THREE from 'three';

/**
 * Daylight for a place (Scenery.day). A place without it keeps the night exactly as it was: every value below replaces
 * one the night has set in World.tsx.
 */
export interface Daylight {
  /** Where the sun stands, seen from the middle of the field. Low, for long shadows. */
  sun: readonly [number, number, number];
  sunColor: string;
  sunPower: number;
  /** The sky's light from above, and the light off the ground. `low` is for "low" quality, whose cheap materials get no reflections. */
  above: string;
  below: string;
  ambient: { full: number; low: number };
  /** Soft light on the side away from the sun, so nobody is a black shape. Not on "low". */
  fill: { color: string; power: number };
  /** How much the sky lights and reflects in things. */
  reflect: number;
  /** The haze in the distance, and how thick it is. The bottom of the sky is the same colour, so the far end melts into it. */
  haze: string;
  density: number;
  /** How bright the whole picture is (the night's is NIGHT_EXPOSURE). */
  exposure: number;
  /** Film grain and dark corners, on the effects: the night's are heavier, and would dirty a bright sky. */
  grain: number;
  corners: number;
}

export const NIGHT_EXPOSURE = 1.35;

/** A cold, clear morning, an hour after sunrise: low sun up the river, pale haze on the water, no warmth in the shade. */
export const MORNING: Daylight = {
  sun: [17, 6.6, 3.5],
  sunColor: '#ffdfb4',
  sunPower: 5.2,
  above: '#b4cbe0',
  below: '#5b5750',
  ambient: { full: 1.25, low: 3.1 },
  fill: { color: '#a9bfd6', power: 0.6 },
  reflect: 0.7,
  haze: '#b3bfc6',
  density: 0.0085,
  exposure: 1.1,
  grain: 0.07,
  corners: 0.36,
};

/** The sun just up, seen only in the endings (Scene.light): lower and warmer than level 9's morning, the shade still blue. */
export const SUNRISE: Daylight = {
  sun: [15, 3.4, -6],
  sunColor: '#ffbf80',
  sunPower: 4.6,
  above: '#a9b4cf',
  below: '#5a4c44',
  ambient: { full: 1.05, low: 2.7 },
  fill: { color: '#9fb0d0', power: 0.55 },
  reflect: 0.6,
  haze: '#c3a994',
  density: 0.0095,
  exposure: 1.08,
  grain: 0.07,
  corners: 0.4,
};

/** The morning sky: haze along the horizon, hills in it, cold blue above, thin high cloud, the sun and its glow. */
export const daySkyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { low: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(1, 0.3, 0) } },
  vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    varying vec3 d; uniform vec3 low; uniform vec3 sun;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a*n(p); p *= 2.1; a *= .5; } return v; }
    // A ridge of hills all the way round: how high it stands in this direction. Sampled on a circle, so it has no seam.
    float ridge(vec2 a, float scale, float tall){ return (fbm(a * scale + 7.) - .28) * tall; }
    void main(){
      vec3 v = normalize(d);
      float m = max(dot(v, normalize(sun)), 0.);
      vec3 col = mix(low, vec3(.30, .44, .60), smoothstep(.02, .34, v.y));
      col = mix(col, vec3(.11, .22, .40), smoothstep(.3, 1., v.y));
      // Thin cloud, high up, drawn out along the wind.
      vec2 p = v.xz / max(v.y + .18, .1);
      float c = smoothstep(.46, .86, fbm(p * vec2(1.1, 2.6) + 3.));
      col = mix(col, vec3(.80, .82, .84), c * .5 * smoothstep(.06, .3, v.y));
      // The sun: warm in the haze round it, white in the middle.
      col += vec3(1., .62, .30) * pow(m, 7.) * .30;
      col += vec3(1., .78, .50) * pow(m, 60.) * .65;
      col += vec3(14., 12., 9.) * smoothstep(.9988, .9994, m);
      vec2 a = normalize(v.xz);
      float far = smoothstep(.0035, -.0035, v.y - ridge(a, 3.1, .17));
      float near = smoothstep(.0035, -.0035, v.y - ridge(a, 6.3, .10) + .004);
      vec3 hill = mix(low, vec3(.20, .27, .33), .55) + vec3(.3, .18, .07) * pow(m, 6.);
      col = mix(col, hill, far);
      col = mix(col, mix(low, vec3(.10, .14, .16), .62) + vec3(.25, .14, .05) * pow(m, 6.), near);
      // Everything sinks into the haze at the bottom.
      col = mix(low, col, smoothstep(-.02, .045, v.y));
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
