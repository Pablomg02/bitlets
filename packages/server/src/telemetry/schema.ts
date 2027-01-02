import type { DatabaseSync } from 'node:sqlite';
import { BONUS } from '@bitlets/shared';

/** Tables described in docs/telemetry.md. What is not a key is a sum, except `least`: the most that has been counted at once, so the true figure is that or more. */
export const TABLES = {
  t_weapon: { keys: ['weapon', 'bot'], sums: ['seconds', 'shots', 'hits', 'damage', 'kills', 'deaths'], least: ['people'] },
  t_duel: { keys: ['weapon', 'victim', 'bot', 'victim_bot'], sums: ['kills'], least: [] },
  t_ability: { keys: ['ability', 'bot'], sums: ['uses', 'kills'], least: [] },
  t_zone: { keys: ['zone', 'bot'], sums: ['seconds', 'kills', 'deaths'], least: [] },
  t_heat: { keys: ['x', 'y', 'bot'], sums: ['seconds', 'deaths'], least: [] },
  t_buy: { keys: ['item', 'bot'], sums: ['count', 'tokens'], least: [] },
  t_flow: { keys: ['source', 'bot'], sums: ['tokens'], least: [] },
  t_life: { keys: ['brought', 'ending', 'bot'], sums: ['count', 'seconds', 'kills', 'tokens'], least: [] },
  t_haul: { keys: ['won', 'ending', 'bot'], sums: ['count'], least: [] },
  t_round: { keys: ['place', 'bot'], sums: ['count', 'seconds', 'kills', 'tokens', 'prize'], least: [] },
  t_visit: { keys: ['life', 'uploaded', 'ending'], sums: ['count'], least: [] },
} as const;
export type TableName = keyof typeof TABLES;
/** These say how people take to the game, and with few of them the total of a day would nearly say who. They go by week: their `day` is the Monday. */
export const WEEKLY: ReadonlySet<TableName> = new Set<TableName>(['t_haul', 't_visit', 't_round']);
/** The Monday of the week of a day such as 2027-01-31. */
export const mondayOf = (day: string) => { const d = new Date(`${day}T00:00:00Z`); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10); };
/** From how many tokens each step of `won` in `t_haul` goes: the ones of the bonus and one before them. */
export const HAULS: readonly number[] = [0, 100, ...BONUS.map((b) => b.from)];
/** The places of an elimination that are counted apart in `t_round`: each says up to which one. 0 is for whoever leaves before the end with something. */
export const ROUND_PLACES: readonly number[] = [0, 1, 2, 3, 5, 12, 100];
/** The last life of a visit that is counted apart: this one and all that come after. */
export const LAST_LIFE = 4;
/** Metres on each side of the squares that `x` and `y` count in `t_heat`. */
export const HEAT_CELL_METRES = 10;
/** In `bot` and `victim_bot`: 0 is a person, 1 a bot, and this the days from before they were told apart. */
export const UNTOLD = -1;
/** With fewer people than this, `people` says 0. That one person alone used a weapon on a day could be enough to know who. */
export const FEWEST_PEOPLE = 5;
/** Rows of one table: the keys joined with "|", then the sums and the `least` in order. */
export type Batch = { day: string; version: number; tables: Partial<Record<TableName, [string, (number | null)[]][]>> };

const NUMERIC = new Set(['x', 'y', 'bot', 'victim_bot', 'brought', 'won', 'life', 'uploaded', 'place']);
const names = Object.keys(TABLES) as TableName[], quoted = (columns: readonly string[]) => columns.map((c) => `"${c}"`).join(', ');
const columnsOf = (name: TableName) => { const { keys, sums, least } = TABLES[name]; return { keys: ['day', 'version', ...keys], sums, least, all: ['day', 'version', ...keys, ...sums, ...least] }; };
function create(name: TableName): string {
  const { keys, sums, least } = TABLES[name];
  return `CREATE TABLE IF NOT EXISTS ${name} (day TEXT NOT NULL, version INTEGER NOT NULL, ${[
    ...keys.map((k) => `"${k}" ${NUMERIC.has(k) ? 'INTEGER' : 'TEXT'} NOT NULL${k.endsWith('bot') ? ` DEFAULT ${UNTOLD}` : ''}`), ...sums.map((s) => `"${s}" REAL NOT NULL DEFAULT 0`), ...least.map((s) => `"${s}" INTEGER`),
    `PRIMARY KEY (${quoted(columnsOf(name).keys)})`,
  ].join(', ')}) STRICT, WITHOUT ROWID;`;
}
export const schema = () => names.map(create).join('\n');

/** The tables that an earlier version of the game left without some column. */
function outdated(db: DatabaseSync): { name: TableName; has: string[] }[] {
  return names.map((name) => ({ name, has: (db.prepare(`SELECT name FROM pragma_table_info('${name}')`).all() as { name: string }[]).map((c) => c.name) })).filter(({ name, has }) => has.length && columnsOf(name).all.some((c) => !has.includes(c)));
}
/** Whether the database has everything that this version reads. The server sees to it when it starts. */
export const isCurrent = (db: DatabaseSync) => !outdated(db).length && names.every((name) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name));
/**
 * Creates the tables, or brings the ones from an earlier version up to date without losing a day. What was not counted then is not made up: `bot` and `victim_bot` say
 * UNTOLD and `people` says NULL. All or nothing.
 */
export function prepare(db: DatabaseSync) {
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const { name, has } of outdated(db)) db.exec(`ALTER TABLE ${name} RENAME TO old_${name}; ${create(name)} INSERT INTO ${name} (${quoted(has)}) SELECT ${quoted(has)} FROM old_${name}; DROP TABLE old_${name};`);
    db.exec(`${schema()} COMMIT;`);
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export function upsert(name: TableName): string {
  const { sums, least, all } = columnsOf(name);
  // max() of several values is NULL if one of them is.
  const update = [...sums.map((s) => `"${s}" = "${s}" + excluded."${s}"`), ...least.map((s) => `"${s}" = max(coalesce("${s}", excluded."${s}"), coalesce(excluded."${s}", "${s}"))`)];
  return `INSERT INTO ${name} (${quoted(all)}) VALUES (${all.map(() => '?').join(', ')}) ON CONFLICT DO UPDATE SET ${update.join(', ')}`;
}
export const keyValues = (name: TableName, key: string) => key.split('|').map((v, i) => (NUMERIC.has(TABLES[name].keys[i]!) ? Number(v) : v));
