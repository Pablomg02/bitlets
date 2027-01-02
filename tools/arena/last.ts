import { ELIMINATION, LONGEST, Sim, TICK_RATE, fullArmor, prizeFor, reachedIn, type Bit, type BotLevel } from '@bitlets/shared';
import { kitOf } from './kit.ts';

/** How each bit of an elimination ends. `place` is null for whoever uploads before. */
export interface Ended { who: string; level: BotLevel; place: number | null; at: number; won: number; home: number; prize: number; kills: number; by: 'bit' | 'bug' | 'edge' | 'won' | 'uploaded' }
export interface LastJob { kind: 'last'; seed: number; /** What some start with, as in `kitOf`, and how many. */ kit: string | null; some: number }
export interface LastResult { kind: 'last'; ended: Ended[]; /** How many are left at the start of each minute. */ left: number[]; seconds: number }

/** A whole elimination with bots only. */
export function last(job: LastJob): LastResult {
  const ended: Ended[] = [], who = new Map<Bit, string>(), left: number[] = [], kit = job.kit ? kitOf(job.kit) : null;
  const end = (b: Bit, by: Ended['by'], home: number) => { const won = reachedIn(b.life), place = b.life.round?.place ?? null; ended.push({ who: who.get(b)!, level: b.brain!.level, place, at: sim.time, won, home, prize: place ? prizeFor(place, won) : 0, kills: b.life.kills, by }); };
  const sim = new Sim({ seed: job.seed, mode: 'elimination', events: {
    deleted: (b, by) => end(b, by?.kind === 'bit' ? 'bit' : by?.kind === 'bug' ? 'bug' : 'edge', b.life.round?.home ?? 0), uploaded: (b, n) => end(b, b.life.round?.place ? 'won' : 'uploaded', n),
  } });
  sim.fillWithBots(ELIMINATION.size);
  sim.bits.forEach((b, i) => {
    const has = !!kit && (i * 7 + job.seed) % ELIMINATION.size < job.some; who.set(b, has ? job.kit! : 'nothing'); if (!has) return;
    const own = b.weapon; b.weapon = kit.weapon ? { id: kit.weapon, skin: 'stock', ...(kit.trait ? { trait: kit.trait } : {}) } : b.weapon; sim.place(b, kit.tokens, 0, own, { armor: kit.armor && fullArmor(kit.armor), supplies: kit.supplies });
  });
  sim.begin();
  for (let i = 0; i < (LONGEST + 60) * TICK_RATE && !sim.round!.over; i++) { if (i % (60 * TICK_RATE) === 0) left.push(sim.bits.filter((b) => !b.gone).length); sim.step(1 / TICK_RATE); sim.fx.length = 0; }
  return { kind: 'last', ended, left, seconds: sim.time };
}
