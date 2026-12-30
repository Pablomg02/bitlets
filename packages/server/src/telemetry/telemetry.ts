import { Worker } from 'node:worker_threads';
import { BALANCE_VERSION, METRE, type AbilityId, type Bit, type DeletedBy, type ItemId, type TokenFlow, type WeaponId, type ZoneId, zoneAt } from '@bitlets/shared';
import type { Ending } from '../storage/accounts.ts';
import { HEAT_CELL_METRES, TABLES, type Batch, type TableName } from './schema.ts';

const HEAT_CELL = HEAT_CELL_METRES * METRE, FLUSH_MS = 30_000, ABILITY_WINDOW = 3;

/**
 * Counters in memory, handed to a worker every 30 seconds. Recording is an addition to a map: no names, no accounts, no positions over
 * time.
 */
export class Telemetry {
  private counters = new Map<TableName, Map<string, number[]>>();
  private worker: Worker;
  private timer: NodeJS.Timeout;
  private stopped = false;

  constructor(dir: string, writer: URL) {
    const options = { workerData: { dir }, execArgv: ['--no-warnings'] };
    // In development the writer is TypeScript, and tsx does not reach worker threads by itself.
    this.worker = writer.pathname.endsWith('.ts')
      ? new Worker(`import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(writer.href)}); });`, { ...options, eval: true })
      : new Worker(writer, options);
    // Losing telemetry must never take the matches down with it.
    this.worker.on('error', (e) => { this.stopped = true; console.error('Telemetry stopped:', e); });
    this.worker.on('exit', () => { this.stopped = true; });
    this.worker.unref();
    this.timer = setInterval(() => this.flush(), FLUSH_MS); this.timer.unref();
  }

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
  bought(b: Bit, item: ItemId, tokens: number) { this.add('t_buy', [item, b.bot], { count: 1, tokens }); }
  flow(source: TokenFlow, tokens: number) { if (tokens) this.add('t_flow', [source], { tokens }); }
  sample(b: Bit, zone: ZoneId) {
    this.add('t_weapon', [b.weapon.id, b.bot], { seconds: 1 });
    this.add('t_zone', [zone, b.bot], { seconds: 1 });
    this.add('t_heat', this.heat(b), { seconds: 1 });
  }
  deleted(b: Bit, by: DeletedBy, time: number) {
    const zone = zoneAt(b.x, b.y);
    this.add('t_weapon', [b.weapon.id, b.bot], { deaths: 1 }); this.add('t_zone', [zone, b.bot], { deaths: 1 }); this.add('t_heat', this.heat(b), { deaths: 1 });
    if (by?.kind !== 'bit') return;
    const k = by.bit;
    this.add('t_weapon', [by.weapon, k.bot], { kills: 1 }); this.add('t_duel', [by.weapon, b.weapon.id, k.bot], { kills: 1 }); this.add('t_zone', [zone, k.bot], { kills: 1 });
    if (k.lastAbility && time - k.lastAbility.at <= ABILITY_WINDOW) this.add('t_ability', [k.lastAbility.id, k.bot], { kills: 1 });
  }
  life(b: Bit, ending: Ending, tokens: number) { this.add('t_life', [b.life.brought, ending, b.bot], { count: 1, seconds: b.life.seconds, kills: b.life.kills, tokens }); }

  flush() {
    if (!this.counters.size) return;
    const batch: Batch = { day: new Date().toISOString().slice(0, 10), version: BALANCE_VERSION, tables: {} };
    for (const [name, rows] of this.counters) batch.tables[name] = [...rows];
    this.counters.clear();
    if (!this.stopped) this.worker.postMessage(batch);
  }
  async close() {
    clearInterval(this.timer); this.flush();
    if (this.stopped) return;
    await new Promise<void>((done) => { this.worker.ref(); this.worker.once('exit', () => done()); this.worker.once('error', () => done()); this.worker.postMessage('close'); });
  }
}
