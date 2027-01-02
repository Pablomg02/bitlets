/**
 * The sign of peace: "I am not shooting". It binds nobody, it does nothing to whoever sees it and it goes with the first shot at a bit. Bots answer to it as they see fit, and
 * make it too. All that they know comes from what is in sight.
 */
import { PEACE } from '../content.ts';
import { angleTo, clamp, lerp } from '../math.ts';
import { isHidden } from './patches.ts';
import type { Sim } from './sim.ts';
import { edge, facing, gap, oddsOf, prizeOf } from './tactics.ts';
import type { Bit, Brain, Bug, Life } from './types.ts';

/** Seconds that it stays up, until it can be made again, and in which shooting is to go back on it. `at` is when it was made, and `stray` when a stray shot was forgiven. */
export interface Sign { up: number; wait: number; word: number; at: number; stray: number }
export const noSign = (): Sign => ({ up: 0, wait: 0, word: 0, at: -99, stray: -99 });
/** Seconds in which all the pellets of a shot arrive, and since the last bug it hit for it to be hunting. */
const ONE_SHOT = 0.3, HUNTING = 2;

export type Answer = 'yes' | 'no' | 'lie';
/** What a bot remembers of the signs it has seen. By life and not by bit, so that nobody pays for what they did before being deleted. */
export interface Manners {
  /** With whom it is at peace, and until when. */
  calm: Map<Life, number>;
  /** The last sign of each one, what it made of it and since when it says no. */
  heard: Map<Life, { at: number; answer: Answer; no: number }>;
  /** They made peace and then shot. */
  liars: Set<Life>;
  /** Whom it made the sign for, and since when. */
  asked: { life: Life; at: number } | null;
  /** Whom it is going to attack in spite of its sign, and when. */
  trap: { who: Bit; at: number } | null;
}
export const newManners = (): Manners => ({ calm: new Map(), heard: new Map(), liars: new Set(), asked: null, trap: null });

/** A team keeps the peace of its boss. */
const whose = (b: Bit) => (b.boss && !b.traitor ? b.boss : b).life;
/** Whether a bot has made peace with somebody. */
export const atPeace = (sim: Sim, b: Bit, o: Bit) => (b.brain?.manners.calm.get(whose(o)) ?? 0) > sim.time;
/** Whether shooting at somebody would be going back on its word: with whom it is at peace, or at anybody while it makes the sign. Whoever does not mean it does not mind. */
export const holdsBack = (sim: Sim, b: Bit, o: Bit) => (b.sign.up > 0 && b.sign.word > 0 && b.brain?.manners.trap?.who !== o) || atPeace(sim, b, o);
/** Everybody around that could see a sign of `b`, or it theirs. */
const around = (sim: Sim, b: Bit) => (isHidden(b) ? [] : sim.bitsNear(b.x, b.y, PEACE.reach).filter((o) => o !== b && !isHidden(o) && !sim.sameTeam(o, b) && sim.world.sees(b, o)));

/** Makes the sign, unless the last one was a moment ago. */
export function makePeace(sim: Sim, b: Bit): boolean {
  if (b.gone || b.sign.wait > 0) return false;
  show(sim, b); return true;
}
function show(sim: Sim, b: Bit) {
  b.sign = { up: PEACE.up, wait: PEACE.wait, word: PEACE.calm, at: sim.time, stray: -99 };
  const allies = sim.allies(b).filter((o) => o.brain && !o.traitor); if (allies.length) for (const o of around(sim, b)) for (const ally of allies) settle(sim, ally, o, PEACE.calm);
}
export function stepSign({ sign }: Bit, dt: number) { sign.up -= dt; sign.wait -= dt; sign.word -= dt; }

/** A bot leaves somebody alone for so long. */
export function settle(sim: Sim, b: Bit, o: Bit, seconds: number) {
  const brain = b.brain!; brain.manners.calm.set(whose(o), sim.time + seconds);
  if (brain.foe === o) brain.foe = null; if (brain.target === o) brain.target = null;
  // Their helpers would go on with it.
  if (b.quarrel?.with === o) b.quarrel = null; if (o.quarrel?.with === b) o.quarrel = null;
}

/** `by` shoots at a bit, or hurts one: its sign goes, and every bot around that had seen it learns what it is worth. Once it is down, only going for somebody who had accepted counts. */
export function breakPeace(sim: Sim, by: Bit, at: Bit) {
  const { sign } = by, life = whose(by), up = sign.up > 0; if (sign.word <= 0) { sign.up = 0; return; }
  if (!up && at.brain?.manners.heard.get(life)?.answer !== 'yes') return;
  for (const { brain } of up ? [at, ...around(sim, by)] : [at]) if (brain?.manners.heard.has(life)) { brain.manners.liars.add(life); brain.manners.calm.delete(life); }
  sign.up = sign.word = 0;
}
/** Whether hurting somebody was not on purpose: it was already in the air when it made the sign, or it is the first stray shot while it hunts. One aimed at a bit has already taken the sign away. */
export function isAccident(sim: Sim, { sign, quarrel }: Bit): boolean {
  if (sign.word <= 0) return false; const { time } = sim; if (time - sign.at < PEACE.air || time - sign.stray < ONE_SHOT) return true;
  if (sign.stray > sign.at || quarrel?.with.kind !== 'bug' || time - quarrel.at > HUNTING) return false;
  sign.stray = time; return true;
}
/** Whoever is hurt by somebody has no word to keep, and a bot forgets the peace that it had with them. */
export function wrong(b: Bit, by: Bit) { b.sign.word = 0; b.brain?.manners.calm.delete(whose(by)); }

/* ---------- What bots make of it ---------- */
/** How likely it thinks that it is to win. Whoever judges badly only looks at its own health, as when it picks a fight. */
const chances = (b: Bit, o: Bit, brain: Brain) => oddsOf(lerp(edge(b, o), b.hp > 60 ? 1.2 : 0.6, (1 - brain.skill.judgement) * 0.7));

/** How likely it is to accept, from 0 to 1. */
export function goodwill(b: Bit, o: Bit, brain: Brain): number {
  const { yes, temper, fear, prize, fight } = PEACE, win = chances(b, o, brain), fighting = brain.foe === o || brain.target === o;
  return clamp(yes - brain.temper * temper + (1 - win) * fear - (win * prizeOf(b, o)) / prize - (fighting ? win * fight : 0), PEACE.least, PEACE.most);
}
function answer(sim: Sim, b: Bit, o: Bit, brain: Brain): Answer {
  const { rng } = sim; if (rng.chance(goodwill(b, o, brain))) return 'yes';
  return brain.temper > PEACE.sly && brain.foe !== o && chances(b, o, brain) > 0.5 && rng.chance(PEACE.lie) ? 'lie' : 'no';
}

/** Whether somebody it should not shoot at is in the way of what it is going to shoot. */
export function inTheWay(sim: Sim, b: Bit, t: Bit | Bug): boolean {
  if (b.sign.word <= 0) return false; const far = gap(b, t), a = facing(b, t);
  return sim.bitsNear(b.x, b.y, far + 60).some((o) => o !== b && o !== t && !sim.sameTeam(o, b) && holdsBack(sim, b, o) && Math.abs(angleTo(a, facing(b, o))) < 0.2 + o.r / Math.max(o.r, gap(b, o)));
}

/** Looks for signs around and answers them, and makes its own. Before it decides whom to fight. */
export function mind(sim: Sim, b: Bit, brain: Brain) {
  const { manners } = brain, { trap } = manners;
  if (trap && (b.sign.up <= 0 || trap.who.gone || isHidden(trap.who) || gap(b, trap.who) > PEACE.reach)) manners.trap = null; else if (trap && sim.time >= trap.at && brain.foe !== trap.who) { brain.foe = trap.who; brain.foeFor = 6; }
  // An ally does what its boss does.
  if (b.boss && !b.traitor) return;
  const near = around(sim, b);
  for (const o of near) {
    if (o.sign.up <= 0) continue;
    const life = whose(o), last = manners.heard.get(life), { asked } = manners; if (last?.at === o.sign.at) continue;
    // It is the answer to its own.
    const mine = asked?.life === life && sim.time - asked.at < PEACE.up + 1;
    // Asking over and over does not change its mind.
    const deaf = !!last && sim.time - last.no < PEACE.deaf, said: Answer = deaf || manners.liars.has(life) ? 'no' : mine ? 'yes' : answer(sim, b, o, brain);
    manners.heard.set(life, { at: o.sign.at, answer: said, no: deaf ? last.no : said === 'no' ? sim.time : -99 });
    if (said === 'no') continue;
    settle(sim, b, o, said === 'yes' ? PEACE.calm * sim.rng.range(1, 2) : PEACE.trap); if (said === 'lie') manners.trap = { who: o, at: sim.time + PEACE.trap };
    if (b.sign.up <= 0) show(sim, b);
  }
  if (b.sign.wait <= 0 && near.length) ask(sim, b, brain, near);
}

/** The weak and the rich would rather not fight, and next to a bug with a weapon nobody needs another enemy. */
function ask(sim: Sim, b: Bit, brain: Brain, near: Bit[]) {
  const { manners, skill } = brain, bug = sim.bugsNear(b.x, b.y, PEACE.reach).some((m) => m.gun && m.drawn);
  for (const o of near) {
    const life = whose(o); if (atPeace(sim, b, o) || manners.liars.has(life) || manners.trap?.who === o || (brain.foe === o && !brain.fleeing)) continue;
    const want = (1 - brain.temper) * ((chances(b, o, brain) < PEACE.weak ? 1 : 0) + (b.tokens > PEACE.rich ? 1 : 0) + (bug ? 1 : 0)); if (!sim.rng.chance(want * PEACE.ask * skill.react)) continue;
    manners.asked = { life, at: sim.time }; show(sim, b); return;
  }
}
