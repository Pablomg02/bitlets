import { ABILITIES, ABILITY_IDS, AMMO_IDS, ARMOR_IDS, BUGS, PATCH_IDS, PET_IDS, SEEN_MK, TRAIT_IDS, VEHICLE_IDS, WEAPON_IDS, WARES, type BugId } from './content.ts';
import { backOf, isAiming, loadedOf } from './gun.ts';
import { packMarks, type Levels } from './mastery.ts';
import { angleTo } from './math.ts';
import { showsLine } from './sim/armed.ts';
import { packArmor } from './sim/armor.ts';
import { BUG_FLAG, FLAG, TICK_RATE, VIEW_RADIUS, type BitInfo, type BitRow, type BoxRow, type BugRow, type FriendRow, type FxEvent, type LootRow, type MarketRow, type MegaRow, type RoundRow, type Self, type SmokeRow, type Snapshot, type VehicleRow } from './protocol.ts';
import { uploadsLeft } from './sim/elimination.ts';
import { hunted } from './sim/given.ts';
import { fullHp } from './sim/kinds.ts';
import { sharesOf } from './sim/mega.ts';
import { packFinish } from './traits.ts';
import { inSmoke, isHidden } from './sim/patches.ts';
import type { Sim } from './sim/sim.ts';
import type { Attack, Bit, Box, Bug, Loot, PlacedFx, Smoke, Vehicle } from './sim/types.ts';

/** Of The Monolith, in the last column of its row, from one. */
export const ATTACKS: readonly Attack[] = ['slam', 'lane', 'rain'];
export const BUG_IDS = Object.keys(BUGS) as BugId[];
/** Angles grow for ever as things turn: here they always fit between -PI and PI. */
const cents = (a: number) => Math.round(angleTo(0, a) * 100), round2 = (n: number) => Math.round(n * 100) / 100;
const flagsOf = (b: Bit) =>
  (b.shield > 0 ? FLAG.shield : 0) | (isHidden(b) ? FLAG.cloak : 0) | (b.vest ? FLAG.vest : 0) | (b.overclock > 0 ? FLAG.overclock : 0) |
  (b.encrypt > 0 ? FLAG.encrypt : 0) | (b.firing ? FLAG.firing : 0) | (b.traitor ? FLAG.traitor : 0) | (b.dash > 0 ? FLAG.dash : 0) | (isAiming(b) && b.ride?.driver !== b ? FLAG.aiming : 0) | (b.repair > 0 ? FLAG.repair : 0) | (b.blades > 0 ? FLAG.blades : 0) | (b.frost > 0 ? FLAG.frost : 0) | (b.frozen > 0 ? FLAG.frozen : 0) | (b.sign.up > 0 ? FLAG.peace : 0);

/** What is told of a bit the first time that it is seen. `mine` is for its own player, who is told more if it hides. */
export const infoOf = (b: Bit, mine = false): BitInfo => ({ id: b.id, name: b.name, look: b.look, bot: b.bot, ...(b.brain ? { level: b.brain.level } : {}), ...(b.league ? { league: b.league } : {}), ...(b.levels && (mine || !b.levels.hides) ? shownOf(b.levels) : {}) });
/** Only what is not nothing: most bits are bots, and have none. */
const shownOf = (l: Levels) => { const marks = packMarks(l); return { ...(l.account > 1 ? { lv: l.account } : {}), ...(marks ? { marks } : {}) }; };
const bitRow = (b: Bit): BitRow => [
  b.id, Math.round(b.x), Math.round(b.y), cents(b.a), Math.max(0, Math.ceil(b.hp)), WEAPON_IDS.indexOf(b.weapon.id), packFinish(b.weapon), flagsOf(b), Math.floor(b.tokens),
  b.ride?.id ?? -1, b.boss?.id ?? -1, b.upload ? Math.ceil(b.upload.total - b.upload.done) : 0, packArmor(b.armor),
];
const bugRow = (m: Bug): BugRow => [m.id, BUG_IDS.indexOf(m.type), Math.round(m.x), Math.round(m.y), cents(m.a), Math.ceil((m.hp / (m.owner ? ABILITIES.helper.hp : fullHp(m))) * 1000), Math.round(Math.max(0, m.windup) * 100), (m.target || m.prey ? BUG_FLAG.chasing : 0) | (m.drawn ? BUG_FLAG.drawn : 0) | (m.whole ? BUG_FLAG.half : 0) | (showsLine(m) ? BUG_FLAG.aiming : 0), m.owner?.id ?? -1,
  m.gun ? WEAPON_IDS.indexOf(m.gun.weapon.id) : -1, m.gun ? packFinish(m.gun.weapon) : 0, m.worn ? packArmor(m.worn) : Math.floor(m.pile)];
/** What it is doing goes where others say what they carry. */
const megaRow = (m: Bug, attack: Attack | null): BugRow => { const row = bugRow(m); row[11] = attack ? ATTACKS.indexOf(attack) + 1 : 0; return row; };
const vehicleRow = (v: Vehicle): VehicleRow => [v.id, Math.round(v.x), Math.round(v.y), cents(v.a), Math.round(v.battery * 100), v.driver?.id ?? -1, v.passenger?.id ?? -1, VEHICLE_IDS.indexOf(v.kind)];
const lootRow = (l: Loot): LootRow => {
  const x = Math.round(l.x), y = Math.round(l.y);
  if (l.kind === 'token') return [l.id, 0, x, y, l.value, 0];
  if (l.kind === 'weapon') return [l.id, 1, x, y, WEAPON_IDS.indexOf(l.weapon.id), packFinish(l.weapon)];
  if (l.kind === 'armor') return [l.id, 5, x, y, ARMOR_IDS.indexOf(l.armor), Math.ceil(l.points)];
  if (l.kind === 'ammo') return [l.id, 4, x, y, AMMO_IDS.indexOf(l.ammo), l.value];
  if (l.kind === 'pet') return [l.id, 6, x, y, PET_IDS.indexOf(l.pet), 0];
  return l.kind === 'ability' ? [l.id, 2, x, y, ABILITY_IDS.indexOf(l.ability), 0] : [l.id, 3, x, y, PATCH_IDS.indexOf(l.patch), 0];
};

/** Effects that would tell where somebody is without being an attack that others have to see. */
const isQuiet = ({ e, of }: PlacedFx) => (e.k === 'puff' && of !== null) || e.k === 'ghost' || e.k === 'freeze' || e.k === 'hurt' || e.k === 'guard' || e.k === 'spark' || e.k === 'reload' || (e.k === 'ring' && !e.wide);
/** Whether it is about this bit or its team. Being close is not enough: two enemies may be in the same cloud. */
const concerns = (sim: Sim, { e, of }: PlacedFx, me: Bit) => ('o' in e && e.o === me.id) || ('v' in e && e.v === me.id) || of === me || (of !== null && sim.sameTeam(of, me));

/** The same vehicle for somebody who cannot see its passenger. */
const alone = (row: VehicleRow): VehicleRow => { const r: VehicleRow = [...row]; r[6] = -1; return r; };

export function selfOf(sim: Sim, b: Bit, candidates?: readonly Loot[]): Self {
  const back = backOf(b);
  // Keep the same object shape for all the common fields, even when players switch weapons.
  const self: Self = {
    x: round2(b.x), y: round2(b.y), vx: round2(b.vx), vy: round2(b.vy), kx: round2(b.kx), ky: round2(b.ky), hp: Math.max(0, Math.ceil(b.hp)), tokens: Math.floor(b.tokens + 0.001),
    weapon: b.weapon.id, skin: b.weapon.skin, abilities: b.abilities, cooldowns: [round2(b.cooldowns[0]), round2(b.cooldowns[1])], patches: b.patches, caught: b.caught, bombs: b.bombs, vest: b.vest, armor: b.armor && { id: b.armor.id, points: Math.ceil(b.armor.points) },
    vehicle: b.ride?.id ?? -1, upload: b.upload ? [round2(b.upload.done), b.upload.total] : null, order: b.order && { item: b.order.item, left: round2(Math.max(0, b.order.left)) },
    overclock: round2(Math.max(0, b.overclock)), encrypt: round2(Math.max(0, b.encrypt)), shield: round2(Math.max(0, b.shield)), cloak: round2(Math.max(0, b.cloak)), frost: round2(Math.max(0, b.frost)), frozen: round2(Math.max(0, b.frozen)),
    dash: b.dash > 0 ? [Math.round(b.dash * 1000) / 1000, Math.round(b.dashX * 1000) / 1000, Math.round(b.dashY * 1000) / 1000] : null, team: sim.allies(b).length,
    loaded: loadedOf(b.weapon), reload: Math.round(b.reload * 10000) / 10000, burst: b.burst, fireWait: Math.round(Math.max(b.fireWait, -1 / TICK_RATE) * 10000) / 10000, opening: b.opening?.id ?? 0, hunted: hunted(b), won: Math.floor((b.life.won ?? 0) + 0.001), back: back && { weapon: back.id, skin: back.skin, ...(back.trait ? { trait: back.trait } : {}), ...(back.mk ? { mk: back.mk } : {}), loaded: loadedOf(back) }, ammo: { ...b.ammo }, use: sim.hint(b, candidates),
  };
  if (b.weapon.trait) self.trait = b.weapon.trait;
  if (b.weapon.mk) self.mk = b.weapon.mk;
  return self;
}

/** wire.ts compares rows by id. Normally things are already in order, and the simulation keeps its own order either way. */
function ordered<T extends { id: number }>(list: T[]): T[] {
  for (let i = 1; i < list.length; i++) if (list[i - 1].id > list[i].id) return [...list].sort((a, b) => a.id - b.id);
  return list;
}

/** Only two updates a second carry all this. Rank ties keep the order of the simulation. */
function ranking(sim: Sim) {
  const order = sim.bits.filter((b) => !b.gone);
  const strong = order.filter((b) => !isHidden(b) && Math.max(b.weapon.mk ?? 0, backOf(b)?.mk ?? 0) >= SEEN_MK).map((b): [number, number, number] => [b.id, Math.round(b.x), Math.round(b.y)]);
  order.sort((a, b) => b.tokens - a.tokens);
  const top = order.slice(0, 5).map((b): [number, string, number, number, number] => {
    const hidden = isHidden(b); return [b.id, b.name, Math.floor(b.tokens), hidden ? -1 : Math.round(b.x), hidden ? -1 : Math.round(b.y)];
  });
  const m = sim.market, market: MarketRow | null = m && [m.at, m.open ? 1 : 0, Math.ceil(m.left), WARES.reduce((n, w, i) => n | (m.stock.includes(w) ? 1 << i : 0), 0), m.trait ? TRAIT_IDS.indexOf(m.trait) + 1 : 0];
  return { order, top, strong, market };
}

/**
 * One lens per broadcast, before advancing the simulation again. Pack a row only when someone can see it.
 * The next person looking at the same thing gets that row too, after their own visibility checks.
 */
export class Lens {
  private sim: Sim;
  private viewers = 0; private lootX?: number[]; private nearby?: Loot[];
  private bits: Bit[]; private bugs: Bug[]; private vehicles: Vehicle[]; private loot: Loot[]; private smokes: Smoke[]; private boxes: Box[];
  private bitRows: BitRow[] = []; private bugRows: BugRow[]; private vehicleRows: VehicleRow[] = []; private lootRows: LootRow[]; private smokeRows: SmokeRow[] = []; private boxRows: BoxRow[] = [];
  /** What happens inside smoke, and only those it is about can tell. */
  private quiet: Set<FxEvent> | null = null;
  private leaders: ReturnType<typeof ranking> | null = null;
  readonly fx: PlacedFx[];

  constructor(sim: Sim) {
    this.sim = sim; this.fx = sim.fx; sim.fx = [];
    this.bits = ordered(sim.bits); this.bugs = ordered(sim.bugs); this.vehicles = ordered(sim.vehicles); this.loot = ordered(sim.loot); this.smokes = ordered(sim.smokes); this.boxes = ordered(sim.boxes);
    this.bugRows = new Array(this.bugs.length); this.lootRows = new Array(this.loot.length);
    if (sim.smokes.length) this.quiet = new Set(this.fx.filter((f) => isQuiet(f) && inSmoke(sim, f)).map((f) => f.e));
  }

  private shares: Map<Bit, number> | null = null;
  /** Everybody knows where it is, however far. Once it has fallen, only whoever still has something there. */
  private mega(me: Bit): { mega?: MegaRow } {
    const m = this.sim.mega; if (!m || m.state === 'away') return {};
    const { x, y } = m.bug ?? m, row = (state: number, hp: number, mine: number): { mega: MegaRow } => ({ mega: [state, Math.round(x), Math.round(y), Math.ceil(m.left), hp, mine] });
    if (m.state === 'coming') return row(1, 1000, 0);
    if (m.bug) return row(2, Math.ceil((m.bug.hp / fullHp(m.bug)) * 1000), (this.shares ??= sharesOf(m)).get(me) ?? 0);
    if (!this.shares) {
      this.shares = new Map();
      for (const l of this.sim.loot) if (l.only) this.shares.set(l.only, (this.shares.get(l.only) ?? 0) + (l.kind === 'token' ? l.value : 0));
    }
    const mine = this.shares.get(me);
    return mine === undefined ? {} : row(3, 0, mine);
  }

  private round(watched: number, alive: number): { round?: RoundRow } {
    const o = this.sim.round; if (!o) return {};
    return { round: [Math.round(o.now.x), Math.round(o.now.y), Math.round(o.now.r), Math.round(o.to.x), Math.round(o.to.y), Math.round(o.to.r), Math.max(0, Math.round(o.left * 10)), o.moving ? 1 : 0, o.stage, alive, o.of, Math.ceil(uploadsLeft(this.sim)), watched, o.winner?.id ?? 0] };
  }

  /** `known` holds the bits whose name and look this player already has. */
  snapshot(me: Bit, at: { x: number; y: number }, n: number, ack: number, known: Set<number>, withTop: boolean, /** Who it follows, once it is out of an elimination. */ watched: Bit | null = null): Snapshot {
    const { sim } = this, { x, y } = at, inView = (a: number, b: number) => Math.abs(a - x) < VIEW_RADIUS && Math.abs(b - y) < VIEW_RADIUS;
    // Whoever is cloaked or inside smoke is not sent at all, nor what they drive or their helper.
    const shows = (b: Bit) => b === me || (b.cloak <= 0.15 && !b.fogged) || sim.sameTeam(b, me);
    const fresh: BitInfo[] = [], meet = (b: Bit) => { if (!known.has(b.id)) { known.add(b.id); fresh.push(infoOf(b, b === me)); } };
    const bits: BitRow[] = [], bugs: BugRow[] = [], vehicles: VehicleRow[] = [], loot: LootRow[] = [], smokes: SmokeRow[] = [], boxes: BoxRow[] = [], fx: FxEvent[] = [];
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i];
      if (!b.gone && (b === me || (inView(b.x, b.y) && shows(b)))) { bits.push(this.bitRows[i] ??= bitRow(b)); meet(b); }
    }
    if (watched && !watched.gone) meet(watched);
    const leaders = withTop ? (this.leaders ??= ranking(sim)) : null;
    if (leaders) for (let i = 0; i < leaders.top.length; i++) meet(leaders.order[i]);
    // A friend is on the map wherever they are, also while they wait to come back.
    const friends: FriendRow[] = [];
    if (me.crew) for (const b of sim.bits) if (b !== me && b.crew === me.crew) {
      meet(b); friends.push([b.id, b.name, Math.round(b.x), Math.round(b.y), b.gone ? 0 : Math.max(1, Math.ceil(b.hp))]);
    }
    for (let i = 0; i < this.bugs.length; i++) {
      const m = this.bugs[i]; if (m.gone || !inView(m.x, m.y) || (m.owner && !shows(m.owner))) continue;
      bugs.push(this.bugRows[i] ??= m === sim.mega?.bug ? megaRow(m, sim.mega.attack) : bugRow(m));
    }
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i]; if (!inView(v.x, v.y) || (v.driver && !shows(v.driver))) continue;
      const row = this.vehicleRows[i] ??= vehicleRow(v); vehicles.push(v.passenger && !shows(v.passenger) ? alone(row) : row);
    }
    // Most drops are too far away on x alone. Read that column once when many people share a long list.
    if (++this.viewers === 6 && this.loot.length >= 64) this.lootX = this.loot.map((l) => l.x);
    // Everything within reach is in the player's own view. If sorting changed the order of ties, let the simulation search as usual.
    const candidates = at === me && !me.gone && this.loot === sim.loot && this.loot.length ? (this.nearby ??= []) : undefined;
    let count = 0;
    for (let i = 0; i < this.loot.length; i++) {
      const l = this.loot[i];
      if (Math.abs((this.lootX ? this.lootX[i] : l.x) - x) < VIEW_RADIUS && Math.abs(l.y - y) < VIEW_RADIUS && (!l.only || l.only === me)) {
        loot.push(this.lootRows[i] ??= lootRow(l)); if (candidates) candidates[count++] = l;
      }
    }
    // The hint keeps only an id. The next viewer can use the same space, even with fewer drops in sight.
    if (candidates) candidates.length = count;
    for (let i = 0; i < this.smokes.length; i++) {
      const s = this.smokes[i]; if (inView(s.x, s.y)) smokes.push(this.smokeRows[i] ??= [s.id, Math.round(s.x), Math.round(s.y), Math.ceil(s.left * 10)]);
    }
    for (let i = 0; i < this.boxes.length; i++) {
      const o = this.boxes[i]; if (!o.gone && inView(o.x, o.y)) boxes.push(this.boxRows[i] ??= [o.id, Math.round(o.x), Math.round(o.y), o.open ? 2 : o.by ? 1 : 0]);
    }
    for (const f of this.fx) if (inView(f.x, f.y) && (!this.quiet?.has(f.e) || concerns(sim, f, me))) fx.push(f.e);
    return {
      t: 's', n, ack, day: Math.round(sim.day * 1000) / 1000, me: me.gone ? null : selfOf(sim, me, candidates),
      bits, bugs, vehicles, loot, smokes, boxes, fx, ...(fresh.length ? { info: fresh } : {}),
      ...(leaders ? { top: leaders.top, strong: leaders.strong, rank: leaders.order.indexOf(me) + 1, ...this.mega(me), ...(leaders.market ? { market: leaders.market } : {}), ...this.round(watched?.id ?? 0, leaders.order.length) } : {}),
      ...(friends.length ? { friends } : {}),
    };
  }
}
