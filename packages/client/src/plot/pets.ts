/** The pets that are out: each kind goes around the plot in its own way, as PETS says. Plain numbers, for the picture of the plot and for that of the city. */
import { BUGS, DOORWAY, METRE, PETS, Rng, type PetSpec, type Plot, type SeenPet } from '@bitlets/shared';
import type { BugView } from '../render/scene.ts';
import { edge } from './layout.ts';
import { Walker, type Gait } from './walk.ts';

/** Seconds that each way of going around stops, from the least to the most, and how many cells away the next place can be. */
const GAITS: Record<PetSpec['way'], Pick<Gait, 'rests' | 'reach'>> = { stroll: { rests: [1, 6], reach: 6 }, crawl: { rests: [0.2, 2], reach: 5 }, run: { rests: [0.3, 2.5], reach: 14 }, guard: { rests: [4, 9], reach: 3 }, dig: { rests: [60, 90], reach: 0 }, hide: { rests: [7, 16], reach: 7 }, follow: { rests: [0.5, 1.2], reach: 2 } };
/** How far from whoever it follows it is happy, and the corners of the way to the door where one that watches stands. */
const NEAR = 75, POSTS = [-1, 1].map((side) => ({ x: side * METRE * 1.5, z: edge(DOORWAY.y) + METRE * 3.5 }));
/** What the picture needs to know of whoever they follow. */
type Spot = { x: number; z: number };
interface One { pet: SeenPet; walker: Walker }

export class Herd {
  private plot: Plot; private list: One[] = []; private rng: Rng; private owner: Spot = { x: 0, z: 0 }; private key = '';
  constructor(plot: Plot, pets: readonly SeenPet[], seed: number) { this.plot = plot; this.rng = new Rng(seed); this.update(plot, pets); }

  /** Something has changed in the plot, or which of them are out. Those that were already there go on from where they are. */
  update(plot: Plot, pets: readonly SeenPet[]) {
    if (plot !== this.plot) { this.plot = plot; for (const o of this.list) o.walker.update(plot); } const key = JSON.stringify(pets); if (key === this.key) return; this.key = key; const before = [...this.list];
    this.list = pets.map((pet) => { const i = before.findIndex((o) => o.pet.kind === pet.kind && o.pet.look === pet.look); return i < 0 ? { pet, walker: this.walker(pet) } : { ...before.splice(i, 1)[0]!, pet }; });
  }
  private walker({ kind }: SeenPet): Walker {
    const { way, pace } = PETS[kind], side = this.rng.chance(0.5) ? 0 : 1, goal = (): Spot | null => {
      const { x, z } = w; if (way === 'guard') { const at = POSTS[side]!; return Math.hypot(at.x - x, at.z - z) > METRE ? at : { x, z }; } if (way !== 'follow') return null; const o = this.owner, d = Math.hypot(o.x - x, o.z - z); return d > NEAR ? { x: o.x + ((x - o.x) / d) * 50, z: o.z + ((z - o.z) / d) * 50 } : { x, z };
    }, w: Walker = new Walker(this.plot, new Rng(Math.floor(this.rng.next() * 1e9)), { ...GAITS[way], pace, goal }); w.scatter(); return w;
  }
  /** `owner` is where the bit of the plot is now. */
  step(dt: number, owner: Spot) { this.owner = owner; for (const o of this.list) o.walker.step(dt); }
  /** As the match draws bugs: z of the plot is its y. */
  views(): BugView[] {
    return this.list.map(({ pet: { kind, look }, walker: w }) => ({ id: look, type: kind, x: w.x, y: w.z, a: w.a, hp: 1, windup: 0, chasing: false, speed: Math.hypot(w.vx, w.vz), phase: w.phase, flash: 0, squash: 1, pile: 0, ...(kind === 'shell' ? { armor: { id: 'light' as const, points: 25 } } : {}) }));
  }
  /** Which one is closest to a dot of the window, if a press on it would mean it: on its body, or as close as `reach` if it looks smaller than that. `on` says where something is in the window, and `hidden` whether something else is in front of it. */
  at(x: number, y: number, on: (p: [number, number, number]) => readonly number[], reach: number, hidden: (x: number, y: number, z: number) => boolean = () => false): number | null {
    let best: number | null = null, near = Infinity; this.list.forEach(({ pet, walker: w }, i) => {
      const r = BUGS[pet.kind].radius, h = r * 0.8, [u = 0, v = 0] = on([w.x, h, w.z]), [, top = 0] = on([w.x, h + r, w.z]), d = Math.hypot(u - x, v - y); if (d < near && d < Math.max(reach, v - top) && !hidden(w.x, h, w.z)) { near = d; best = i; }
    }); return best;
  }
}
