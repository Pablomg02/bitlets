import type { Worker } from 'node:worker_threads';
import { type Mk, BALANCE_VERSION, METRE, type AbilityId, type Bit, type DeletedBy, type ItemId, type Ware, type TokenFlow, type WeaponId, type ZoneId, prizeFor, reachedIn, wonOf, zoneAt } from '@bitlets/shared';
import type { Ending } from '../storage/accounts.ts';
import { ask, startWorker } from '../worker.ts';
import { People } from './people.ts';
import { FEWEST_PEOPLE, HAULS, HEAT_CELL_METRES, LAST_LIFE, ROUND_PLACES, TABLES, type Batch, type TableName } from './schema.ts';

const HEAT_CELL = HEAT_CELL_METRES * METRE, FLUSH_MS = 30_000, ABILITY_WINDOW = 3, DAY = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Counters in memory, handed to a worker every 30 seconds and at midnight. Recording is an addition to a map: no names, no accounts, no
 * positions over time. To say how many people held a weapon it has to tell them apart until the day ends: see people.ts.
 */
export class Telemetry {
  private counters = new Map<TableName, Map<string, number[]>>();
  private worker: Worker;
  private timer!: NodeJS.Timeout;
  /** The day that the counters are from. */
  private day = today();
  #people = new People();
  private stopped = false;

  constructor(dir: string, writer: URL) {
    this.worker = startWorker(writer, { dir });
    // Losing telemetry must never take the matches down with it.
    this.worker.on('error', (e) => { this.stopped = true; console.error('Telemetry stopped:', e); });
    this.worker.on('exit', () => { this.stopped = true; });
    this.wait();
  }
  private wait() { this.timer = setTimeout(() => { this.flush(); this.wait(); }, Math.min(FLUSH_MS, DAY - (Date.now() % DAY))); this.timer.unref(); }

  private add(table: TableName, keys: (string | number | boolean)[], sums: Record<string, number>) {
    let rows = this.counters.get(table); if (!rows) this.counters.set(table, (rows = new Map()));
    const key = keys.map((k) => (typeof k === 'boolean' ? Number(k) : k)).join('|'), names = TABLES[table].sums as readonly string[];
    let row = rows.get(key); if (!row) rows.set(key, (row = names.map(() => 0)));
    for (const k in sums) row[names.indexOf(k)]! += sums[k]!;
  }
  private heat(b: Bit) { return [Math.floor(b.x / HEAT_CELL), Math.floor(b.y / HEAT_CELL), b.bot]; }

  shot(b: Bit, w: WeaponId) { this.add('t_weapon', [w, b.bot], { shots: 1 }); }
  hit(b: Bit, w: WeaponId, damage: number) { this.add('t_weapon', [w, b.bot], { hits: 1, damage }); }
  ability(b: Bit, id: AbilityId) { this.add('t_ability', [id, b.bot], { uses: 1 }); }
  bought(b: Bit, item: ItemId | Ware | `mk${Mk}`, tokens: number) { this.add('t_buy', [item, b.bot], { count: 1, tokens }); }
  flow(source: TokenFlow, tokens: number, bot: boolean) { if (tokens) this.add('t_flow', [source, bot], { tokens }); }
  /** `account` is null for guests and bots. */
  sample(b: Bit, zone: ZoneId, account: number | null) {
    if (!b.bot) this.#people.held(b, account);
    this.add('t_weapon', [b.weapon.id, b.bot], { seconds: 1 });
    // An elimination pushes everybody to the same place, so it says nothing about the island.
    if (b.life.round) return;
    this.add('t_zone', [zone, b.bot], { seconds: 1 });
    this.add('t_heat', this.heat(b), { seconds: 1 });
  }
  deleted(b: Bit, by: DeletedBy, time: number) {
    const zone = zoneAt(b.x, b.y), island = !b.life.round;
    this.add('t_weapon', [b.weapon.id, b.bot], { deaths: 1 }); if (island) { this.add('t_zone', [zone, b.bot], { deaths: 1 }); this.add('t_heat', this.heat(b), { deaths: 1 }); }
    if (by?.kind !== 'bit') return;
    const k = by.bit;
    this.add('t_weapon', [by.weapon, k.bot], { kills: 1 }); this.add('t_duel', [by.weapon, b.weapon.id, k.bot, b.bot], { kills: 1 }); if (island) this.add('t_zone', [zone, k.bot], { kills: 1 });
    if (k.lastAbility && time - k.lastAbility.at <= ABILITY_WINDOW) this.add('t_ability', [k.lastAbility.id, k.bot], { kills: 1 });
  }
  /** `stopped` is a life that the end of the match cut short, with what it carried saved. */
  life(b: Bit, ending: Ending | 'stopped', tokens: number, /** What it had in its hands, to count what it had won. */ carried: number | null = null) {
    if (carried !== null) { const won = wonOf(b.life, carried); this.add('t_haul', [HAULS.findLast((n) => won >= n)!, ending, b.bot], { count: 1 }); }
    this.add('t_life', [b.life.brought + b.life.gear + b.life.packed, ending, b.bot], { count: 1, seconds: b.life.seconds, kills: b.life.kills, tokens });
  }
  /** How somebody has ended in an elimination. `tokens` is what went home without the prize. */
  round(b: Bit, tokens: number) { const place = b.life.round?.place ?? 0; this.add('t_round', [ROUND_PLACES.find((n) => place <= n)!, b.bot], { count: 1, seconds: b.life.seconds, kills: b.life.kills, tokens, prize: place ? prizeFor(place, reachedIn(b.life)) : 0 }); }
  /** How the nth life of a visit has ended, and whether one before had got something out. Only of people: it says whether they play again, and never who. */
  visit(nth: number, uploaded: boolean, ending: Ending | 'stopped') { this.add('t_visit', [Math.min(nth, LAST_LIFE), uploaded, ending], { count: 1 }); }

  flush() {
    if (this.counters.size && !this.stopped) {
      const batch: Batch = { day: this.day, version: BALANCE_VERSION, tables: {} };
      for (const [name, rows] of this.counters) batch.tables[name] = name === 't_weapon' ? [...rows].map(([key, sums]) => [key, [...sums, this.people(key)]]) : [...rows];
      this.worker.postMessage(batch);
    }
    this.counters.clear();
    if (this.day !== today()) { this.#people.forget(); this.day = today(); }
  }
  /** Everybody so far today, for a row of `t_weapon`: what is written is the whole count each time, not what is new. */
  private people(key: string): number | null {
    const [weapon, bot] = key.split('|') as [WeaponId, string], n = this.#people.count(weapon);
    return bot === '1' ? null : n < FEWEST_PEOPLE ? 0 : n;
  }
  /** An account that has been deleted. */
  forgetWho(account: number) { this.#people.forgetWho(account); }
  forgetMissing(exists: (account: number) => boolean) { this.#people.forgetMissing(exists); }
  /** Deletes the days before that one, such as 2027-01-31. */
  async forget(before: string) { if (!this.stopped) await ask(this.worker, { before }); }
  async close() {
    clearTimeout(this.timer); this.flush();
    if (this.stopped) return;
    await new Promise<void>((done) => { this.worker.ref(); this.worker.once('exit', () => done()); this.worker.once('error', () => done()); this.worker.postMessage('close'); });
  }
}
