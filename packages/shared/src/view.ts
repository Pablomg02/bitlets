import { ABILITIES, ABILITY_IDS, AMMO_IDS, ARMOR_IDS, BUGS, PATCH_IDS, SEEN_MK, TRAIT_IDS, VEHICLE_IDS, WEAPON_IDS, WARES, type BugId } from './content.ts';
import { backOf, isAiming, loadedOf } from './gun.ts';
import { packMarks, type Levels } from './mastery.ts';
import { angleTo } from './math.ts';
import { showsLine } from './sim/armed.ts';
import { packArmor } from './sim/armor.ts';
import { BUG_FLAG, FLAG, TICK_RATE, VIEW_RADIUS, type BitInfo, type BitRow, type BoxRow, type BugRow, type FriendRow, type FxEvent, type LootRow, type MarketRow, type MegaRow, type RoundRow, type Self, type SmokeRow, type Snapshot, type VehicleRow } from './protocol.ts';
import { aliveIn, uploadsLeft } from './sim/elimination.ts';
import { hunted } from './sim/given.ts';
import { fullHp } from './sim/kinds.ts';
import { sharesOf } from './sim/mega.ts';
import { packFinish } from './traits.ts';
import { inSmoke, isHidden } from './sim/patches.ts';
import type { Sim } from './sim/sim.ts';
import type { Attack, Bit, Bug, Loot, PlacedFx, Vehicle } from './sim/types.ts';

/** Of The Monolith, in the last column of its row, from one. */
export const ATTACKS: readonly Attack[] = ['slam', 'lane', 'rain'];
export const BUG_IDS = Object.keys(BUGS) as BugId[];
/** Angles grow for ever as things turn: here they always fit between -PI and PI. */
const cents = (a: number) => Math.round(angleTo(0, a) * 100), round2 = (n: number) => Math.round(n * 100) / 100;
const flagsOf = (b: Bit) =>
  (b.shield > 0 ? FLAG.shield : 0) | (isHidden(b) ? FLAG.cloak : 0) | (b.vest ? FLAG.vest : 0) | (b.overclock > 0 ? FLAG.overclock : 0) |
  (b.encrypt > 0 ? FLAG.encrypt : 0) | (b.firing ? FLAG.firing : 0) | (b.traitor ? FLAG.traitor : 0) | (b.dash > 0 ? FLAG.dash : 0) | (isAiming(b) && b.ride?.driver !== b ? FLAG.aiming : 0) | (b.repair > 0 ? FLAG.repair : 0) | (b.blades > 0 ? FLAG.blades : 0) | (b.frost > 0 ? FLAG.frost : 0) | (b.frozen > 0 ? FLAG.frozen : 0) | (b.sign.up > 0 ? FLAG.peace : 0);

const infoOf = (b: Bit): BitInfo => ({ id: b.id, name: b.name, look: b.look, bot: b.bot, ...(b.brain ? { level: b.brain.level } : {}), ...(b.league ? { league: b.league } : {}), ...(b.levels ? shownOf(b.levels) : {}) });
/** Only what is not nothing: most bits are bots, and have none. */
const shownOf = (l: Levels) => { const marks = packMarks(l); return { ...(l.account > 1 ? { lv: l.account } : {}), ...(marks ? { marks } : {}) }; };
const bitRow = (b: Bit): BitRow => [
  b.id, Math.round(b.x), Math.round(b.y), cents(b.a), Math.max(0, Math.ceil(b.hp)), WEAPON_IDS.indexOf(b.weapon.id), packFinish(b.weapon), flagsOf(b), Math.floor(b.tokens),
  b.ride?.id ?? -1, b.boss?.id ?? -1, b.upload ? Math.ceil(b.upload.total - b.upload.done) : 0, packArmor(b.armor),
];
const bugRow = (m: Bug): BugRow => [m.id, BUG_IDS.indexOf(m.type), Math.round(m.x), Math.round(m.y), cents(m.a), Math.ceil((m.hp / (m.owner ? ABILITIES.helper.hp : fullHp(m))) * 1000), Math.round(Math.max(0, m.windup) * 100), (m.target || m.prey ? BUG_FLAG.chasing : 0) | (m.drawn ? BUG_FLAG.drawn : 0) | (m.whole ? BUG_FLAG.half : 0) | (showsLine(m) ? BUG_FLAG.aiming : 0), m.owner?.id ?? -1,
  m.gun ? WEAPON_IDS.indexOf(m.gun.weapon.id) : -1, m.gun ? packFinish(m.gun.weapon) : 0, m.worn ? packArmor(m.worn) : Math.floor(m.pile)];
/** What it is doing goes where others say what they carry. */
const megaRow = (m: Bug, attack: Attack | null): BugRow => { const row: BugRow = [...bugRow(m)]; row[11] = attack ? ATTACKS.indexOf(attack) + 1 : 0; return row; };
const vehicleRow = (v: Vehicle): VehicleRow => [v.id, Math.round(v.x), Math.round(v.y), cents(v.a), Math.round(v.battery * 100), v.driver?.id ?? -1, v.passenger?.id ?? -1, VEHICLE_IDS.indexOf(v.kind)];
const lootRow = (l: Loot): LootRow => {
  const x = Math.round(l.x), y = Math.round(l.y);
  if (l.kind === 'token') return [l.id, 0, x, y, l.value, 0];
  if (l.kind === 'weapon') return [l.id, 1, x, y, WEAPON_IDS.indexOf(l.weapon.id), packFinish(l.weapon)];
  if (l.kind === 'armor') return [l.id, 5, x, y, ARMOR_IDS.indexOf(l.armor), Math.ceil(l.points)];
  if (l.kind === 'ammo') return [l.id, 4, x, y, AMMO_IDS.indexOf(l.ammo), l.value];
  return l.kind === 'ability' ? [l.id, 2, x, y, ABILITY_IDS.indexOf(l.ability), 0] : [l.id, 3, x, y, PATCH_IDS.indexOf(l.patch), 0];
};

/** Effects that would tell where somebody is without being an attack that others have to see. */
const isQuiet = ({ e, of }: PlacedFx) => (e.k === 'puff' && of !== null) || e.k === 'ghost' || e.k === 'freeze' || e.k === 'hurt' || e.k === 'guard' || e.k === 'spark' || e.k === 'reload' || (e.k === 'ring' && !e.wide);
/** Whether it is about this bit or its team. Being close is not enough: two enemies may be in the same cloud. */
const concerns = (sim: Sim, { e, of }: PlacedFx, me: Bit) => ('o' in e && e.o === me.id) || ('v' in e && e.v === me.id) || of === me || (of !== null && sim.sameTeam(of, me));

/** The same vehicle for somebody who cannot see its passenger. */
const alone = (row: VehicleRow): VehicleRow => { const r: VehicleRow = [...row]; r[6] = -1; return r; };

export function selfOf(sim: Sim, b: Bit): Self {
  const back = backOf(b);
  return {
    x: round2(b.x), y: round2(b.y), vx: round2(b.vx), vy: round2(b.vy), kx: round2(b.kx), ky: round2(b.ky), hp: Math.max(0, Math.ceil(b.hp)), tokens: Math.floor(b.tokens + 0.001),
    weapon: b.weapon.id, skin: b.weapon.skin, ...(b.weapon.trait ? { trait: b.weapon.trait } : {}), ...(b.weapon.mk ? { mk: b.weapon.mk } : {}), abilities: b.abilities, cooldowns: [round2(b.cooldowns[0]), round2(b.cooldowns[1])], patches: b.patches, bombs: b.bombs, vest: b.vest, armor: b.armor && { id: b.armor.id, points: Math.ceil(b.armor.points) },
    vehicle: b.ride?.id ?? -1, upload: b.upload ? [round2(b.upload.done), b.upload.total] : null, order: b.order && { item: b.order.item, left: round2(Math.max(0, b.order.left)) },
    overclock: round2(Math.max(0, b.overclock)), encrypt: round2(Math.max(0, b.encrypt)), shield: round2(Math.max(0, b.shield)), cloak: round2(Math.max(0, b.cloak)), frost: round2(Math.max(0, b.frost)), frozen: round2(Math.max(0, b.frozen)),
    dash: b.dash > 0 ? [Math.round(b.dash * 1000) / 1000, Math.round(b.dashX * 1000) / 1000, Math.round(b.dashY * 1000) / 1000] : null, team: sim.allies(b).length,
    loaded: loadedOf(b.weapon), reload: Math.round(b.reload * 10000) / 10000, burst: b.burst, fireWait: Math.round(Math.max(b.fireWait, -1 / TICK_RATE) * 10000) / 10000, opening: b.opening?.id ?? 0, hunted: hunted(b), won: Math.floor((b.life.won ?? 0) + 0.001), back: back && { weapon: back.id, skin: back.skin, ...(back.trait ? { trait: back.trait } : {}), ...(back.mk ? { mk: back.mk } : {}), loaded: loadedOf(back) }, ammo: { ...b.ammo }, use: sim.hint(b),
  };
}

/** Builds what each player can see. Rows are made once per snapshot and shared between everybody who sees them. */
export class Lens {
  private sim: Sim;
  private bits: { b: Bit; row: BitRow }[];
  private bugs: { x: number; y: number; row: BugRow; /** For helpers, who they help. */ owner: Bit | null }[]; private vehicles: { x: number; y: number; row: VehicleRow; driver: Bit | null; passenger: Bit | null }[]; private loot: { x: number; y: number; row: LootRow; only: Bit | undefined }[]; private smokes: { x: number; y: number; row: SmokeRow }[]; private boxes: { x: number; y: number; row: BoxRow }[];
  /** What happens inside smoke, and only those it is about can tell. */
  private quiet: Set<FxEvent>;
  private top: [number, string, number, number, number][];
  private strong: [number, number, number][];
  private order: Bit[];
  readonly fx: PlacedFx[];

  constructor(sim: Sim) {
    this.sim = sim; this.fx = sim.fx; sim.fx = [];
    const on = sim.bits.filter((b) => !b.gone);
    // In order of id, which wire.ts relies on. They already are, so it costs nothing.
    const sorted = <T extends { id: number }>(list: T[]) => [...list].sort((a, b) => a.id - b.id);
    const rows = <T extends { id: number; x: number; y: number }, R>(list: T[], row: (e: T) => R) => sorted(list).map((e) => ({ x: e.x, y: e.y, row: row(e) }));
    this.bits = sorted(on).map((b) => ({ b, row: bitRow(b) }));
    this.bugs = sorted(sim.bugs.filter((m) => !m.gone)).map((m) => ({ x: m.x, y: m.y, row: m === sim.mega?.bug ? megaRow(m, sim.mega.attack) : bugRow(m), owner: m.owner })); this.vehicles = sorted(sim.vehicles).map((v) => ({ x: v.x, y: v.y, row: vehicleRow(v), driver: v.driver, passenger: v.passenger })); this.loot = sorted(sim.loot).map((l) => ({ x: l.x, y: l.y, row: lootRow(l), only: l.only })); this.smokes = rows(sim.smokes, (s): SmokeRow => [s.id, Math.round(s.x), Math.round(s.y), Math.ceil(s.left * 10)]);
    this.boxes = rows(sim.boxes.filter((o) => !o.gone), (o): BoxRow => [o.id, Math.round(o.x), Math.round(o.y), o.open ? 2 : o.by ? 1 : 0]);
    this.quiet = new Set(sim.smokes.length ? this.fx.filter((f) => isQuiet(f) && inSmoke(sim, f)).map((f) => f.e) : []);
    this.strong = on.filter((b) => !isHidden(b) && Math.max(b.weapon.mk ?? 0, backOf(b)?.mk ?? 0) >= SEEN_MK).map((b) => [b.id, Math.round(b.x), Math.round(b.y)]);
    this.order = on.sort((a, b) => b.tokens - a.tokens);
    this.top = this.order.slice(0, 5).map((b) => [b.id, b.name, Math.floor(b.tokens), ...(isHidden(b) ? [-1, -1] as const : [Math.round(b.x), Math.round(b.y)] as const)]);
  }

  private shares: Map<Bit, number> | null = null;
  /** Everybody knows where it is, however far. Once it has fallen, only whoever still has something there. */
  private mega(me: Bit): { mega?: MegaRow } {
    const m = this.sim.mega; if (!m || m.state === 'away') return {};
    const { x, y } = m.bug ?? m, row = (state: number, hp: number, mine: number): { mega: MegaRow } => ({ mega: [state, Math.round(x), Math.round(y), Math.ceil(m.left), hp, mine] });
    if (m.state === 'coming') return row(1, 1000, 0);
    if (m.bug) return row(2, Math.ceil((m.bug.hp / fullHp(m.bug)) * 1000), (this.shares ??= sharesOf(m)).get(me) ?? 0);
    const mine = this.sim.loot.filter((l) => l.only === me); return mine.length ? row(3, 0, mine.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0)) : {};
  }

  /** Everybody knows where it is and what is left. */
  private market(): { market?: MarketRow } { const m = this.sim.market; return m ? { market: [m.at, m.open ? 1 : 0, Math.ceil(m.left), WARES.reduce((n, w, i) => n | (m.stock.includes(w) ? 1 << i : 0), 0), m.trait ? TRAIT_IDS.indexOf(m.trait) + 1 : 0] } : {}; }

  private round(watched: number): { round?: RoundRow } {
    const o = this.sim.round; if (!o) return {}; const ring = (c: { x: number; y: number; r: number }) => [Math.round(c.x), Math.round(c.y), Math.round(c.r)] as const;
    return { round: [...ring(o.now), ...ring(o.to), Math.max(0, Math.round(o.left * 10)), o.moving ? 1 : 0, o.stage, aliveIn(this.sim).length, o.of, Math.ceil(uploadsLeft(this.sim)), watched, o.winner?.id ?? 0] };
  }

  /** `known` holds the bits whose name and look this player already has. */
  snapshot(me: Bit, at: { x: number; y: number }, n: number, ack: number, known: Set<number>, withTop: boolean, /** Who it follows, once it is out of an elimination. */ watched: Bit | null = null): Snapshot {
    const { sim } = this, inView = (e: { x: number; y: number }) => Math.abs(e.x - at.x) < VIEW_RADIUS && Math.abs(e.y - at.y) < VIEW_RADIUS;
    // Whoever is cloaked or inside smoke is not sent at all, so a modified client cannot reveal it. Nor is what it drives, nor its helper, which is always close.
    const shows = (b: Bit) => b === me || (b.cloak <= 0.15 && !b.fogged) || sim.sameTeam(b, me), seen = this.bits.filter(({ b }) => b === me || (inView(b) && shows(b)));
    const fresh: BitInfo[] = [], meet = (b: Bit) => { if (!known.has(b.id)) { known.add(b.id); fresh.push(infoOf(b)); } };
    for (const { b } of seen) meet(b);
    if (watched && !watched.gone) meet(watched);
    if (withTop) for (const b of this.order.slice(0, this.top.length)) meet(b);
    // A friend is on the map wherever they are, also while they wait to come back.
    const friends = me.crew ? sim.bits.filter((b) => b !== me && b.crew === me.crew) : []; for (const b of friends) meet(b);
    const visible = <R>(list: { x: number; y: number; row: R }[]) => list.filter(inView).map((e) => e.row);
    return {
      t: 's', n, ack, day: Math.round(sim.day * 1000) / 1000, me: me.gone ? null : selfOf(sim, me), ...(fresh.length ? { info: fresh } : {}),
      bits: seen.map((s) => s.row), bugs: visible(this.bugs.filter((m) => !m.owner || shows(m.owner))), vehicles: this.vehicles.filter((v) => inView(v) && (!v.driver || shows(v.driver))).map(({ row, passenger }) => (passenger && !shows(passenger) ? alone(row) : row)), loot: visible(this.loot.filter((l) => !l.only || l.only === me)), smokes: visible(this.smokes), boxes: visible(this.boxes), fx: this.fx.filter((f) => inView(f) && (!this.quiet.has(f.e) || concerns(sim, f, me))).map((f) => f.e),
      ...(withTop ? { top: this.top, strong: this.strong, rank: this.order.indexOf(me) + 1, ...this.mega(me), ...this.market(), ...this.round(watched?.id ?? 0) } : {}),
      ...(friends.length ? { friends: friends.map((b): FriendRow => [b.id, b.name, Math.round(b.x), Math.round(b.y), b.gone ? 0 : Math.max(1, Math.ceil(b.hp))]) } : {}),
    };
  }
}
