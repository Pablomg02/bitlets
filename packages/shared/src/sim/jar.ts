/**
 * Jars: catching a bug alive, to take it home as a pet. It has to be weak and close, and what it would have dropped goes with it. From then on it is one more thing that one carries: whoever is deleted leaves it on the ground, and only
 * uploading takes it home. It never helps anybody on the island, and catching one is not deleting it. What can be caught is in PETS, in content.ts.
 */
import { BUGS, MAX_PATCHES, PATCHES, WIDEST_BUG, isPet, isWeak, type BugSpec, type PetId } from '../content.ts';
import { fullHp } from './kinds.ts';
import { giveAway } from './patches.ts';
import type { Sim } from './sim.ts';
import type { Bit, Bug } from './types.ts';

/** Whether there is room for one more consumable, or for a jar with somebody inside. */
export const hasPocket = (b: Bit) => b.patches.length + b.caught.length < MAX_PATCHES;
/** As the browser gets it. */
const healthOf = (m: Bug) => Math.ceil((m.hp / fullHp(m)) * 1000) / 1000;
/** How far it is. The big ones are so wide that nobody gets to their middle, so with them it is to their edge. */
const gap = (b: Bit, m: Bug) => Math.hypot(m.x - b.x, m.y - b.y) - (isPet(m.type) ? 0 : m.r);
/** The bugs around that a jar can reach, whatever their health and size. Helpers belong to somebody, and no jar goes through a wall. */
const around = (sim: Sim, b: Bit) => sim.bugsNear(b.x, b.y, PATCHES.jar.reach + WIDEST_BUG).filter((m) => !m.owner && gap(b, m) < PATCHES.jar.reach && sim.world.sees(b, m));
/** The closest one that would go in now. */
export const catchable = (sim: Sim, b: Bit): Bug | null => around(sim, b).filter((m) => isWeak(m.type, healthOf(m))).sort((p, q) => gap(b, p) - gap(b, q))[0] ?? null;

/** Whether somebody else is after it: then there is no time for jars. */
const pressed = (sim: Sim, b: Bit, m: Bug) => sim.bugsNear(b.x, b.y, 450).some((o) => o !== m && o.target === b) || sim.bitsNear(b.x, b.y, 450).some((o) => o !== b && o.firing && !sim.sameTeam(o, b));
/** Whether a bot would rather catch it than delete it: it has a jar and nobody in another, nobody else is after it, and it is not one whose weapon it could take. What is in a jar is worth nothing to a bot, but whoever deletes it finds it. */
export const wouldCatch = (sim: Sim, b: Bit, m: Bug) => b.patches.includes('jar') && !b.caught.length && !m.owner && !m.gun && isWeak(m.type, healthOf(m)) && !pressed(sim, b, m);

/** Returns whether the jar has somebody inside. It takes the place of the empty one, so there is always room. */
export function useJar(sim: Sim, b: Bit): boolean {
  const m = catchable(sim, b);
  if (!m) { const other = around(sim, b).sort((p, q) => gap(b, p) - gap(b, q))[0]; sim.events.notice(b, !other ? 'jar_far' : isPet(other.type) ? 'jar_strong' : 'jar_big', other ? { bug: other.type } : {}); return false; }
  const pet = m.type as PetId; giveAway(b); b.truce = 0; b.caught.push(pet);
  // Neither its tokens nor what it carried come out, but what a miner has dug is on the ground already. Another one comes back, as if it had been deleted.
  sim.leavePile(m, b);
  m.gone = true; m.respawn = (BUGS[pet] as BugSpec).back ?? 22; m.target = null;
  sim.emit(m.x, m.y, { k: 'jar', x: m.x, y: m.y, x2: b.x, y2: b.y, o: b.id }); sim.events.notice(b, 'caught', { pet }); return true;
}
/** Lets one go, to make room. It says which one, so that nobody loses another by mistake. */
export function setFree(sim: Sim, b: Bit, i: number, pet: PetId) {
  if (b.gone || b.caught[i] !== pet) return; b.caught.splice(i, 1); sim.emit(b.x, b.y, { k: 'puff', x: b.x, y: b.y }, b);
}
