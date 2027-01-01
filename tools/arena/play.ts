import { ARMOR_IDS, BASE_WEAPONS, BOT_LEVELS, BOT_LEVEL_IDS, FREE_ABILITIES, PATCH_IDS, Rng, Sim, TICK_RATE, traitsOf, WEAPON_IDS, WORLD_H, WORLD_W, ammoOf, armorPrice, foundOf, fullArmor, noBullets, priceOf, suppliesOut, suppliesPrice, type AbilityId, type ArmorId, type Bit, type BotLevel, type BotSkill, type PatchId, type Supplies, type TraitId, type WeaponId } from '@bitlets/shared';

/** What somebody starts each life with in the matches, instead of what bots usually do. */
export interface Kit { weapon: WeaponId | null; trait?: TraitId; armor: ArmorId | null; supplies: Supplies; tokens: number }
/** A weapon, perhaps with a trait: `raygun` or `raygun-long`. Null if it is neither. */
export function gunOf(text: string): { id: WeaponId; trait?: TraitId } | null {
  const [id, trait, more] = text.split('-'), w = WEAPON_IDS.find((o) => o === id), t = w && traitsOf(w).find((o) => o === trait); return !w || more !== undefined || (trait !== undefined && !t) ? null : { id: w, ...(t ? { trait: t } : {}) };
}
/** What comes after the level: `+rifle+light+2patch+60ammo+100tokens`, where `ammo` is for its weapon, or `+nothing`, which is a basic weapon and no more. Null if there is nothing. */
export function kitOf(spec: string): Kit | null {
  const [, ...parts] = spec.split('+'); if (!parts.length) return null; const kit: Kit = { weapon: null, armor: null, supplies: { patches: [], ammo: noBullets() }, tokens: 0 };
  for (const p of parts) {
    const gun = gunOf(p); if (gun) { kit.weapon = gun.id; if (gun.trait) kit.trait = gun.trait; continue; }
    const [, many, id] = /^(\d*)([a-z]+)$/.exec(p) ?? [], n = Number(many || 1), kind = kit.weapon && ammoOf(kit.weapon); if (id === 'nothing') continue;
    if (ARMOR_IDS.includes(id as ArmorId)) kit.armor = id as ArmorId; else if (PATCH_IDS.includes(id as PatchId)) kit.supplies.patches.push(...Array<PatchId>(n).fill(id as PatchId));
    else if (id === 'tokens') kit.tokens = n; else if (id === 'ammo' && kind) kit.supplies.ammo[kind] = n; else throw new Error(`"${p}" is not something to start with, such as rifle, rifle-long, light, 2patch, 60ammo after a weapon, 100tokens or nothing`);
  }
  return kit;
}
/** What it is worth, without the tokens. */
export const worthOf = ({ weapon, armor, supplies }: Kit) => (weapon ? priceOf(weapon) ?? 0 : 0) + (armor ? priceOf(armor)! : 0) + suppliesPrice(supplies);
/** What a bit takes home besides tokens, at what it is worth. */
const carried = (b: Bit) => { const w = foundOf(b); return (w && !w.given ? priceOf(w.id) ?? 0 : 0) + (b.armor ? armorPrice(b.armor.id, b.armor.points) : 0) + suppliesPrice(suppliesOut(b)); };

/** Somebody who takes part: a level, perhaps with something changed, such as `hard` or `hard:dodge=0,react=0.3`. What comes after a `+` is for `kitOf`. */
export function contestant(spec: string): BotSkill {
  const [level, changes] = spec.split('+')[0]!.split(':'), skill = { ...BOT_LEVELS[level as BotLevel] };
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
export interface Tally { minutes: number; kills: number; deaths: number; byBug: number; uploads: number; uploaded: number; earned: number; bigBugs: number; spent: number; stuck: number; /** What the things that it takes home are worth, besides the tokens that it got for the weapon. */ things: number; /** Lives that end in the first minute, and all of them. */ early: number; lives: number }
export const noTally = (): Tally => ({ minutes: 0, kills: 0, deaths: 0, byBug: 0, uploads: 0, uploaded: 0, earned: 0, bigBugs: 0, spent: 0, stuck: 0, things: 0, early: 0, lives: 0 });
export interface RoomResult { kind: 'room'; tallies: Record<string, Tally>; /** Milliseconds per step. */ load: number; weapons: Record<string, { seconds: number; kills: number; deaths: number }>; abilities: Record<string, { uses: number; kills: number }>; /** By the piece it wears. */ armor: Record<string, { seconds: number; kills: number; deaths: number }>; /** How many times the first one has deleted the second, as "first > second". */ between: Record<string, number> }

/** A whole match, with its bugs and its machines, in which as many bits play like each contestant. */
export function room(job: RoomJob): RoomResult {
  const tallies: Record<string, Tally> = Object.fromEntries(job.contestants.map((c) => [c, noTally()])), who = new Map<number, Tally>(), last = new Map<number, [number, number, number]>();
  const between: RoomResult['between'] = {}, named = new Map<number, string>(), weapons: RoomResult['weapons'] = {}, abilities: RoomResult['abilities'] = {}, armor: RoomResult['armor'] = {}, armorOf = (b: Bit) => (armor[b.armor?.id ?? 'none'] ??= { seconds: 0, kills: 0, deaths: 0 }), weaponOf = (b: Bit) => (weapons[b.weapon.id] ??= { seconds: 0, kills: 0, deaths: 0 });
  const sim = new Sim({
    seed: job.seed, events: {
      deleted: (b, by) => { const t = who.get(b.id)!; t.deaths++; t.lives++; if (b.life.seconds < 60) t.early++; weaponOf(b).deaths++; armorOf(b).deaths++; if (by?.kind === 'bug') t.byBug++; if (by?.kind === 'bit' && by.bit !== b) { who.get(by.bit.id)!.kills++; const pair = `${named.get(by.bit.id)} > ${named.get(b.id)}`; between[pair] = (between[pair] ?? 0) + 1; armorOf(by.bit).kills++; (weapons[by.weapon] ??= { seconds: 0, kills: 0, deaths: 0 }).kills++; const l = by.bit.lastAbility; if (l && sim.time - l.at < 3) (abilities[l.id] ??= { uses: 0, kills: 0 }).kills++; } },
      uploaded: (b, n) => { const t = who.get(b.id)!; t.uploads++; t.lives++; t.uploaded += n; t.things += carried(b) - b.life.sold; },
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
  sim.bits.forEach((b, i) => { const c = job.contestants[(i + job.seed) % job.contestants.length]!; b.brain!.skill = contestant(c); who.set(b.id, tallies[c]!); named.set(b.id, c); });
  // Those with something of their own start every life with it, the first one too.
  const kits = new Map(job.contestants.map((c) => [c, kitOf(c)])), place = sim.place.bind(sim);
  sim.place = (b, tokens, gear, base, more) => {
    const kit = kits.get(named.get(b.id)!); if (!kit) { place(b, tokens, gear, base, more); return; } const own = sim.rng.pick(['pistol', 'knife'] as const);
    b.weapon = { id: kit.weapon ?? own, skin: 'stock', ...(kit.trait ? { trait: kit.trait } : {}) }; place(b, kit.tokens, 0, { id: own, skin: 'stock' }, { armor: kit.armor && fullArmor(kit.armor), supplies: kit.supplies });
  };
  for (const b of sim.bits) if (kits.get(named.get(b.id)!)) sim.place(b, 0);
  const started = performance.now(), steps = job.minutes * 60 * TICK_RATE;
  for (let i = 0; i < steps; i++) { sim.step(STEP); sim.fx.length = 0; }
  const load = (performance.now() - started) / steps;
  for (const b of sim.bits) who.get(b.id)!.minutes += job.minutes;
  return { kind: 'room', tallies, load, weapons, abilities, armor, between };
}

export type Job = DuelJob | RoomJob;
export type Result = DuelResult | RoomResult;
export const run = (job: Job): Result => (job.kind === 'duel' ? duel(job) : room(job));
