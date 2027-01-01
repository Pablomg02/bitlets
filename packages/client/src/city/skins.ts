/** What the city is painted with. All of it shares the light of the hour, and few materials mean few stops to prepare them. */
import * as THREE from 'three';
import { matte } from '../render/geometry.ts';

/** What the materials know about the moment: how dark it is, the seconds and whether lights blink. */
export const hour = () => ({ night: { value: 0 }, time: { value: 0 }, blinks: { value: 1 } });
export type Hour = ReturnType<typeof hour>;
const HEAD = 'uniform float night; uniform float time; uniform float blinks;\n';
/** Adds something to a material of three: `head` before everything and `body` right after one of its parts. */
function add<M extends THREE.Material>(m: M, h: Hour, after: string, body: string): M {
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, h); s.fragmentShader = HEAD + s.fragmentShader.replace(`#include <${after}>`, `#include <${after}>\n${body}`); }; m.customProgramCacheKey = () => body; return m;
}
/** With the light of the lamps that `join` has left in it. */
export const solid = (h: Hour, /** For shapes without a back: both sides cast a shadow. */ open = false) => add(matte(open ? { shadowSide: THREE.DoubleSide } : {}), h, 'emissivemap_fragment', 'float lamp = vColor.a * 2.0 - 1.004; totalEmissiveRadiance += (vColor.rgb * 0.92 + 0.05) * (lamp > 0.0 ? vec3(1.25, 0.9, 0.54) * lamp : vec3(0.46, 0.84, 1.15) * -lamp) * (0.1 + 0.9 * night);');
/** What shines, each light at its own pace. */
export const lights = (h: Hour) => add(new THREE.MeshBasicMaterial({ vertexColors: true }), h, 'color_fragment', 'float own = vColor.a; if (own < 0.97 && blinks > 0.5) diffuseColor.rgb *= sin(time * (1.4 + own * 4.0) + own * 251.0) + 0.6 * sin(time * 3.1 + own * 97.0) > -0.55 ? 1.0 : 0.36;');
/** The bits: never lost in the dark. */
export const folk = (h: Hour) => add(matte(), h, 'emissivemap_fragment', 'totalEmissiveRadiance += vColor.rgb * (0.05 + 0.4 * night);');
/** What goes along the wires from house to house. */
export const wire = (h: Hour) => { const m = add(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), h, 'color_fragment', 'float run = blinks > 0.5 ? pow(fract(vColor.a * 8.0 - time * 0.22), 6.0) : 0.35; diffuseColor.a = (0.16 + run * 0.84) * (0.3 + 0.7 * night);'); return m; };
/** Lights of the shore on the water, which come and go. */
export const glints = (h: Hour) => add(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), h, 'color_fragment', 'float own = vColor.a; diffuseColor.a = night * (blinks > 0.5 ? 0.55 + 0.4 * sin(time * (0.7 + own) + own * 251.0) : 0.4);');

/** Behind everything: the colour of the hour, darker upwards, and the moon and the stars. */
export function sky(h: Hour) {
  const uniforms = { ...h, low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, /** Where the horizon is, and how far one has walked. */ level: { value: 0 }, aside: { value: 0 }, size: { value: new THREE.Vector2(1, 1) }, /** The stars only come out once it is night. */ dark: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `uniform vec3 low; uniform vec3 high; uniform float level; uniform float aside; uniform float dark; uniform float time; uniform float blinks; uniform vec2 size; varying vec2 at;
      float rand(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float facet(vec2 p, float n) { float a = atan(p.y, p.x), s = 6.2831853 / n; return cos(floor(0.5 + a / s) * s - a) * length(p); }
      void main() {
        float up = clamp((at.y - level) * 1.5, 0.0, 1.0); vec3 c = mix(low, high, up);
        if (dark > 0.01) {
          vec2 p = (at - vec2(0.0, level)) * size + vec2(aside, 0.0), cell = floor(p / 46.0), o = vec2(rand(cell), rand(cell + 7.0)); float seed = rand(cell + 3.0), r = 0.7 + seed * 1.5, d = facet(p - (cell + 0.12 + o * 0.76) * 46.0, 4.0);
          vec2 q = at * size - size * 0.86; float big = min(size.x, size.y) * 0.052; c += vec3(0.86, 0.88, 1.0) * step(big, length(q)) * step(d, r) * step(0.42, seed) * dark * (blinks > 0.5 ? 0.6 + 0.4 * sin(time * (0.6 + seed * 2.0) + seed * 90.0) : 0.8);
          float m = facet(q, 9.0); c += vec3(0.5, 0.52, 0.85) * dark * 0.34 * pow(max(0.0, 1.0 - length(q) / (big * 5.0)), 2.0);
          if (m < big) c = mix(c, facet(q + vec2(big * 0.42, -big * 0.3), 9.0) < big * 0.86 ? vec3(1.0, 0.97, 0.88) : vec3(0.86, 0.83, 0.93), dark);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  return { material: m, uniforms };
}
