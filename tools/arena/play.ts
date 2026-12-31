import { BASE_WEAPONS, BOT_LEVELS, BOT_LEVEL_IDS, FREE_ABILITIES, Rng, Sim, TICK_RATE, WORLD_H, WORLD_W, type AbilityId, type Bit, type BotLevel, type BotSkill, type WeaponId } from '@bitlets/shared';

/** Somebody who takes part: a level, perhaps with something changed, such as `hard` or `hard:dodge=0,react=0.3`. */
export function contestant(spec: string): BotSkill {
  const [level, changes] = spec.split(':'), skill = { ...BOT_LEVELS[level as BotLevel] };
  if (!BOT_LEVEL_IDS.includes(level as BotLevel)) throw new Error(`There is no level called "${level}". There are ${BOT_LEVEL_IDS.join(', ')}`);
  for (const c of changes ? changes.split(',') : []) {
    const [k, v] = c.split('='); if (!Object.hasOwn(skill, k!) || !v || !Number.isFinite(Number(v))) throw new Error(`"${c}" is not a change such as react=0.3. What can be changed is ${Object.keys(skill).join(', ')}`);
    skill[k as keyof BotSkill] = Number(v);
  }
  return skill;
}

const STEP = 1 / TICK_RATE;
export interface DuelJob { kind: 'duel'; seed: number; a: string; b: string; /** One for both, or two that they take in turns. Any basic one if there are none. */ weapons?: WeaponId[] }
/** Who is left standing, `a` or `b`, or nobody. Both have the same abilities. `weapon` is what `a` carries. */
export interface DuelResult { kind: 'duel'; a: string; b: string; weapon: WeaponId; abilities: [AbilityId, AbilityId]; winner: 'a' | 'b' | null; hp: number }
export const DUEL_SECONDS = 60;

export function duel(job: DuelJob): DuelResult {
  const rng = new Rng(job.seed), own = rng.pick(BASE_WEAPONS), swap = (job.seed >> 1) & 1, weapon = job.weapons ? job.weapons[swap % job.weapons.length]! : own, other = job.weapons ? job.weapons[(1 - swap) % job.weapons.length]! : own, first = rng.pick(FREE_ABILITIES), abilities: [AbilityId, AbilityId] = [first, rng.pick(FREE_ABILITIES.filter((x) => x !== first))];
  let winner: 'a' | 'b' | null = null;
  const sim = new Sim({ seed: job.seed, bugs: false }); sim.vehicles = [];
  const put = (spec: string, id: WeaponId) => { const b = sim.spawn({ name: spec, bot: 'normal', weapon: { id, skin: 'stock' }, abilities: [...abilities] }); b.brain!.skill = contestant(spec); b.shield = 0; return b; };
  // Odd seeds change who goes first, because each step moves one before the other.
  const odd = job.seed % 2 === 1, one = odd ? put(job.b, other) : put(job.a, weapon), two = odd ? put(job.a, weapon) : put(job.b, other), a = odd ? two : one, b = odd ? one : two;
  for (;;) {
    const x = rng.range(300, WORLD_W - 300), y = rng.range(300, WORLD_H - 300), t = rng.range(0, Math.PI * 2), d = rng.range(220, 420), p = { x: x + Math.cos(t) * d, y: y + Math.sin(t) * d };
    if (!sim.world.free(x, y, 40) || !sim.world.free(p.x, p.y, 40) || !sim.world.sees({ x, y }, p)) continue;
    Object.assign(a, { x, y }); Object.assign(b, p); break;
  }
  sim.events.deleted = (dead) => { winner ??= dead === a ? 'b' : 'a'; };
  // Whoever gets away has only gained time to recover: they look for each other again.
  const meet = () => { for (const [me, foe] of [[a, b], [b, a]] as const) if (!me.brain!.foe && foe.cloak <= 0) { me.brain!.foe = foe; me.brain!.foeFor = 6; } };
  for (let i = 0; i < DUEL_SECONDS * TICK_RATE && !winner; i++) { if (i % TICK_RATE === 0) meet(); sim.step(STEP); }
  return { kind: 'duel', a: job.a, b: job.b, weapon, abilities, winner, hp: winner ? (winner === 'a' ? a : b).hp : 0 };
}

export interface RoomJob { kind: 'room'; seed: number; minutes: number; size: number; contestants: string[] }
export interface Tally { minutes: number; kills: number; deaths: number; byBug: number; uploads: number; uploaded: number; earned: number; bigBugs: number; spent: number; stuck: number }
export const noTally = (): Tally => ({ minutes: 0, kills: 0, deaths: 0, byBug: 0, uploads: 0, uploaded: 0, earned: 0, bigBugs: 0, spent: 0, stuck: 0 });
export interface RoomResult { kind: 'room'; tallies: Record<string, Tally>; /** Milliseconds per step. */ load: number; weapons: Record<string, { seconds: number; kills: number; deaths: number }>; abilities: Record<string, { uses: number; kills: number }>; /** By the piece it wears. */ armor: Record<string, { seconds: number; kills: number; deaths: number }> }

/** A whole match, with its bugs and its machines, in which as many bits play like each contestant. */
export function room(job: RoomJob): RoomResult {
  const tallies: Record<string, Tally> = Object.fromEntries(job.contestants.map((c) => [c, noTally()])), who = new Map<number, Tally>(), last = new Map<number, [number, number, number]>();
  const weapons: RoomResult['weapons'] = {}, abilities: RoomResult['abilities'] = {}, armor: RoomResult['armor'] = {}, armorOf = (b: Bit) => (armor[b.armor?.id ?? 'none'] ??= { seconds: 0, kills: 0, deaths: 0 }), weaponOf = (b: Bit) => (weapons[b.weapon.id] ??= { seconds: 0, kills: 0, deaths: 0 });
  const sim = new Sim({
    seed: job.seed, events: {
      deleted: (b, by) => { const t = who.get(b.id)!; t.deaths++; weaponOf(b).deaths++; armorOf(b).deaths++; if (by?.kind === 'bug') t.byBug++; if (by?.kind === 'bit' && by.bit !== b) { who.get(by.bit.id)!.kills++; armorOf(by.bit).kills++; (weapons[by.weapon] ??= { seconds: 0, kills: 0, deaths: 0 }).kills++; const l = by.bit.lastAbility; if (l && sim.time - l.at < 3) (abilities[l.id] ??= { uses: 0, kills: 0 }).kills++; } },
      uploaded: (b, n) => { const t = who.get(b.id)!; t.uploads++; t.uploaded += n; },
      bought: (b, _i, price) => { who.get(b.id)!.spent += price; },
      ability: (_b, id) => { (abilities[id] ??= { uses: 0, kills: 0 }).uses++; },
      notice: (b, code) => { if (code === 'big_bug') who.get(b.id)!.bigBugs++; },
      sample: (b) => {
        weaponOf(b).seconds++; armorOf(b).seconds++; const p = last.get(b.id), t = who.get(b.id)!, wants = Math.hypot(b.mx, b.my) > 0.3;
        if (p && wants && Math.hypot(b.x - p[0], b.y - p[1]) < 25 && p[2] > 0) t.stuck++;
        last.set(b.id, [b.x, b.y, wants ? 1 : 0]);
      },
    },
  });
  sim.fillWithBots(job.size, true);
  // Which bit gets which does not depend on how they were made.
  sim.bits.forEach((b, i) => { const c = job.contestants[(i + job.seed) % job.contestants.length]!; b.brain!.skill = contestant(c); who.set(b.id, tallies[c]!); });
  const started = performance.now(), steps = job.minutes * 60 * TICK_RATE;
  for (let i = 0; i < steps; i++) { sim.step(STEP); sim.fx.length = 0; }
  const load = (performance.now() - started) / steps;
  for (const b of sim.bits) who.get(b.id)!.minutes += job.minutes;
  return { kind: 'room', tallies, load, weapons, abilities, armor };
}

export type Job = DuelJob | RoomJob;
export type Result = DuelResult | RoomResult;
export const run = (job: Job): Result => (job.kind === 'duel' ? duel(job) : room(job));
