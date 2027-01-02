import { FROST_SECONDS, Lens, SNAPSHOT_RATE, Sim, TICK_RATE, WEAPONS, newBug, type AbilityId, type Bit, type Look, type PatchId, type TraitId, type Weapon, type WeaponId } from '@bitlets/shared';
import { Match } from './net/match.ts';

export type Shown = { ability: AbilityId } | { weapon: WeaponId; trait?: TraitId } | { patch: PatchId };
/** An open piece of the island, far from anything that could get in the way. The tests check that it stays so. */
export const PLACE = { x: 1240, y: 3000, wide: 300, deep: 170 } as const;
const STEP = 1 / TICK_RATE, RIVALS: Look[] = [{ shape: 'cube', color: 1, eyes: 'dots', hat: 'none' }, { shape: 'ball', color: 3, eyes: 'dots', hat: 'headband' }, { shape: 'ghost', color: 5, eyes: 'dots', hat: 'none' }];

interface Scene {
  /** Until it starts over. */
  seconds: number;
  /** Where everybody starts, from the middle. */
  me: [number, number]; rivals: [number, number][];
  /** Second in which the ability or the consumable is used. */
  cast?: number;
  /** Part of its health with which it starts. */
  hurt?: number;
  /** Anything else it has to start with. */
  set?(me: Bit, sim: Sim): void;
  /** What everybody does, each tick. They look at each other unless told otherwise. */
  play(t: number, me: Bit, rivals: Bit[], sim: Sim): void;
}
const walk = (b: Bit, x: number, y = 0) => { b.mx = x; b.my = y; };
const ABILITY: Record<AbilityId, Scene> = {
  dash: { seconds: 2.3, me: [-190, 0], rivals: [], cast: 0.8, play: (t, me) => { me.a = 0; walk(me, t < 1.6 ? 0.8 : 0); } },
  blink: { seconds: 2.8, me: [-105, 0], rivals: [[-10, 0]], cast: 0.9, play: (t, me, [r]) => { r!.firing = t > 0.2 && t < 0.9; if (t < 0.9) me.a = 0; else me.firing = t > 1.3; if (t < 1.5) r!.a = Math.PI; } },
  shield: { seconds: 2.8, me: [-90, 0], rivals: [[100, 0]], cast: 0.6, play: (t, _me, [r]) => { r!.firing = t > 0.2 && t < 2.1; } },
  pulse: { seconds: 2.4, me: [0, 10], rivals: [[-150, -30], [140, -50], [70, 110]], cast: 0.8, play: (t, me, rivals) => { me.a = 1.2; for (const r of rivals) if (t < 0.8) walk(r, Math.cos(r.a) * 0.45, Math.sin(r.a) * 0.45); else walk(r, 0); } },
  hook: { seconds: 2.5, me: [-150, 0], rivals: [[110, 0]], cast: 0.8, play: (t, _me, [r]) => { if (t < 0.8) { r!.a = 0; walk(r!, 0.3); } else walk(r!, 0); } },
  cloak: { seconds: 3.6, me: [-60, 40], rivals: [[130, 40]], cast: 0.7, play: (t, me, [r]) => { r!.firing = t > 0.2 && t < 0.7; if (t > 0.7) { r!.a = Math.PI + Math.sin((t - 0.7) * 3) * 0.9; walk(me, t < 2.4 ? 0.5 : 0, t < 1.4 ? -0.75 : 0); } } },
  repair: { seconds: 4.2, me: [-40, 0], rivals: [[70, -20]], cast: 0.9, hurt: 0.7, play: (t, me, [r]) => { me.a = t < 0.8 ? 0 : 1.2; r!.a = 0.1; walk(r!, t > 0.2 && t < 0.8 ? 0.6 : 0); } },
  blades: { seconds: 3.6, me: [-120, 0], rivals: [[40, -45], [90, 55]], cast: 0.6, play: (t, me, rivals) => { walk(me, t > 0.7 && t < 1.8 ? 0.62 : 0); for (const r of rivals) walk(r, t > 2 && t < 2.5 ? 0.35 : 0); } },
  meteors: { seconds: 3.6, me: [-190, 30], rivals: [[95, 25], [150, -50]], cast: 0.6, play: (t, me, [, r]) => { me.a = 0; if (t > 1) walk(r!, t < 2 ? 0.5 : 0, t < 2 ? -0.4 : 0); } },
  helper: { seconds: 4.4, me: [-150, 10], rivals: [[110, -10]], cast: 0.6, play: (t, me, [r]) => { me.firing = t > 1.1 && t < 1.4; r!.firing = t > 1.6 && t < 3.6; } },
};
const PATCH: Record<PatchId, Scene> = {
  patch: { seconds: 3.4, me: [-80, 0], rivals: [[110, 0]], cast: 1.5, hurt: 0.4, play: (t, _me, [r]) => { r!.firing = t > 0.2 && t < 1.2; } },
  overclock: { seconds: 3.2, me: [-250, 20], rivals: [[-250, -70]], cast: 0.7, play: (t, me, [r]) => { me.a = r!.a = 0; const go = t < 2.5 ? 0.8 : 0; walk(me, go); walk(r!, go); } },
  encrypt: { seconds: 3.2, me: [-90, 0], rivals: [[110, 0]], cast: 0.7, play: (t, me, [r]) => { r!.firing = t > 1 && t < 2.6; walk(me, 0, Math.sin(t * 4) * 0.3); } },
  reboot: { seconds: 3.2, me: [-250, 0], rivals: [], cast: 1.4, play: (t, me, _r, sim) => { me.a = 0; if ((t > 0.6 && t < 0.7) || (t > 2 && t < 2.1)) sim.ability(me, 0); } },
  bullets: { seconds: 4.4, me: [-110, 0], rivals: [[120, 0]], cast: 1.7, set: (me) => { me.weapon.loaded = 1; me.ammo.pistol = 0; }, play: (t, me) => { me.firing = t > 0.4 && t < 1.3 || t > 1.8 && t < 4; } },
  frost: { seconds: 3.8, me: [-190, 50], rivals: [[-30, -30], [10, 30]], cast: 0.8, play: (t, _me, [a, b]) => { a!.a = b!.a = 0; walk(a!, t < 3.2 ? 0.45 : 0); walk(b!, t < 3.2 ? 0.45 : 0, 0.05); } },
  smoke: { seconds: 4, me: [-70, 40], rivals: [[190, 0]], cast: 0.9, play: (t, me, [r]) => { r!.firing = t > 0.2 && t < 0.9; if (t > 0.9) { r!.a = Math.PI + Math.sin((t - 0.9) * 2.6) * 0.8; walk(me, t > 1.2 && t < 2 ? 0.4 : 0, t > 1.2 && t < 1.9 ? -0.6 : 0); } } },
  // A shot leaves the leak weak enough, and then it only takes going up to it.
  jar: { seconds: 3.6, me: [-170, 0], rivals: [], cast: 2, set: (_me, sim) => { const m = newBug(sim, 'leak', PLACE.x + 60, PLACE.y); m.wait = 99; m.a = Math.PI; sim.bugs.push(m); }, play: (t, me) => { me.a = 0; me.firing = t > 0.4 && t < 0.5; walk(me, t > 0.9 && t < 1.85 ? 0.75 : 0); } },
};
function weapon(id: WeaponId): Scene {
  const w: Weapon = WEAPONS[id];
  if (w.kind === 'melee') return { seconds: 2.6, me: [-150, 0], rivals: [[45, 0]], play: (t, me, [r]) => { const near = Math.hypot(r!.x - me.x, r!.y - me.y) < w.range + 5; walk(me, near ? 0 : 0.8); me.firing = near && t < 2.2; } };
  const far = Math.min(PLACE.wide - 60, w.prefer / 2);
  return { seconds: 2.6, me: [-far, 0], rivals: w.kind === 'beam' ? [[20, 0], [far, 0]] : [[far, 0]], play: (t, me) => { me.firing = t > 0.4 && t < 2.1; } };
}

/** A few seconds of a real match, over and over, that show what something does. It runs the same rules as the server, so it can never be out of date. */
export class Demo {
  match!: Match;
  private scene: Scene; private shown: Shown; private look: Look; private sim!: Sim; private me!: Bit; private rivals: Bit[] = [];
  private known = new Set<number>(); private ticks = 0; private debt = 0; private time = 0; private done = false;

  constructor(shown: Shown, look: Look) { this.shown = shown; this.look = look; this.scene = 'ability' in shown ? ABILITY[shown.ability] : 'patch' in shown ? PATCH[shown.patch] : weapon(shown.weapon); this.restart(); }

  private restart() {
    const { shown, scene } = this, sim = (this.sim = new Sim({ seed: 4, bugs: false })); sim.vehicles = [];
    const put = (look: Look, [x, y]: [number, number], id: WeaponId, trait?: TraitId) => { const b = sim.spawn({ name: '', look, weapon: { id, skin: 'stock', ...(trait ? { trait } : {}) }, ...('ability' in shown ? { abilities: [shown.ability, shown.ability] } : {}) }); Object.assign(b, { x: PLACE.x + x, y: PLACE.y + y, shield: 0 }); return b; };
    this.me = put(this.look, scene.me, 'weapon' in shown ? shown.weapon : 'pistol', 'weapon' in shown ? shown.trait : undefined); this.rivals = scene.rivals.map((p, i) => put(RIVALS[i]!, p, 'pistol'));
    if ('patch' in shown) this.me.patches = [shown.patch]; scene.set?.(this.me, sim);
    if (scene.hurt) { this.me.hp = 100 * (1 - scene.hurt); this.me.calm = 0; } sim.fx = []; this.known.clear(); this.ticks = 0; this.time = 0; this.done = false; this.match = new Match(this.me.id, false);
    // What is drawn is always a little in the past, so let the beginning reach it.
    for (let i = 0; i < 12; i++) this.tick(false);
  }
  private tick(acting: boolean) {
    const { sim, me, rivals, scene } = this;
    if (rivals[0]) me.a = Math.atan2(rivals[0].y - me.y, rivals[0].x - me.x); for (const r of rivals) r.a = Math.atan2(me.y - r.y, me.x - r.x);
    if (acting) { this.time += STEP; scene.play(this.time, me, rivals, sim); if (!this.done && scene.cast !== undefined && this.time >= scene.cast) { this.done = true; if ('patch' in this.shown) sim.usePatch(me, 0, rivals[0] && { x: rivals[0].x + rivals[0].vx * FROST_SECONDS, y: rivals[0].y }); else sim.ability(me, 0); } }
    sim.step(STEP); for (const b of [me, ...rivals]) b.hp = Math.max(b.hp, b === me && scene.hurt ? 1 : 70);
    if (++this.ticks % (TICK_RATE / SNAPSHOT_RATE) === 0) this.match.receive(new Lens(sim).snapshot(me, me, this.ticks, 0, this.known, false), this.ticks * STEP);
    this.match.update(this.ticks * STEP, STEP, 1);
  }
  update(dt: number) {
    this.debt = Math.min(this.debt + dt, STEP * 6);
    for (; this.debt >= STEP; this.debt -= STEP) { if (this.time >= this.scene.seconds) this.restart(); this.tick(true); }
  }
}
