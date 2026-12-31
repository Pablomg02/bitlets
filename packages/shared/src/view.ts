import { ABILITIES, ABILITY_IDS, AMMO_IDS, ARMOR_IDS, BUGS, PATCH_IDS, VEHICLE_IDS, WEAPON_IDS, WEAPON_SKINS, type BugId } from './content.ts';
import { backOf, isAiming, loadedOf } from './gun.ts';
import { angleTo } from './math.ts';
import { showsLine } from './sim/armed.ts';
import { packArmor } from './sim/armor.ts';
import { BUG_FLAG, FLAG, TICK_RATE, VIEW_RADIUS, type BitInfo, type BitRow, type BugRow, type FxEvent, type LootRow, type Self, type Snapshot, type VehicleRow } from './protocol.ts';
import type { Sim } from './sim/sim.ts';
import type { Bit, Bug, Loot, Vehicle } from './sim/types.ts';

export const BUG_IDS = Object.keys(BUGS) as BugId[];
/** Angles grow for ever as things turn: here they always fit between -PI and PI. */
const cents = (a: number) => Math.round(angleTo(0, a) * 100), round2 = (n: number) => Math.round(n * 100) / 100;
const flagsOf = (b: Bit) =>
  (b.shield > 0 ? FLAG.shield : 0) | (b.cloak > 0 ? FLAG.cloak : 0) | (b.vest ? FLAG.vest : 0) | (b.overclock > 0 ? FLAG.overclock : 0) |
  (b.encrypt > 0 ? FLAG.encrypt : 0) | (b.firing ? FLAG.firing : 0) | (b.traitor ? FLAG.traitor : 0) | (b.dash > 0 ? FLAG.dash : 0) | (isAiming(b) && b.ride?.driver !== b ? FLAG.aiming : 0) | (b.repair > 0 ? FLAG.repair : 0) | (b.blades > 0 ? FLAG.blades : 0);

const infoOf = (b: Bit): BitInfo => ({ id: b.id, name: b.name, look: b.look, bot: b.bot, ...(b.brain ? { level: b.brain.level } : {}) });
const bitRow = (b: Bit): BitRow => [
  b.id, Math.round(b.x), Math.round(b.y), cents(b.a), Math.max(0, Math.ceil(b.hp)), WEAPON_IDS.indexOf(b.weapon.id), WEAPON_SKINS.indexOf(b.weapon.skin), flagsOf(b), Math.floor(b.tokens),
  b.ride?.id ?? -1, b.boss?.id ?? -1, b.upload ? Math.ceil(b.upload.total - b.upload.done) : 0, packArmor(b.armor),
];
const bugRow = (m: Bug): BugRow => [m.id, BUG_IDS.indexOf(m.type), Math.round(m.x), Math.round(m.y), cents(m.a), Math.ceil((m.hp / (m.owner ? ABILITIES.helper.hp : BUGS[m.type].hp)) * 1000), Math.round(Math.max(0, m.windup) * 100), (m.target || m.prey ? BUG_FLAG.chasing : 0) | (m.drawn ? BUG_FLAG.drawn : 0) | (showsLine(m) ? BUG_FLAG.aiming : 0), m.owner?.id ?? -1,
  m.gun ? WEAPON_IDS.indexOf(m.gun.weapon.id) : -1, m.gun ? WEAPON_SKINS.indexOf(m.gun.weapon.skin) : 0];
const vehicleRow = (v: Vehicle): VehicleRow => [v.id, Math.round(v.x), Math.round(v.y), cents(v.a), Math.round(v.battery * 100), v.driver?.id ?? -1, v.passenger?.id ?? -1, VEHICLE_IDS.indexOf(v.kind)];
const lootRow = (l: Loot): LootRow => {
  const x = Math.round(l.x), y = Math.round(l.y);
  if (l.kind === 'token') return [l.id, 0, x, y, l.value, 0];
  if (l.kind === 'weapon') return [l.id, 1, x, y, WEAPON_IDS.indexOf(l.weapon.id), WEAPON_SKINS.indexOf(l.weapon.skin)];
  if (l.kind === 'armor') return [l.id, 5, x, y, ARMOR_IDS.indexOf(l.armor), Math.ceil(l.points)];
  if (l.kind === 'ammo') return [l.id, 4, x, y, AMMO_IDS.indexOf(l.ammo), l.value];
  return l.kind === 'ability' ? [l.id, 2, x, y, ABILITY_IDS.indexOf(l.ability), 0] : [l.id, 3, x, y, PATCH_IDS.indexOf(l.patch), 0];
};

export function selfOf(sim: Sim, b: Bit): Self {
  const back = backOf(b);
  return {
    x: round2(b.x), y: round2(b.y), vx: round2(b.vx), vy: round2(b.vy), kx: round2(b.kx), ky: round2(b.ky), hp: Math.max(0, Math.ceil(b.hp)), tokens: Math.floor(b.tokens + 0.001),
    weapon: b.weapon.id, skin: b.weapon.skin, abilities: b.abilities, cooldowns: [round2(b.cooldowns[0]), round2(b.cooldowns[1])], patches: b.patches, bombs: b.bombs, vest: b.vest, armor: b.armor && { id: b.armor.id, points: Math.ceil(b.armor.points) },
    vehicle: b.ride?.id ?? -1, upload: b.upload ? [round2(b.upload.done), b.upload.total] : null, order: b.order && { item: b.order.item, left: round2(Math.max(0, b.order.left)) },
    overclock: round2(Math.max(0, b.overclock)), encrypt: round2(Math.max(0, b.encrypt)), shield: round2(Math.max(0, b.shield)), cloak: round2(Math.max(0, b.cloak)),
    dash: b.dash > 0 ? [Math.round(b.dash * 1000) / 1000, Math.round(b.dashX * 1000) / 1000, Math.round(b.dashY * 1000) / 1000] : null, team: sim.allies(b).length,
    loaded: loadedOf(b.weapon), reload: Math.round(b.reload * 10000) / 10000, fireWait: Math.round(Math.max(b.fireWait, -1 / TICK_RATE) * 10000) / 10000, back: back && { weapon: back.id, skin: back.skin, loaded: loadedOf(back) }, ammo: { ...b.ammo }, use: sim.hint(b),
  };
}

/** Builds what each player can see. Rows are made once per snapshot and shared between everybody who sees them. */
export class Lens {
  private sim: Sim;
  private bits: { b: Bit; row: BitRow }[];
  private bugs: { x: number; y: number; row: BugRow; /** For helpers, who they help. */ owner: Bit | null }[]; private vehicles: { x: number; y: number; row: VehicleRow }[]; private loot: { x: number; y: number; row: LootRow }[];
  private top: [number, string, number, number, number][];
  private order: Bit[];
  readonly fx: { x: number; y: number; e: FxEvent }[];

  constructor(sim: Sim) {
    this.sim = sim; this.fx = sim.fx; sim.fx = [];
    const on = sim.bits.filter((b) => !b.gone);
    // In order of id, which wire.ts relies on. They already are, so it costs nothing.
    const sorted = <T extends { id: number }>(list: T[]) => [...list].sort((a, b) => a.id - b.id);
    const rows = <T extends { id: number; x: number; y: number }, R>(list: T[], row: (e: T) => R) => sorted(list).map((e) => ({ x: e.x, y: e.y, row: row(e) }));
    this.bits = sorted(on).map((b) => ({ b, row: bitRow(b) }));
    this.bugs = sorted(sim.bugs.filter((m) => !m.gone)).map((m) => ({ x: m.x, y: m.y, row: bugRow(m), owner: m.owner })); this.vehicles = rows(sim.vehicles, vehicleRow); this.loot = rows(sim.loot, lootRow);
    this.order = on.sort((a, b) => b.tokens - a.tokens);
    this.top = this.order.slice(0, 5).map((b) => [b.id, b.name, Math.floor(b.tokens), b.cloak > 0 ? -1 : Math.round(b.x), b.cloak > 0 ? -1 : Math.round(b.y)]);
  }

  /** `known` holds the bits whose name and look this player already has. */
  snapshot(me: Bit, at: { x: number; y: number }, n: number, ack: number, known: Set<number>, withTop: boolean): Snapshot {
    const { sim } = this, inView = (e: { x: number; y: number }) => Math.abs(e.x - at.x) < VIEW_RADIUS && Math.abs(e.y - at.y) < VIEW_RADIUS;
    // A cloaked bit is not sent at all, so a modified client cannot reveal it. Nor is its helper, which is always close.
    const shows = (b: Bit) => b === me || b.cloak <= 0.15 || sim.sameTeam(b, me), seen = this.bits.filter(({ b }) => b === me || (inView(b) && shows(b)));
    const fresh: BitInfo[] = [], meet = (b: Bit) => { if (!known.has(b.id)) { known.add(b.id); fresh.push(infoOf(b)); } };
    for (const { b } of seen) meet(b);
    if (withTop) for (const b of this.order.slice(0, this.top.length)) meet(b);
    const visible = <R>(list: { x: number; y: number; row: R }[]) => list.filter(inView).map((e) => e.row);
    return {
      t: 's', n, ack, day: Math.round(sim.day * 1000) / 1000, me: me.gone ? null : selfOf(sim, me), ...(fresh.length ? { info: fresh } : {}),
      bits: seen.map((s) => s.row), bugs: visible(this.bugs.filter((m) => !m.owner || shows(m.owner))), vehicles: visible(this.vehicles), loot: visible(this.loot), fx: this.fx.filter(inView).map((f) => f.e),
      ...(withTop ? { top: this.top, rank: this.order.indexOf(me) + 1 } : {}),
    };
  }
}
