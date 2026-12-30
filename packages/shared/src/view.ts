import { ABILITY_IDS, BUGS, PATCH_IDS, VEHICLE_IDS, WEAPON_IDS, WEAPON_SKINS, type BugId } from './content.ts';
import { FLAG, VIEW_RADIUS, type BitInfo, type BitRow, type BugRow, type FxEvent, type LootRow, type Self, type ServerMessage, type VehicleRow } from './protocol.ts';
import type { Sim } from './sim/sim.ts';
import type { Bit } from './sim/types.ts';

export const BUG_IDS = Object.keys(BUGS) as BugId[];
const cents = (a: number) => Math.round(a * 100), round2 = (n: number) => Math.round(n * 100) / 100;
const flagsOf = (b: Bit) =>
  (b.shield > 0 ? FLAG.shield : 0) | (b.cloak > 0 ? FLAG.cloak : 0) | (b.vest === 1 ? FLAG.vest : 0) | (b.vest === 2 ? FLAG.bomb : 0) | (b.overclock > 0 ? FLAG.overclock : 0) |
  (b.encrypt > 0 ? FLAG.encrypt : 0) | (b.firing ? FLAG.firing : 0) | (b.traitor ? FLAG.traitor : 0) | (b.dash > 0 ? FLAG.dash : 0);

const infoOf = (b: Bit): BitInfo => ({ id: b.id, name: b.name, look: b.look, bot: b.bot });
const bitRow = (b: Bit): BitRow => [
  b.id, Math.round(b.x), Math.round(b.y), cents(b.a), Math.max(0, Math.ceil(b.hp)), WEAPON_IDS.indexOf(b.weapon.id), WEAPON_SKINS.indexOf(b.weapon.skin), flagsOf(b), Math.floor(b.tokens),
  b.ride?.id ?? -1, b.boss?.id ?? -1, b.upload ? Math.ceil(b.upload.total - b.upload.done) : 0,
];

export function selfOf(sim: Sim, b: Bit): Self {
  return {
    x: round2(b.x), y: round2(b.y), vx: round2(b.vx), vy: round2(b.vy), kx: round2(b.kx), ky: round2(b.ky), hp: Math.max(0, Math.ceil(b.hp)), tokens: Math.floor(b.tokens + 0.001),
    weapon: b.weapon.id, skin: b.weapon.skin, abilities: b.abilities, cooldowns: [round2(b.cooldowns[0]), round2(b.cooldowns[1])], patches: b.patches, bombs: b.bombs, vest: b.vest,
    vehicle: b.ride?.id ?? -1, upload: b.upload ? [round2(b.upload.done), b.upload.total] : null,
    overclock: round2(Math.max(0, b.overclock)), encrypt: round2(Math.max(0, b.encrypt)), shield: round2(Math.max(0, b.shield)), cloak: round2(Math.max(0, b.cloak)),
    dash: b.dash > 0 ? [Math.round(b.dash * 1000) / 1000, Math.round(b.dashX * 1000) / 1000, Math.round(b.dashY * 1000) / 1000] : null, team: sim.allies(b).length, use: sim.hint(b),
  };
}

/** Builds what each player can see. Rows are made once per snapshot and shared between everybody who sees them. */
export class Lens {
  private sim: Sim;
  private bits: { b: Bit; row: BitRow }[];
  private top: [number, string, number, number, number][];
  private order: Bit[];
  readonly fx: { x: number; y: number; e: FxEvent }[];

  constructor(sim: Sim) {
    this.sim = sim; this.fx = sim.fx; sim.fx = [];
    const on = sim.bits.filter((b) => !b.gone);
    this.bits = on.map((b) => ({ b, row: bitRow(b) }));
    this.order = on.sort((a, b) => b.tokens - a.tokens);
    this.top = this.order.slice(0, 5).map((b) => [b.id, b.name, Math.floor(b.tokens), b.cloak > 0 ? -1 : Math.round(b.x), b.cloak > 0 ? -1 : Math.round(b.y)]);
  }

  /** `known` holds the bits whose name and look this player already has. */
  snapshot(me: Bit, at: { x: number; y: number }, n: number, ack: number, known: Set<number>, withTop: boolean): Extract<ServerMessage, { t: 's' }> {
    const { sim } = this, inView = (e: { x: number; y: number }) => Math.abs(e.x - at.x) < VIEW_RADIUS && Math.abs(e.y - at.y) < VIEW_RADIUS;
    // A cloaked bit is not sent at all, so a modified client cannot reveal it.
    const seen = this.bits.filter(({ b }) => b === me || (inView(b) && (b.cloak <= 0.15 || sim.sameTeam(b, me))));
    const fresh = seen.filter(({ b }) => !known.has(b.id)).map(({ b }) => infoOf(b));
    for (const i of fresh) known.add(i.id);
    const bugs: BugRow[] = sim.bugs.filter((m) => !m.gone && inView(m)).map((m) => [m.id, BUG_IDS.indexOf(m.type), Math.round(m.x), Math.round(m.y), cents(m.a), Math.ceil((m.hp / BUGS[m.type].hp) * 1000), cents(Math.max(0, m.windup)), m.target ? 1 : 0]);
    const vehicles: VehicleRow[] = sim.vehicles.filter(inView).map((v) => [v.id, Math.round(v.x), Math.round(v.y), cents(v.a), Math.round(v.battery * 100), v.driver?.id ?? -1, v.passenger?.id ?? -1, VEHICLE_IDS.indexOf(v.kind)]);
    const loot: LootRow[] = sim.loot.filter(inView).map((l) => {
      const x = Math.round(l.x), y = Math.round(l.y);
      if (l.kind === 'token') return [l.id, 0, x, y, l.value, 0];
      if (l.kind === 'weapon') return [l.id, 1, x, y, WEAPON_IDS.indexOf(l.weapon.id), WEAPON_SKINS.indexOf(l.weapon.skin)];
      return l.kind === 'ability' ? [l.id, 2, x, y, ABILITY_IDS.indexOf(l.ability), 0] : [l.id, 3, x, y, PATCH_IDS.indexOf(l.patch), 0];
    });
    return {
      t: 's', n, ack, day: Math.round(sim.day * 1000) / 1000, me: me.gone ? null : selfOf(sim, me), ...(fresh.length ? { info: fresh } : {}),
      bits: seen.map((s) => s.row), bugs, vehicles, loot, fx: this.fx.filter(inView).map((f) => f.e),
      ...(withTop ? { top: this.top, rank: this.order.indexOf(me) + 1 } : {}),
    };
  }
}
