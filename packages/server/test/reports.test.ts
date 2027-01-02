import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BALANCE_VERSION, Rng, WEAPON_IDS, type WeaponId } from '@bitlets/shared';
import { toMarkdown } from '../src/reports/markdown.ts';
import { buildReport } from '../src/reports/report.ts';
import { FEWEST_PEOPLE, TABLES, schema, upsert, type TableName } from '../src/telemetry/schema.ts';

const PERSON = 0, BOT = 1, /** Enough people for that not to matter. */ MANY = 100, V = BALANCE_VERSION, HOUR = 3600;
const memory = (t: TestContext) => { const db = new DatabaseSync(':memory:'); db.exec(schema()); t.after(() => db.close()); return db; };
/** Adds a row. Whatever is not said is 0, except how many people there were. */
const put = (db: DatabaseSync, table: TableName, row: Record<string, string | number | null>, day = '2026-03-01', version = V) =>
  db.prepare(upsert(table)).run(day, version, ...[...TABLES[table].keys, ...TABLES[table].sums].map((c) => row[c] ?? 0), ...TABLES[table].least.map((c) => row[c] ?? null));
const hold = (db: DatabaseSync, weapon: WeaponId, bot: number, hours: number, kills: number, deaths: number, day?: string, version?: number, people: number | null = MANY) => put(db, 't_weapon', { weapon, bot, seconds: hours * HOUR, kills, deaths, people: bot ? null : people }, day, version);
const people = (db: DatabaseSync) => buildReport(db, 30).weapons.people.answer;

test('ten lucky deletions do not make a weapon strong, and the report says how much play is missing', (t) => {
  const db = memory(t);
  hold(db, 'pistol', PERSON, 8, 160, 160); hold(db, 'knife', PERSON, 8, 170, 160); hold(db, 'shotgun', PERSON, 0.1, 10, 0); hold(db, 'rifle', PERSON, 2, 38, 40);
  assert.match(people(db), /^Not enough data yet: about \d+ more hours of people playing to compare the knife and the pistol\.$/);
});

test('a weapon nobody has held is unknown, not weak', (t) => {
  const db = memory(t);
  for (const w of ['pistol', 'knife', 'shotgun'] as const) hold(db, w, PERSON, 50, 1500, 1000);
  put(db, 't_duel', { weapon: 'pistol', victim: 'raygun', bot: PERSON, kills: 300 });
  assert.equal(people(db), 'Nothing is out of place between the knife, the pistol and the shotgun. Nobody has been deleted with the rifle, the raygun, the katana, the sniper, the smg, the double, the burst, the freezer and the laser.');
});

test('a weapon is pointed out for beating one of its price or dearer, not for beating a cheaper one', (t) => {
  const db = memory(t), fair = { pistol: 1000, knife: 1050, katana: 1050, shotgun: 1300, rifle: 1700, raygun: 2600, sniper: 2600, smg: 1200, double: 1600, burst: 2000, freezer: 2700, laser: 2700 };
  for (const [w, kills] of Object.entries(fair)) hold(db, w as WeaponId, PERSON, 50, kills, 1000);
  assert.equal(people(db), 'No weapon is out of place for its price.');
  hold(db, 'shotgun', PERSON, 0, 4200, 0);
  assert.equal(people(db), 'The shotgun deletes more than the freezer, which costs more. The shotgun deletes more than the laser, which costs more. The shotgun deletes more than the raygun, which costs more. The shotgun deletes more than the sniper, which costs more. The shotgun deletes more than the burst, which costs more. The shotgun deletes more than the rifle, which costs more. The shotgun deletes more than the double, which costs more.');
});

test('winning more but dying more is a trade, not an advantage', (t) => {
  const db = memory(t);
  for (const w of WEAPON_IDS) hold(db, w, PERSON, 50, 1000, 1000);
  hold(db, 'knife', PERSON, 0, 1500, 5000);
  assert.doesNotMatch(people(db), /knife/);
});

test('a dear weapon that does nothing better is pointed out too', (t) => {
  const db = memory(t);
  for (const [w, k] of [['pistol', 1], ['knife', 1], ['katana', 1], ['shotgun', 1.7], ['rifle', 1.7], ['raygun', 3], ['sniper', 3], ['smg', 1.7], ['double', 1.7], ['burst', 2.4], ['freezer', 3], ['laser', 3]] as const) hold(db, w, BOT, 500, 10_000 * k, 10_000);
  for (const a of ['shotgun', 'rifle']) for (const b of ['shotgun', 'rifle']) put(db, 't_duel', { weapon: a, victim: b, bot: BOT, kills: 4000 });
  assert.equal(buildReport(db, 30).weapons.bots.answer, 'The rifle costs more than the shotgun and does no better.');
  put(db, 't_duel', { weapon: 'rifle', victim: 'shotgun', bot: BOT, kills: 4000 });
  assert.equal(buildReport(db, 30).weapons.bots.answer, 'No weapon is out of place for its price.');
});

test('fights are counted as if every weapon were equally common', (t) => {
  const db = memory(t);
  // People carry both equally and meet bots that nearly always have a pistol: deleting many pistols is no merit of the raygun.
  hold(db, 'pistol', PERSON, 50, 900, 500); hold(db, 'raygun', PERSON, 50, 900, 500); hold(db, 'pistol', BOT, 850, 0, 0); hold(db, 'raygun', BOT, 50, 0, 0);
  put(db, 't_duel', { weapon: 'raygun', victim: 'pistol', bot: PERSON, kills: 810 }); put(db, 't_duel', { weapon: 'pistol', victim: 'raygun', bot: PERSON, kills: 90 });
  const duel = buildReport(db, 30).weapons.people.duels.find((d) => d.weapon === 'raygun' && d.against === 'pistol')!;
  assert.ok(Math.abs(duel.won.value - 1) < 1e-9);
});

test('versions of the balance are never added together, and only the last days count', (t) => {
  const db = memory(t);
  hold(db, 'pistol', PERSON, 5, 50, 50, '2026-02-20', V - 1); hold(db, 'pistol', PERSON, 1, 10, 10, '2026-01-01'); hold(db, 'pistol', PERSON, 2, 20, 20, '2026-03-01'); hold(db, 'pistol', PERSON, 3, 30, 30, '2026-03-05');
  const latest = buildReport(db, 5), old = buildReport(db, 30, V - 1);
  assert.deepEqual([latest.version, latest.others, latest.from, latest.to, latest.hours.people], [V, [V - 1], '2026-03-01', '2026-03-05', 5]);
  assert.equal(buildReport(db, 4).hours.people, 3); assert.equal(buildReport(db, 365).hours.people, 6);
  assert.deepEqual([old.version, old.hours.people, old.to], [V - 1, 5, '2026-02-20']);
  assert.match(toMarkdown(old), new RegExp(`The game is on version ${V} now`)); assert.match(toMarkdown(latest), new RegExp(`also data of version ${V - 1}, not included`));
  assert.match(toMarkdown(buildReport(db, 30, 99)), /There is no data of version 99\. There is of/); assert.match(toMarkdown(buildReport(memory(t), 30)), /There is no data yet/);
});

test('bots never speak for people', (t) => {
  const db = memory(t);
  for (const w of WEAPON_IDS) hold(db, w, BOT, 500, w === 'knife' ? 30_000 : 10_000, 10_000);
  put(db, 't_life', { brought: 0, ending: 'uploaded', bot: BOT, count: 5000, tokens: 5e6 });
  const r = buildReport(db, 30), text = toMarkdown(r);
  assert.match(r.weapons.bots.answer, /^The knife deletes more/); assert.match(text, /Only bots have played, so nothing here says anything about people/);
  for (const a of [r.weapons.people, r.places.people, r.tokens, r.entry.people]) assert.equal(a.answer, 'Nobody has played yet.');
  assert.equal(r.tokens.saved.home, 0); assert.match(r.entry.bots.answer, /only people can answer/);
});

test('an empty zone is found for its size, and the map shows it', (t) => {
  const db = memory(t), hours = 300;
  hold(db, 'pistol', PERSON, hours, 0, 0);
  const { rows } = buildReport(db, 30).places.people;
  for (const { zone, land } of rows) put(db, 't_zone', { zone, bot: PERSON, seconds: hours * HOUR * land * (zone === 'ruins' ? 0.2 : 1), deaths: 50 });
  put(db, 't_heat', { x: 10, y: 10, bot: PERSON, seconds: 600, deaths: 3 }); assert.match(toMarkdown(buildReport(db, 30)), /The map comes out when/);
  put(db, 't_heat', { x: 10, y: 10, bot: PERSON, seconds: 19 * HOUR });
  const r = buildReport(db, 30), text = toMarkdown(r), map = text.split('```')[1]!.split('\n').slice(1);
  assert.match(r.places.people.answer, /^The ruins gets less than half the time that its size would give\./);
  assert.equal(map[10]!.slice(20, 22), '██'); assert.equal(map[10]!.slice(22, 24), '··'); assert.equal(map[0]!.slice(0, 2), '  ', 'the corners are sea');
  assert.deepEqual(JSON.parse(JSON.stringify(r)).places.people.heat, [{ x: 10, y: 10, seconds: 600 + 19 * HOUR, deaths: 3 }]); assert.equal(r.grid.land.length, r.grid.columns * r.grid.rows);
});

test('what luck could explain is not called a result', (t) => {
  const db = memory(t); hold(db, 'pistol', PERSON, 100, 0, 0);
  put(db, 't_life', { brought: 100, ending: 'deleted', bot: PERSON, count: 700, seconds: 100 * HOUR }); put(db, 't_life', { brought: 100, ending: 'uploaded', bot: PERSON, count: 300, tokens: 110_000 }); put(db, 't_flow', { source: 'entry', tokens: 100_000 });
  const r = buildReport(db, 30);
  assert.match(r.tokens.answer, /^Saved tokens went up, but it could be luck: 100 more for each hour played/); assert.match(r.entry.people.answer, /^Whether bringing 100 pays is too close to call\./);
});

test('the bonus for uploading a lot counts as taken home, and is told apart', (t) => {
  const db = memory(t); hold(db, 'pistol', PERSON, 10, 0, 0); put(db, 't_life', { brought: 0, ending: 'uploaded', bot: PERSON, count: 100, tokens: 10_000 }); put(db, 't_flow', { source: 'bonus', bot: PERSON, tokens: 1500 });
  const r = buildReport(db, 30); assert.deepEqual([r.tokens.saved.home, r.tokens.saved.bonus], [11_500, 1500]); assert.match(toMarkdown(r), /bonus for uploading a lot at once *\| *1,500/);
});

test('the first upload of the day counts as taken home and the workbench as spent, and nothing says tips once there are none', (t) => {
  const db = memory(t); hold(db, 'pistol', PERSON, 10, 0, 0); put(db, 't_life', { brought: 0, ending: 'uploaded', bot: PERSON, count: 100, tokens: 10_000 }); put(db, 't_flow', { source: 'daily', bot: PERSON, tokens: 500 }); put(db, 't_flow', { source: 'bench', bot: PERSON, tokens: 2100 });
  const r = buildReport(db, 30), { home, daily, bench, used } = r.tokens.saved; assert.deepEqual([home, daily, bench, used.value], [10_500, 500, 2100, 0.2]); const text = toMarkdown(r); assert.match(text, /first upload of the day *\| *500/); assert.match(text, /workbench *\| *-2,100/); assert.doesNotMatch(text, /Tips/);
});

test('what goes into plots, comes back and is given by servers is told apart', (t) => {
  const db = memory(t); hold(db, 'pistol', PERSON, 10, 0, 0); put(db, 't_life', { brought: 0, ending: 'uploaded', bot: PERSON, count: 100, tokens: 10_000 });
  for (const [source, tokens] of [['looks', 1000], ['plot', 5000], ['plot_sale', 600], ['tip', 400]] as const) put(db, 't_flow', { source, bot: PERSON, tokens });
  const r = buildReport(db, 30), { plots, sold, tips, used, perHour } = r.tokens.saved; assert.deepEqual([plots, sold, tips, used.value], [5000, 600, 400, 0.5]); assert.ok(Math.abs(perHour - 500) < 1e-6, `${perHour}`);
  const text = toMarkdown(r); for (const line of [/Put into plots *\| *-5,000/, /selling in plots *\| *\+600/, /servers in plots *\| *\+400/]) assert.match(text, line);
});

test('saved tokens and the price of coming in', (t) => {
  const db = memory(t);
  hold(db, 'pistol', PERSON, 200, 0, 0);
  const lives = (brought: number, count: number, uploads: number, each: number) => { put(db, 't_life', { brought, ending: 'deleted', bot: PERSON, count: count - uploads, seconds: count * 300 }); put(db, 't_life', { brought, ending: 'uploaded', bot: PERSON, count: uploads, tokens: uploads * each }); };
  lives(0, 1000, 300, 200); lives(100, 500, 200, 90); lives(500, 500, 250, 2000); lives(250, 20, 2, 900); put(db, 't_flow', { source: 'entry', tokens: 305_000 }); put(db, 't_flow', { source: 'bug', tokens: 900_000 }); put(db, 't_flow', { source: 'gear', tokens: 1000 });
  put(db, 't_life', { brought: 0, ending: 'uploaded', bot: BOT, count: 10, tokens: 7000 });
  // A match that ended with somebody inside gives back what they carried, but nobody chose to upload.
  put(db, 't_life', { brought: 250, ending: 'stopped', bot: PERSON, count: 1, seconds: 10, tokens: 200 });
  const r = buildReport(db, 30);
  assert.equal(r.tokens.saved.home, 580_000); assert.equal(r.entry.people.rows.find((e) => e.brought === 250)!.lives, 20);
  assert.match(r.tokens.answer, /^Saved tokens are piling up: 1,370 more for each hour played/);
  assert.match(r.entry.people.answer, /^Yes: those who bring 500 take home more than they brought, on average\. .*Bringing 100 costs more than it gives back.*Not enough data yet on 250/);
});

test('what comes from the inventory is worth any amount, and goes with the closest option of the menu', (t) => {
  const db = memory(t); hold(db, 'pistol', PERSON, 10, 0, 0); for (const [brought, tokens] of [[0, 9], [1, 40], [87, 60], [100, 200], [101, 0], [333, 0]] as const) put(db, 't_life', { brought, ending: 'uploaded', bot: PERSON, count: brought === 87 ? 2 : 1, tokens });
  const { rows } = buildReport(db, 30).entry.people; assert.deepEqual(rows.map((r) => [r.brought, r.lives, r.average, r.home.value]), [[0, 1, 0, 9], [100, 4, 68.75, 75], [250, 1, 101, 0], [500, 1, 333, 0]]);
});

/** Equally good weapons, unless `strong`, in the hands of people of very different skill who always use their favourites. */
function evenings(db: DatabaseSync, g: Rng, { hours, crowd, days, strong }: { hours: number; crowd: number; days: number; strong?: WeaponId }) {
  const normal = () => Math.sqrt(-2 * Math.log(1 - g.next())) * Math.cos(2 * Math.PI * g.next()), lasts = (mean: number) => -mean * Math.log(1 - g.next());
  const all = Array.from({ length: crowd }, () => ({ skill: Math.exp(0.5 * normal()), base: g.pick(['knife', 'pistol'] as const), bought: g.pick(['shotgun', 'shotgun', 'rifle', 'raygun'] as const) }));
  const sums = new Map<string, { row: [number, number, number]; who: Set<object> }>();
  for (let left = hours * HOUR; left > 0; ) {
    const p = g.pick(all), day = `2026-03-${String(1 + Math.floor(g.next() * days)).padStart(2, '0')}`;
    for (let session = 2700; session > 0; ) for (const weapon of [p.base, p.bought]) {
      const seconds = lasts(120), { row, who } = sums.get(`${day}|${weapon}`) ?? { row: [0, 0, 0], who: new Set() }; session -= seconds; left -= seconds; row[0] += seconds; who.add(p);
      for (let at = lasts(170 / p.skill / (weapon === strong ? 3 : 1)); at < seconds; at += lasts(170 / p.skill / (weapon === strong ? 3 : 1))) row[1]++;
      if (g.chance(0.6 / Math.sqrt(p.skill))) row[2]++;
      sums.set(`${day}|${weapon}`, { row, who });
    }
  }
  for (const [key, { row: [seconds, kills, deaths], who }] of sums) { const [day, weapon] = key.split('|') as [string, WeaponId]; put(db, 't_weapon', { weapon, bot: PERSON, seconds, kills, deaths, people: who.size < FEWEST_PEOPLE ? 0 : who.size }, day); }
}
const answers = (runs: number, o: Parameters<typeof evenings>[2]) => Array.from({ length: runs }, (_, seed) => { const db = new DatabaseSync(':memory:'); db.exec(schema()); evenings(db, new Rng(seed * 7919 + o.hours), o); const said = people(db); db.close(); return said; });
test('a few regulars who love a weapon are not taken for a strong weapon, however much they play', () => {
  const wrong = [100, 400, 1000].flatMap((hours) => answers(40, { hours, crowd: 10, days: 28 })).filter((a) => /deletes more|survives better|wins its/.test(a));
  assert.ok(wrong.length <= 1, `${wrong.length} false alarms in 120: ${wrong[0]}`);
});
test('with enough different people a weapon three times too strong shows up', () => {
  const found = answers(40, { hours: 400, crowd: 100, days: 4, strong: 'knife' }).filter((a) => a.includes('The knife deletes more than the pistol'));
  assert.ok(found.length >= 32, `found ${found.length} times in 40`);
});

test('with few people it says how many it takes, and not that more hours would do', (t) => {
  const db = memory(t), day = (n: number) => `2026-03-0${n}`;
  // The same twelve every day, and one weapon that only a few have tried.
  for (let n = 1; n < 9; n++) { hold(db, 'pistol', PERSON, 100, 2000, 2000, day(n), V, 12); hold(db, 'knife', PERSON, 100, 2100, 2000, day(n), V, 8 + n % 3); hold(db, 'rifle', PERSON, 1, 20, 10, day(n), V, 0); }
  for (const { zone, land } of buildReport(db, 30).places.people.rows) put(db, 't_zone', { zone, bot: PERSON, seconds: 1608 * HOUR * land });
  const r = buildReport(db, 30), row = (id: WeaponId) => r.weapons.people.rows.find((w) => w.id === id)!; assert.deepEqual([row('pistol').people, row('knife').people, row('rifle').people, row('raygun').people], [12, 10, 0, null], 'the best day, and never the days together'); assert.equal(r.people, 12);
  assert.equal(r.weapons.people.answer, 'Not enough people yet: comparing two weapons takes 56 different ones with each on the same day, and with the knife the most counted is 10.'); assert.equal(row('knife').missing, 'people');
  assert.match(r.places.people.answer, /^Not enough people yet: it takes 14 different ones on the same day, and the most counted is 12\.$/); assert.equal(r.tokens.answer, 'Not enough data yet, because no person has uploaded.');
  put(db, 't_life', { brought: 100, ending: 'uploaded', bot: PERSON, count: 900, tokens: 100_000 }); put(db, 't_flow', { source: 'entry', bot: PERSON, tokens: 90_000 }); const later = buildReport(db, 30);
  for (const a of [later.tokens.answer, later.entry.people.answer]) assert.match(a, /^Not enough people yet.*: it takes 14 different ones on the same day, and the most counted is 12\.$/);
  // Once enough have come on one day, it only takes them to play.
  hold(db, 'pistol', PERSON, 100, 2000, 2000, day(9), V, 80); hold(db, 'knife', PERSON, 100, 2100, 2000, day(9), V, 80); assert.equal(people(db), 'Nothing is out of place between the knife and the pistol. Not enough people yet with the rifle. Nobody has been deleted with the shotgun, the raygun, the katana, the sniper, the smg, the double, the burst, the freezer and the laser.');
});

test('the command reads while the server writes, and changes nothing', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-report-')), db = new DatabaseSync(join(dir, 'telemetry.sqlite')); t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const run = (...args: string[]) => { const r = spawnSync(process.execPath, ['--no-warnings', '--import', 'tsx', fileURLToPath(new URL('../src/reports/main.ts', import.meta.url)), ...args], { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' }); return { code: r.status, out: r.stdout, says: r.stderr }; };
  db.exec(`PRAGMA journal_mode = WAL; ${schema()}`); hold(db, 'pistol', BOT, 1, 5, 5);
  db.exec('BEGIN IMMEDIATE'); hold(db, 'pistol', BOT, 1, 5, 5);
  const text = run(), json = run('--json', '--days', '7'); db.exec('COMMIT');
  assert.equal(text.code, 0, text.says); assert.match(text.out, /^# Balance report\n\n.*0 hours of people and 1\.0 hours of bots/); assert.equal(JSON.parse(json.out).hours.bots, 1);
  assert.equal(JSON.parse(run('--json').out).hours.bots, 2);
  assert.match(run('--days', 'x').says, /whole number above zero/); assert.equal(run('--what').code, 1);
  db.exec('ALTER TABLE t_weapon DROP COLUMN people'); const old = run(); assert.equal(old.code, 1); assert.match(old.says, /from an earlier version of the game\. Start the server once/);
});
