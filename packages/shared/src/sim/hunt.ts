/**
 * Bots that go after whoever has a lot. The map says to everybody who is in the lead, and the beam of an upload is seen from far away: without anybody coming, neither would mean anything. Few at a time, with a
 * rest between them, and whoever is hunted is told.
 */
import { HUNT } from '../content.ts';
import { isArmed } from '../gun.ts';
import { shareRaid } from './mega.ts';
import { holdsBack, settle } from './peace.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import type { Bit, Brain } from './types.ts';
import { tierOf } from './weapons.ts';

const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Whether somebody is worth going after, and from how far. */
const reachOf = (b: Bit, lead: Bit | null) => (b.gone || isHidden(b) || b.tokens < HUNT.from ? 0 : b === lead ? HUNT.far : b.upload ? HUNT.beam : 0);
/** Whether there is anything between them that stops it: a pact, a white flag or The Monolith. And without bullets it has to go for some first. */
const isFree = (sim: Sim, b: Bit, prey: Bit) => !sim.sameTeam(b, prey) && !holdsBack(sim, b, prey) && !shareRaid(sim, b, prey) && isArmed(b, b.weapon);
const canHunt = (b: Bit, prey: Bit, sim: Sim): boolean => {
  const { brain } = b; return !!brain && b !== prey && !b.gone && !b.boss && !b.upload && !brain.raid && !brain.fleeing && brain.foe?.kind !== 'bit' && brain.temper >= HUNT.temper && brain.skill.judgement >= 0.5
    && b.hp >= HUNT.hp && b.tokens < HUNT.from / 2 && tierOf(b) > 0 && isFree(sim, b, prey);
};

/** Once a second: who is worth it, who gives up, and who goes. */
export function stepHunt(sim: Sim) {
  const lead = sim.bits.reduce<Bit | null>((a, b) => (b.gone || isHidden(b) || (a && a.tokens >= b.tokens) ? a : b), null);
  for (const b of sim.bits) {
    const { brain } = b, prey = brain?.prey; if (!brain || !prey) continue;
    // The rest begins once nobody is after it any more.
    const tired = ++brain.hunting > HUNT.gives; if (b.gone || b.hp < 45 || tired || !reachOf(prey, lead) || !isFree(sim, b, prey)) {
      // Whoever gives up leaves them alone for as long as the rest lasts, unless they come for it.
      if (tired) settle(sim, b, prey, HUNT.rest); brain.prey = null; if (brain.foe === prey && (sim.sameTeam(b, prey) || holdsBack(sim, b, prey) || shareRaid(sim, b, prey))) brain.foe = null;
    } else sim.hunted.set(prey, sim.time);
  }
  for (const [b, at] of sim.hunted) if (b.gone || sim.time - at > HUNT.rest) sim.hunted.delete(b);
  for (const prey of sim.bits) {
    const far = reachOf(prey, lead); if (!far || sim.hunted.has(prey)) continue;
    const left = HUNT.most + (prey.tokens >= HUNT.more ? 1 : 0) - sim.bits.filter((b) => b.brain?.prey === prey).length; if (left <= 0) continue;
    const called = sim.bits.filter((b) => !b.brain?.prey && gap(b, prey) < far && canHunt(b, prey, sim)).sort((a, b) => gap(a, prey) - gap(b, prey)).slice(0, left); if (!called.length) continue;
    for (const b of called) Object.assign(b.brain!, { prey, hunting: 0 }); sim.hunted.set(prey, sim.time); sim.events.notice(prey, 'hunted');
  }
}
/** Whoever it is after, once it can see them. */
export function preyInSight(sim: Sim, b: Bit, { prey, skill }: Brain): Bit | null { return prey && !prey.gone && !isHidden(prey) && isFree(sim, b, prey) && gap(b, prey) < Math.max(700, skill.sight) && sim.world.sees(b, prey) ? prey : null; }
