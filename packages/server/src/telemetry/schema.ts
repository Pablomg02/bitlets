/** Tables described in docs/telemetry.md. Every column that is not a key is a sum. */
export const TABLES = {
  t_weapon: { keys: ['weapon', 'bot'], sums: ['seconds', 'shots', 'hits', 'damage', 'kills', 'deaths'] },
  t_duel: { keys: ['weapon', 'victim', 'bot'], sums: ['kills'] },
  t_ability: { keys: ['ability', 'bot'], sums: ['uses', 'kills'] },
  t_zone: { keys: ['zone', 'bot'], sums: ['seconds', 'kills', 'deaths'] },
  t_heat: { keys: ['x', 'y', 'bot'], sums: ['seconds', 'deaths'] },
  t_buy: { keys: ['item', 'bot'], sums: ['count', 'tokens'] },
  t_flow: { keys: ['source'], sums: ['tokens'] },
  t_life: { keys: ['brought', 'ending', 'bot'], sums: ['count', 'seconds', 'kills', 'tokens'] },
} as const;
export type TableName = keyof typeof TABLES;
/** Metres on each side of the squares that `x` and `y` count in `t_heat`. */
export const HEAT_CELL_METRES = 10;
/** Rows of one table: the keys joined with "|", then the sums in order. */
export type Batch = { day: string; version: number; tables: Partial<Record<TableName, [string, number[]][]>> };

const NUMERIC = new Set(['x', 'y', 'bot', 'brought']);
export function schema(): string {
  return Object.entries(TABLES).map(([name, { keys, sums }]) => {
    const all = ['day', 'version', ...keys];
    return `CREATE TABLE IF NOT EXISTS ${name} (day TEXT NOT NULL, version INTEGER NOT NULL, ${keys.map((k) => `"${k}" ${NUMERIC.has(k) ? 'INTEGER' : 'TEXT'} NOT NULL`).join(', ')}, ${sums.map((s) => `"${s}" REAL NOT NULL DEFAULT 0`).join(', ')}, PRIMARY KEY (${all.map((k) => `"${k}"`).join(', ')})) STRICT, WITHOUT ROWID;`;
  }).join('\n');
}
export function upsert(name: TableName): string {
  const { keys, sums } = TABLES[name], cols = ['day', 'version', ...keys, ...sums];
  return `INSERT INTO ${name} (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT DO UPDATE SET ${sums.map((s) => `"${s}" = "${s}" + excluded."${s}"`).join(', ')}`;
}
export const keyValues = (name: TableName, key: string) => key.split('|').map((v, i) => (NUMERIC.has(TABLES[name].keys[i]!) ? Number(v) : v));
