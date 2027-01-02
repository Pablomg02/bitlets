/** The edge of an elimination: a wall of light where the island ends for now, and what is already wiped behind it. */
import * as THREE from 'three';
import { WORLD_H, WORLD_W } from '@bitlets/shared';
import type { SceneState } from './scene.ts';

/** How high the wall is, the sides of the circle and how far beyond the island the wiped ground goes, for the sea. */
const HIGH = 190, SIDES = 128, BEYOND = 3000;
/** As it is on the screen: nothing turns it into that afterwards. */
const seen = (color: string) => new THREE.Color(color).convertLinearToSRGB();
const WIPED = '#2b2350', LIGHT = '#ff5fae', NEXT = '#ffffff';

/** Everything outside a circle, with lines going through it like a screen that loses its signal. The colours go as they are seen, because nothing lights them. One flat piece: what is inside is thrown away pixel by pixel. */
const groundMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { at: { value: new THREE.Vector3() }, to: { value: new THREE.Vector3() }, t: { value: 0 }, wiped: { value: seen(WIPED) }, light: { value: seen(LIGHT) }, next: { value: seen(NEXT) } },
  vertexShader: 'varying vec2 p; void main() { vec4 w = modelMatrix * vec4(position, 1.0); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec2 p; uniform vec3 at, to, wiped, light, next; uniform float t;
    void main() {
      float out_ = distance(p, at.xy) - at.z, gone = smoothstep(0.0, 90.0, out_), row = step(0.5, fract(p.y / 26.0 + t * 0.35)), cell = step(0.82, fract(sin(dot(floor(p / 52.0), vec2(12.9898, 78.233))) * 43758.5453 + t * 0.12));
      vec4 c = vec4(mix(wiped, light, cell * 0.55), gone * (0.52 + row * 0.12 + cell * 0.1));
      float line = 1.0 - smoothstep(5.0, 12.0, abs(out_)); c = mix(c, vec4(light, 1.0), line);
      float d = abs(distance(p, to.xy) - to.z), dash = step(0.45, fract(atan(p.y - to.y, p.x - to.x) * max(to.z, 1.0) / 150.0)); if (to.z > 0.0 && out_ < 0.0) c = mix(c, vec4(next, 0.9), (1.0 - smoothstep(4.0, 9.0, d)) * dash);
      if (c.a < 0.01) discard; gl_FragColor = c;
    }`,
});
const wallMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, light: { value: seen(LIGHT) }, r: { value: 1 } },
  vertexShader: 'varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 q; uniform vec3 light; uniform float t, r;
    void main() { float bar = step(0.5, fract(q.x * floor(r * 6.2831 / 70.0) + 0.5)), up = 1.0 - q.y, rise = step(0.6, fract(q.y * 5.0 - t * 0.9)); gl_FragColor = vec4(light, up * up * (0.2 + bar * 0.16 + rise * 0.1));
    }`,
});

export class Edge {
  private ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W + BEYOND * 2, WORLD_H + BEYOND * 2).rotateX(-Math.PI / 2).translate(WORLD_W / 2, 0, WORLD_H / 2), groundMaterial());
  private wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, SIDES, 1, true).translate(0, 0.5, 0), wallMaterial());
  private group = new THREE.Group();
  constructor(scene: THREE.Scene) { this.ground.position.y = 3; this.ground.renderOrder = 2; this.wall.renderOrder = 3; this.ground.frustumCulled = this.wall.frustumCulled = false; this.group.add(this.ground, this.wall); this.group.visible = false; scene.add(this.group); }
  /** Not in the picture of the whole island, which is for every match. */
  set visible(v: boolean) { this.group.visible = v && this.shown; }
  private shown = false; private prepared = false;
  /** Draw each shader once at zero size. Even a transparent wall would shade the whole screen while the island is being built. */
  draw({ edge }: SceneState, t: number, warm = false) {
    this.shown = !!edge; this.group.visible = this.shown || (warm && !this.prepared);
    if (!this.group.visible) return;
    this.prepared = true;
    if (!edge) { this.ground.scale.setScalar(0); this.wall.scale.setScalar(0); return; }
    this.ground.scale.setScalar(1);
    const { x, y, r, to } = edge, { uniforms: g } = this.ground.material, { uniforms: w } = this.wall.material;
    (g.at!.value as THREE.Vector3).set(x, y, r); (g.to!.value as THREE.Vector3).set(to.x, to.y, to.r); g.t!.value = w.t!.value = t % 1000; w.r!.value = Math.max(1, r);
    this.wall.visible = r > 1; this.wall.position.set(x, 0, y); this.wall.scale.set(Math.max(1, r), HIGH, Math.max(1, r)); this.group.updateMatrixWorld(true);
  }
}
