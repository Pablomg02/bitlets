/** Turns the counters of docs/telemetry.md into answers about the balance. The method is explained there too. */
import type { DatabaseSync } from 'node:sqlite';
import { BALANCE_VERSION, ENTRY_OPTIONS, METRE, WEAPON_IDS, WORLD_H, WORLD_W, ZONES, coast, priceOf, zoneAt, type WeaponId, type ZoneId } from '@bitlets/shared';
import { HEAT_CELL_METRES, TABLES, type TableName } from '../telemetry/schema.ts';
import { CLEAR, MOST, STREAK, UNKNOWN, above, countRange, needed, perTenMinutes, ratioRange, scale, streakOf, type Range } from './luck.ts';

const WHO = ['people', 'bots'] as const;
export type Who = (typeof WHO)[number];
type Both<T> = Record<Who, T>;
/** Hours that this group still has to play before the figure means something. 0 when it already does, `null` when nobody has started. */
type Missing = number | null;

export interface WeaponRow { id: WeaponId; price: number; hours: number; kills: number; deaths: number; /** Deletions per 10 minutes holding it. */ rate: Range; /** Deletions for each time deleted. */ ratio: Range; missing: Missing }
/** Fights won for each one lost, as if both weapons were equally common. */
export interface Duel { weapon: WeaponId; against: WeaponId; fights: number; won: Range }
export interface Weapons { answer: string; rows: WeaponRow[]; duels: Duel[] }
export interface PlaceRow { zone: ZoneId; /** Share of the island. */ land: number; /** Share of the time. */ time: number; /** Time against what its size would give: 1 is the average. */ use: Range; /** Times deleted per 10 minutes there. */ deaths: Range; missing: Missing }
export interface Places { answer: string; rows: PlaceRow[]; heat: { x: number; y: number; seconds: number; deaths: number }[] }
export interface Tokens {
  answer: string;
  /** What people take home and what leaves their accounts, by coming in with tokens or as idle compute. */
  saved: { home: number; uploads: number; brought: number; idle: number; /** Leaves for each one that enters. */ used: Range; perHour: number };
  /** People and bots together: `t_flow` does not tell them apart. */
  island: { bugs: number; brought: number; machines: number; vanished: number; people: number; bots: number };
}
export interface EntryRow { brought: number; lives: number; uploads: number; /** Tokens taken home per life, counting those that end in nothing. */ home: Range; kills: Range; deaths: Range; missing: Missing }
export interface Entry { answer: string; rows: EntryRow[] }

export interface Report {
  version: number; /** The version the game is on now. */ current: number; /** Others with data. */ others: number[];
  from: string; to: string; hours: Both<number>;
  weapons: Both<Weapons>; places: Both<Places>; tokens: Tokens; entry: Both<Entry>;
  /** `land` is the share of each square that is not sea, by rows. */
  grid: { metres: number; columns: number; rows: number; land: number[] };
}

const HOUR = 3600;
/** A minute in a zone counts as one visit: whoever is there now will still be there in a second. */
const VISIT = 60;
/** Uploads that count as one. A life has one at most, so they come in no streaks, but some carry ten times more tokens than others. */
const HAUL_STREAK = STREAK;
const total = <T>(rows: readonly T[], f: (r: T) => number) => rows.reduce((n, r) => n + f(r), 0);
const list = (l: readonly string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const per = (n: number, d: number) => (d ? n / d : 0);
/** Nobody needs to know that 61.7 hours are missing. */
const roughly = (n: number) => { const step = n > 100 ? 10 ** Math.floor(Math.log10(n)) / 2 : n > 10 ? 5 : 1; return (Math.ceil(n / step) * step).toLocaleString('en'); };
const more = (hours: number, who: Who) => `about ${roughly(hours)} more ${Math.ceil(hours) === 1 ? 'hour' : 'hours'} of ${who === 'people' ? 'people' : 'bots'} playing`;
const missingFor = (have: number, need: number, hours: number): Missing => (have >= need ? 0 : have ? hours * (need / have - 1) : null);
const nobody = (who: Who) => (who === 'people' ? 'Nobody has played yet.' : 'No bots have played.');

/* ---------- Is a weapon too strong? ---------- */
type WeaponDay = { day: string; weapon: WeaponId; bot: number; seconds: number; kills: number; deaths: number };
type DuelSum = { weapon: WeaponId; victim: WeaponId; bot: number; kills: number };

type Finding = 'rate' | 'ratio' | 'duel';
const SAYS: Record<Finding, string> = { rate: 'deletes more than', ratio: 'survives better than', duel: 'wins its fights against' };
/** What `a` clearly does better than `b`, unless `b` is clearly better at something else: that is a trade, not an advantage. */
function advantage(a: WeaponRow, b: WeaponRow, duels: Duel[]): Finding | null {
  const { won } = duels.find((d) => d.weapon === a.id && d.against === b.id)!;
  if (above(b.rate, a.rate) || above(b.ratio, a.ratio) || (won.high < 1 && won.value < 1 / CLEAR)) return null;
  return above(a.rate, b.rate) ? 'rate' : above(a.ratio, b.ratio) ? 'ratio' : won.low > 1 && won.value > CLEAR ? 'duel' : null;
}
/** A dearer weapon that surely gives nothing worth its price. */
const wasted = (dear: WeaponRow, cheap: WeaponRow, duels: Duel[]) => dear.price > cheap.price && dear.missing === 0 && cheap.missing === 0 &&
  dear.rate.high < cheap.rate.low * CLEAR && dear.ratio.high < cheap.ratio.low * CLEAR && duels.find((d) => d.weapon === dear.id && d.against === cheap.id)!.won.high < CLEAR;

function weapons(who: Who, all: WeaponDay[], sums: DuelSum[], hours: number): Weapons {
  const bot = Number(who === 'bots'), most = MOST[who];
  const of = (id: WeaponId) => { const l = all.filter((r) => r.weapon === id && r.bot === bot); return { days: l, seconds: total(l, (r) => r.seconds), kills: total(l, (r) => r.kills), deaths: total(l, (r) => r.deaths) }; };
  const used = WEAPON_IDS.map((id) => ({ id, ...of(id) }));
  // Streaks are measured on all weapons at once: the days of a single one are too few to know.
  const rateStreak = streakOf(used.map((w) => w.days.map((d) => { const expected = per(w.kills, w.seconds) * d.seconds; return { got: d.kills, expected, variance: expected }; })));
  const ratioStreak = streakOf(used.map((w) => { const p = per(w.kills, w.kills + w.deaths); return w.days.map((d) => { const expected = p * (d.kills + d.deaths); return { got: d.kills, expected, variance: expected * (1 - p) }; }); }));
  const rows = used.map(({ id, seconds, kills, deaths }): WeaponRow => ({
    id, price: priceOf(id) ?? 0, hours: seconds / HOUR, kills, deaths, rate: perTenMinutes(kills, seconds, rateStreak, most), ratio: ratioRange(kills, deaths, ratioStreak, most),
    missing: missingFor(kills, needed('compare', rateStreak, most), hours),
  })).sort((a, b) => b.rate.value - a.rate.value);

  const duels = rows.flatMap(({ id: a }) => rows.filter((r) => r.id !== a).map(({ id: b }): Duel => {
    const kills = (x: WeaponId, y: WeaponId) => total(sums.filter((s) => s.bot === bot && s.weapon === x && s.victim === y), (s) => s.kills);
    const won = kills(a, b), lost = kills(b, a), common = (id: WeaponId) => per(of(id).seconds, total(all.filter((r) => r.weapon === id), (r) => r.seconds));
    // The victim can be anybody. People meet many bots with pistols and few with rayguns, and that must not look like merit.
    return { weapon: a, against: b, fights: won + lost, won: common(a) && common(b) ? scale(ratioRange(won, lost, STREAK, most), common(b) / common(a)) : UNKNOWN };
  }));
  return { answer: hours ? weaponAnswer(who, rows, duels) : nobody(who), rows, duels };
}

function weaponAnswer(who: Who, rows: WeaponRow[], duels: Duel[]): string {
  const said: string[] = [], cost = (a: WeaponRow, b: WeaponRow) => (a.price < b.price ? 'which costs more' : a.price ? 'which costs the same' : 'and both are free');
  for (const a of rows) for (const b of rows) {
    if (a === b || a.price > b.price) continue;
    const what = advantage(a, b, duels);
    if (what) said.push(`The ${a.id} ${SAYS[what]} the ${b.id}, ${cost(a, b)}.`);
    else if (wasted(b, a, duels)) said.push(`The ${b.id} costs more than the ${a.id} and does no better.`);
  }
  const ready = rows.filter((r) => r.missing === 0), started = rows.filter((r) => r.missing).sort((a, b) => a.missing! - b.missing!), unseen = rows.filter((r) => r.missing === null), names = (l: WeaponRow[]) => list(l.map((r) => `the ${r.id}`));
  if (ready.length < 2 && !said.length) {
    // The rarest weapon can take months. What matters at first is when two can be compared.
    const first = [...ready, ...started].slice(0, 2), wait = first.at(-1)?.missing;
    return first.length === 2 && wait ? `Not enough data yet: ${more(wait, who)} to compare ${names(first)}.` : 'Not enough data yet.';
  }
  if (!said.length) said.push(ready.length < rows.length ? `Nothing is out of place between ${names(ready)}.` : 'No weapon is out of place for its price.');
  if (started.length) said.push(`Not enough data yet on ${list(started.map((r) => `the ${r.id} (${more(r.missing!, who)})`))}.`);
  if (unseen.length) said.push(`Nobody has been deleted with ${names(unseen)}.`);
  return said.join(' ');
}

/* ---------- Which parts of the island are empty? ---------- */
type ZoneDay = { zone: ZoneId; bot: number; seconds: number; deaths: number };
type HeatSum = { x: number; y: number; bot: number; seconds: number; deaths: number };

const CELL = HEAT_CELL_METRES * METRE, COLUMNS = Math.ceil(WORLD_W / CELL), ROWS = Math.ceil(WORLD_H / CELL), SAMPLES = 4;
/** How much of each square and of each zone is land. */
function measureLand() {
  const land = Array.from({ length: COLUMNS * ROWS }, () => 0), zones = new Map<ZoneId, number>(), step = CELL / SAMPLES;
  for (let y = step / 2; y < WORLD_H; y += step) for (let x = step / 2; x < WORLD_W; x += step) {
    if (coast(x, y) < 0) continue;
    land[Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL)]! += 1 / SAMPLES ** 2; const z = zoneAt(x, y); zones.set(z, (zones.get(z) ?? 0) + 1);
  }
  return { land, zones };
}

function places(who: Who, all: ZoneDay[], heat: HeatSum[], zones: Map<ZoneId, number>, hours: number): Places {
  const bot = Number(who === 'bots'), most = MOST[who], surface = [...zones.values()].reduce((a, b) => a + b, 0), time = hours * HOUR;
  const rows = ZONES.filter((z) => zones.has(z)).map((zone): PlaceRow => {
    const days = all.filter((r) => r.zone === zone && r.bot === bot), seconds = total(days, (r) => r.seconds), deaths = total(days, (r) => r.deaths), land = zones.get(zone)! / surface, expected = (time * land) / VISIT, use = expected ? scale(countRange(seconds / VISIT, STREAK, most), 1 / expected) : UNKNOWN;
    return { zone, land, time: per(seconds, time), use, deaths: perTenMinutes(deaths, seconds, STREAK, most), missing: use.low > 0.5 || use.high < 0.5 ? 0 : missingFor(expected, needed('halve', STREAK, most), hours) };
  }).sort((a, b) => a.use.value - b.use.value);
  const empty = rows.filter((r) => r.use.high < 0.5), early = rows.filter((r) => r.missing), said: string[] = [], few = (z: PlaceRow[]) => list(z.map((r) => r.zone));
  if (empty.length) said.push(`The ${few(empty)} ${empty.length === 1 ? 'gets' : 'get'} less than half the time that ${empty.length === 1 ? 'its' : 'their'} size would give.`);
  else if (!early.length) said.push('No zone is empty.');
  if (early.length) said.push(`Not enough data yet${early.length < rows.length ? ` on the ${few(early)}` : ''}: ${more(Math.max(...early.map((r) => r.missing!)), who)}.`);
  return { answer: hours ? said.join(' ') : nobody(who), rows, heat: heat.filter((h) => h.bot === bot).map(({ x, y, seconds, deaths }) => ({ x, y, seconds, deaths })) };
}

/* ---------- Are there too many tokens? ---------- */
type LifeSum = { brought: number; ending: string; bot: number; count: number; seconds: number; kills: number; tokens: number };

function tokens(flows: { source: string; tokens: number }[], lives: LifeSum[], hours: number): Tokens {
  const flow = (s: string) => total(flows.filter((f) => f.source === s), (f) => f.tokens), uploaded = (bot: number) => lives.filter((l) => l.ending === 'uploaded' && l.bot === bot);
  const home = total(uploaded(0), (l) => l.tokens), uploads = total(uploaded(0), (l) => l.count), brought = flow('entry'), idle = flow('idle'), out = brought + flow('gear') + idle, range = scale(countRange(uploads, HAUL_STREAK, MOST.people), per(home, uploads));
  const used: Range = home ? { value: out / home, low: out / range.high, high: range.low ? out / range.low : Infinity } : UNKNOWN, perHour = per(home - out, hours);
  const missing = used.high < 1 || used.low > 1 ? 0 : missingFor(uploads, needed('halve', HAUL_STREAK, MOST.people), hours), raygun = priceOf('raygun')!;
  let answer = nobody('people');
  if (hours && missing !== 0) answer = `Not enough data yet${missing ? `: ${more(missing, 'people')}` : ', because no person has uploaded'}.`;
  else if (hours) {
    const pace = `${Math.abs(Math.round(perHour)).toLocaleString('en')} ${perHour < 0 ? 'fewer' : 'more'} for each hour played, and a raygun costs ${raygun}`;
    answer = used.high < 1 ? `Saved tokens are piling up: ${pace}.` : used.low > 1 ? `Saved tokens are running out: ${pace}.` : `Saved tokens ${perHour < 0 ? 'went down' : 'went up'}, but it could be luck: ${pace}.`;
  }
  return { answer, saved: { home, uploads, brought, idle, used, perHour }, island: { bugs: flow('bug'), brought, machines: flow('machine'), vanished: flow('vanished'), people: home, bots: total(uploaded(1), (l) => l.tokens) } };
}

/* ---------- Does bringing tokens in pay off too well? ---------- */
function entry(who: Who, all: LifeSum[], hours: number): Entry {
  const most = MOST[who], mine = all.filter((l) => l.bot === Number(who === 'bots')), options = [...new Set([...(who === 'people' ? ENTRY_OPTIONS : [0]), ...mine.map((l) => l.brought)])].sort((a, b) => a - b);
  const rows = options.map((brought): EntryRow => {
    const l = mine.filter((r) => r.brought === brought), up = l.filter((r) => r.ending === 'uploaded'), lives = total(l, (r) => r.count), uploads = total(up, (r) => r.count), seconds = total(l, (r) => r.seconds);
    // With no uploads, what one could have carried is unknown: assume no more than what was brought.
    const home = scale(countRange(uploads, HAUL_STREAK, most), per(uploads ? total(up, (r) => r.tokens) / uploads : brought, lives));
    return {
      brought, lives, uploads, home, kills: perTenMinutes(total(l, (r) => r.kills), seconds, STREAK, most), deaths: perTenMinutes(total(l.filter((r) => r.ending === 'deleted'), (r) => r.count), seconds, STREAK, most),
      missing: brought && lives && (home.low > brought || home.high < brought) ? 0 : missingFor(uploads, needed('halve', HAUL_STREAK, most), hours),
    };
  });
  if (!hours) return { answer: nobody(who), rows };
  const bold = rows.filter((r) => r.brought && r.lives), base = rows.find((r) => !r.brought), said: string[] = [], sums = (l: EntryRow[]) => list(l.map((r) => String(r.brought)));
  if (who === 'bots' && !bold.length) return { answer: 'Bots never bring tokens, so only people can answer this.', rows };
  const pays = bold.filter((r) => r.home.low > r.brought), costs = bold.filter((r) => r.home.high < r.brought), safer = bold.filter((r) => base && above(base.deaths, r.deaths)), early = rows.filter((r) => r.brought && r.missing !== 0), waits = early.filter((r) => r.missing);
  if (pays.length) said.push(`Yes: those who bring ${sums(pays)} take home more than they brought, on average.`);
  if (safer.length) said.push(`Those who bring ${sums(safer)} are deleted less often, which the design wants to avoid.`);
  if (costs.length) said.push(`Bringing ${sums(costs)} costs more than it gives back, on average, as intended.`);
  const level = bold.filter((r) => !pays.includes(r) && !costs.includes(r) && r.missing === 0);
  if (level.length) said.push(`Whether bringing ${sums(level)} pays is too close to call.`);
  if (early.length) said.push(`Not enough data yet${early.length < rows.length - 1 ? ` on ${sums(early)}` : ''}${waits.length ? `: ${more(Math.max(...waits.map((r) => r.missing!)), who)}` : ''}.`);
  return { answer: said.join(' '), rows };
}

/* ---------- The report ---------- */
/**
 * Reads the last `days` days with data of one version of the balance, by default the latest. Figures of different versions are never added
 * together. It only reads, in one short transaction, so the server keeps writing meanwhile.
 */
export function buildReport(db: DatabaseSync, days: number, version?: number): Report {
  db.exec('BEGIN');
  try {
    const all = db.prepare(`SELECT version, max(day) AS last FROM (${Object.keys(TABLES).map((t) => `SELECT version, day FROM ${t}`).join(' UNION ')}) GROUP BY version ORDER BY version`).all() as { version: number; last: string }[];
    const chosen = version ?? all.at(-1)?.version ?? BALANCE_VERSION, last = all.find((v) => v.version === chosen)?.last ?? '';
    const rows = <T>(table: TableName, keys: string, sums: string) => db.prepare(`SELECT ${keys}, ${sums.split(' ').map((s) => `sum("${s}") AS "${s}"`).join(', ')} FROM ${table} WHERE version = ? AND day > date(?, ?) GROUP BY ${keys} ORDER BY ${keys}`).all(chosen, last, `-${days} days`) as T[];
    const { from } = db.prepare(`SELECT min(day) AS "from" FROM (${Object.keys(TABLES).map((t) => `SELECT day FROM ${t} WHERE version = ?1 AND day > date(?2, ?3)`).join(' UNION ')})`).get(chosen, last, `-${days} days`) as { from: string | null };
    const held = rows<WeaponDay>('t_weapon', 'day, weapon, bot', 'seconds kills deaths'), duels = rows<DuelSum>('t_duel', 'weapon, victim, bot', 'kills'), zones = rows<ZoneDay>('t_zone', 'zone, bot', 'seconds deaths');
    const heat = rows<HeatSum>('t_heat', 'x, y, bot', 'seconds deaths'), flows = rows<{ source: string; tokens: number }>('t_flow', 'source', 'tokens'), lives = rows<LifeSum>('t_life', 'brought, ending, bot', 'count seconds kills tokens');

    const land = measureLand(), hoursOf = (bot: number) => total(held.filter((r) => r.bot === bot), (r) => r.seconds) / HOUR, hours = { people: hoursOf(0), bots: hoursOf(1) };
    const both = <T>(f: (who: Who) => T): Both<T> => ({ people: f('people'), bots: f('bots') });
    return {
      version: chosen, current: BALANCE_VERSION, others: all.map((v) => v.version).filter((v) => v !== chosen), from: from ?? '', to: last, hours,
      weapons: both((who) => weapons(who, held, duels, hours[who])), places: both((who) => places(who, zones, heat, land.zones, hours[who])),
      tokens: tokens(flows, lives, hours.people), entry: both((who) => entry(who, lives, hours[who])),
      grid: { metres: HEAT_CELL_METRES, columns: COLUMNS, rows: ROWS, land: land.land },
    };
  } finally { db.exec('COMMIT'); }
}
