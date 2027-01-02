/** Turns the counters of docs/telemetry.md into answers about the balance. The method is explained there too. */
import type { DatabaseSync } from 'node:sqlite';
import { BALANCE_VERSION, ENTRY_OPTIONS, METRE, WEAPON_IDS, WORLD_H, WORLD_W, ZONES, coast, costOf, priceOf, zoneAt, type TokenFlow, type WeaponId, type ZoneId, PRIZED } from '@bitlets/shared';
import { HEAT_CELL_METRES, TABLES, WEEKLY, type TableName } from '../telemetry/schema.ts';
import { hauls, returns, visits, type HaulSum, type Hauls, type Returns, type VisitSum, type Visits } from './stay.ts';
import { CLEAR, MOST_UNCOUNTED, STREAK, UNKNOWN, above, countRange, enough, limitOf, needed, perTenMinutes, ratioRange, scale, streakOf, type Range } from './luck.ts';

const WHO = ['people', 'bots'] as const;
export type Who = (typeof WHO)[number];
type Both<T> = Record<Who, T>;
/**
 * Hours that this group still has to play before the figure means something: 0 when it already does, `null` when nobody has started, and
 * 'people' when more hours would not do, because the people are too few.
 */
type Missing = number | 'people' | null;
/** The most different people counted on one day. 0 when they never reached five, `null` when nobody counted them. */
export type Crowd = number | null;

export interface WeaponRow { id: WeaponId; price: number; people: Crowd; hours: number; kills: number; /** Share of them that were people. */ ofPeople: number | null; deaths: number; /** Deletions per 10 minutes holding it. */ rate: Range; /** Deletions for each time deleted. */ ratio: Range; missing: Missing }
/** Fights won for each one lost, as if both weapons were equally common. */
export interface Duel { weapon: WeaponId; against: WeaponId; fights: number; won: Range }
export interface Weapons { answer: string; rows: WeaponRow[]; duels: Duel[] }
export interface PlaceRow { zone: ZoneId; /** Share of the island. */ land: number; /** Share of the time. */ time: number; /** Time against what its size would give: 1 is the average. */ use: Range; /** Times deleted per 10 minutes there. */ deaths: Range; missing: Missing }
export interface Places { answer: string; rows: PlaceRow[]; heat: { x: number; y: number; seconds: number; deaths: number }[] }
export interface Tokens {
  answer: string;
  /** What people take home and what leaves their accounts, by coming in with tokens or with things from the inventory (`gear`) or by spending on looks and on plots. Things count as what they would sell for. `daily` is the part of what comes home for the first upload of the day, and `bench` what the workbench got. `sold` is what selling in a plot gave back and `tips` what servers gave until they stopped: both come off what leaves. Of what the armoury gets (`arms`) only half leaves then: the other half is what those things would sell for, and leaves with them as `gear`. */
  saved: { home: number; /** The part of it that came from uploading a lot at once. */ bonus: number; daily: number; uploads: number; brought: number; gear: number; looks: number; plots: number; sold: number; tips: number; arms: number; bench: number; /** Leaves for each one that enters. */ used: Range; perHour: number };
  /** Every token that came to the island or left it, by whose it was. Only from the days when that was told. */
  island: Both<Record<OnIsland, number>>;
}
/** What `t_flow` has on the island. The rest happens in the accounts. */
export type OnIsland = Exclude<TokenFlow, 'looks' | 'gear' | 'plot' | 'plot_sale' | 'tip' | 'armory' | 'bonus' | 'prize' | 'refund' | 'bench' | 'daily'>;
export interface EntryRow { /** Up to that much, and more than in the row before. */ brought: number; /** What they really brought. */ average: number; lives: number; uploads: number; /** Tokens taken home per life, counting those that end in nothing. */ home: Range; kills: Range; deaths: Range; missing: Missing }
export interface Entry { answer: string; rows: EntryRow[] }

export interface Report {
  version: number; /** The version the game is on now. */ current: number; /** Others with data. */ others: number[];
  from: string; to: string; hours: Both<number>;
  people: Crowd;
  /** First day that counted people and told theirs from what is of bots, and whether there are days from before. */
  apart: { since: string | null; before: boolean };
  weapons: Both<Weapons>; places: Both<Places>; tokens: Tokens; entry: Both<Entry>; hauls: Both<Hauls>; visits: Visits; /** Null when it has not been given the accounts. */ returns: Returns | null;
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
const missingFor = (have: number, need: number, hours: number): Missing => (have >= need ? 0 : !have ? null : need === Infinity ? 'people' : hours * (need / have - 1));
const counted = (n: Crowd) => (n ? `the most counted is ${n}` : 'there have been fewer than five');
const UNCOUNTED = 'Nothing can be said: on those days nobody counted how many people were behind these figures.';
/** What has to happen before the rest can be told, when a figure is compared with half of it. */
const waitFor = (l: Missing[], who: Who, crowd: Crowd, on = '') => {
  if (l.includes('people')) return `Not enough people yet${on}: it takes ${enough('halve')} different ones on the same day, and ${counted(crowd)}.`;
  const hours = l.filter((m) => typeof m === 'number'); return `Not enough data yet${on}${hours.length ? `: ${more(Math.max(...hours), who)}` : ''}.`;
};
/** Nobody counts how many people there are in each zone or bring tokens. */
const limitFor = (who: Who, crowd: Crowd) => (who === 'bots' ? Infinity : Math.min(MOST_UNCOUNTED, limitOf(crowd)));
const nobody = (who: Who) => (who === 'people' ? 'Nobody has played yet.' : 'No bots have played.');

/* ---------- Is a weapon too strong? ---------- */
type WeaponDay = { day: string; weapon: WeaponId; bot: number; seconds: number; kills: number; deaths: number };
type DuelSum = { weapon: WeaponId; victim: WeaponId; bot: number; victim_bot: number; kills: number };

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

function weapons(who: Who, all: WeaponDay[], sums: DuelSum[], hours: number, crowds: Map<WeaponId, Crowd>): Weapons {
  const bot = Number(who === 'bots'), crowd = (id: WeaponId) => (bot ? null : crowds.get(id) ?? null), limit = (id: WeaponId) => (bot ? Infinity : limitOf(crowd(id)));
  const victims = (id: WeaponId, bots: number) => total(sums.filter((s) => s.bot === bot && s.weapon === id && s.victim_bot === bots), (s) => s.kills);
  const of = (id: WeaponId) => { const l = all.filter((r) => r.weapon === id && r.bot === bot); return { days: l, seconds: total(l, (r) => r.seconds), kills: total(l, (r) => r.kills), deaths: total(l, (r) => r.deaths) }; };
  const used = WEAPON_IDS.map((id) => ({ id, ...of(id) }));
  // Streaks are measured on all weapons at once: the days of a single one are too few to know.
  const rateStreak = streakOf(used.map((w) => w.days.map((d) => { const expected = per(w.kills, w.seconds) * d.seconds; return { got: d.kills, expected, variance: expected }; })));
  const ratioStreak = streakOf(used.map((w) => { const p = per(w.kills, w.kills + w.deaths); return w.days.map((d) => { const expected = p * (d.kills + d.deaths); return { got: d.kills, expected, variance: expected * (1 - p) }; }); }));
  const rows = used.map(({ id, seconds, kills, deaths }): WeaponRow => ({
    id, price: priceOf(id) ?? 0, people: crowd(id), hours: seconds / HOUR, kills, ofPeople: victims(id, 0) + victims(id, 1) ? victims(id, 0) / (victims(id, 0) + victims(id, 1)) : null, deaths,
    rate: perTenMinutes(kills, seconds, rateStreak, limit(id)), ratio: ratioRange(kills, deaths, ratioStreak, limit(id)), missing: missingFor(kills, needed('compare', rateStreak, limit(id)), hours),
  })).sort((a, b) => b.rate.value - a.rate.value);

  const duels = rows.flatMap(({ id: a }) => rows.filter((r) => r.id !== a).map(({ id: b }): Duel => {
    const kills = (x: WeaponId, y: WeaponId) => total(sums.filter((s) => s.bot === bot && s.weapon === x && s.victim === y), (s) => s.kills);
    const won = kills(a, b), lost = kills(b, a), common = (id: WeaponId) => per(of(id).seconds, total(all.filter((r) => r.weapon === id), (r) => r.seconds));
    // The victim can be anybody. People meet many bots with pistols and few with rayguns, and that must not look like merit.
    return { weapon: a, against: b, fights: won + lost, won: common(a) && common(b) ? scale(ratioRange(won, lost, STREAK, Math.min(limit(a), limit(b))), common(b) / common(a)) : UNKNOWN };
  }));
  return { answer: !hours ? nobody(who) : !bot && rows.every((r) => r.people === null) ? UNCOUNTED : weaponAnswer(who, rows, duels), rows, duels };
}

function weaponAnswer(who: Who, rows: WeaponRow[], duels: Duel[]): string {
  const said: string[] = [], cost = (a: WeaponRow, b: WeaponRow) => (a.price < b.price ? 'which costs more' : a.price ? 'which costs the same' : 'and both are free');
  for (const a of rows) for (const b of rows) {
    if (a === b || a.price > b.price) continue;
    const what = advantage(a, b, duels);
    if (what) said.push(`The ${a.id} ${SAYS[what]} the ${b.id}, ${cost(a, b)}.`);
    else if (wasted(b, a, duels)) said.push(`The ${b.id} costs more than the ${a.id} and does no better.`);
  }
  const hoursOf = (r: WeaponRow) => (typeof r.missing === 'number' ? r.missing : 0);
  const ready = rows.filter((r) => r.missing === 0), started = rows.filter((r) => hoursOf(r)).sort((a, b) => hoursOf(a) - hoursOf(b)), few = rows.filter((r) => r.missing === 'people').sort((a, b) => (b.people ?? 0) - (a.people ?? 0)), unseen = rows.filter((r) => r.missing === null), names = (l: WeaponRow[]) => list(l.map((r) => `the ${r.id}`));
  if (ready.length < 2 && !said.length) {
    // The rarest weapon can take months. What matters at first is when two can be compared.
    const first = [...ready, ...started].slice(0, 2), second = few[1 - first.length];
    if (first.length === 2) return `Not enough data yet: ${more(hoursOf(first[1]!), who)} to compare ${names(first)}.`;
    return second ? `Not enough people yet: comparing two weapons takes ${enough('compare')} different ones with each on the same day, and with the ${second.id} ${counted(second.people)}.` : 'Not enough data yet.';
  }
  if (!said.length) said.push(ready.length < rows.length ? `Nothing is out of place between ${names(ready)}.` : 'No weapon is out of place for its price.');
  if (started.length) said.push(`Not enough data yet on ${list(started.map((r) => `the ${r.id} (${more(hoursOf(r), who)})`))}.`);
  if (few.length) said.push(`Not enough people yet with ${names(few)}.`);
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

function places(who: Who, all: ZoneDay[], heat: HeatSum[], zones: Map<ZoneId, number>, hours: number, crowd: Crowd): Places {
  const bot = Number(who === 'bots'), most = limitFor(who, crowd), surface = [...zones.values()].reduce((a, b) => a + b, 0), time = hours * HOUR;
  const rows = ZONES.filter((z) => zones.has(z)).map((zone): PlaceRow => {
    const days = all.filter((r) => r.zone === zone && r.bot === bot), seconds = total(days, (r) => r.seconds), deaths = total(days, (r) => r.deaths), land = zones.get(zone)! / surface, expected = (time * land) / VISIT, use = expected ? scale(countRange(seconds / VISIT, STREAK, most), 1 / expected) : UNKNOWN;
    return { zone, land, time: per(seconds, time), use, deaths: perTenMinutes(deaths, seconds, STREAK, most), missing: use.low > 0.5 || use.high < 0.5 ? 0 : missingFor(expected, needed('halve', STREAK, most), hours) };
  }).sort((a, b) => a.use.value - b.use.value);
  const empty = rows.filter((r) => r.use.high < 0.5), early = rows.filter((r) => r.missing), said: string[] = [], few = (z: PlaceRow[]) => list(z.map((r) => r.zone));
  if (empty.length) said.push(`The ${few(empty)} ${empty.length === 1 ? 'gets' : 'get'} less than half the time that ${empty.length === 1 ? 'its' : 'their'} size would give.`);
  else if (!early.length) said.push('No zone is empty.');
  if (early.length) said.push(waitFor(early.map((r) => r.missing), who, crowd, early.length < rows.length ? ` on the ${few(early)}` : ''));
  return { answer: !hours ? nobody(who) : !bot && crowd === null ? UNCOUNTED : said.join(' '), rows, heat: heat.filter((h) => h.bot === bot).map(({ x, y, seconds, deaths }) => ({ x, y, seconds, deaths })) };
}

/* ---------- Are there too many tokens? ---------- */
type LifeSum = { brought: number; ending: string; bot: number; count: number; seconds: number; kills: number; tokens: number };

type FlowSum = { source: TokenFlow; bot: number; tokens: number };
const ISLAND = ['bug', 'entry', 'start', 'sale', 'machine', 'vanished', 'removed', 'upload'] as const satisfies readonly OnIsland[];
type RoundSum = { place: number; count: number; tokens: number };
function tokens(flows: FlowSum[], lives: LifeSum[], rounds: RoundSum[], hours: number, crowd: Crowd): Tokens {
  // Bots never bring anything and have no accounts, so in these there is nothing to tell apart.
  const flow = (s: 'entry' | Exclude<TokenFlow, OnIsland>) => total(flows.filter((f) => f.source === s), (f) => f.tokens), most = limitFor('people', crowd), saves = lives.filter((l) => l.bot === 0 && (l.ending === 'uploaded' || l.ending === 'stopped'));
  const bonus = flow('bonus'), daily = flow('daily'), bench = flow('bench'), /* Of an elimination, those with a prize and those who left in time take something home. */ rounded = rounds.filter((r) => r.place <= PRIZED), home = total(saves, (l) => l.tokens) + total(rounded, (r) => r.tokens) + bonus + flow('prize') + flow('refund') + daily, uploads = total(saves, (l) => l.count) + total(rounded, (r) => r.count), brought = flow('entry'), gear = flow('gear'), looks = flow('looks'), plots = flow('plot'), sold = flow('plot_sale'), tips = flow('tip'), arms = flow('armory'), out = brought + gear + looks + plots + bench + arms / 2 - sold - tips, range = scale(countRange(uploads, HAUL_STREAK, most), per(home, uploads));
  const used: Range = home ? { value: out / home, low: out / range.high, high: range.low ? out / range.low : Infinity } : UNKNOWN, perHour = per(home - out, hours);
  const missing = used.high < 1 || used.low > 1 ? 0 : missingFor(uploads, needed('halve', HAUL_STREAK, most), hours), raygun = costOf('raygun', 'machine')!;
  let answer = nobody('people');
  if (hours && crowd === null) answer = UNCOUNTED;
  else if (hours && missing !== 0) answer = missing === null ? 'Not enough data yet, because no person has uploaded.' : waitFor([missing], 'people', crowd);
  else if (hours) {
    const pace = `${Math.abs(Math.round(perHour)).toLocaleString('en')} ${perHour < 0 ? 'fewer' : 'more'} for each hour played, and a raygun costs ${raygun}`;
    answer = used.high < 1 ? `Saved tokens are piling up: ${pace}.` : used.low > 1 ? `Saved tokens are running out: ${pace}.` : `Saved tokens ${perHour < 0 ? 'went down' : 'went up'}, but it could be luck: ${pace}.`;
  }
  const island = (bot: number) => Object.fromEntries(ISLAND.map((s) => [s, total(flows.filter((f) => f.source === s && f.bot === bot), (f) => f.tokens)])) as Record<OnIsland, number>;
  return { answer, saved: { home, bonus, daily, uploads, brought, gear, looks, plots, sold, tips, arms, bench, used, perHour }, island: { people: island(0), bots: island(1) } };
}

/* ---------- Does bringing tokens in pay off too well? ---------- */
/** What comes from the inventory is worth any amount, so each life goes to the first of the options of the menu that covers it. */
const upTo = (brought: number) => ENTRY_OPTIONS.find((n) => n >= brought) ?? brought;
function entry(who: Who, all: LifeSum[], hours: number, crowd: Crowd): Entry {
  // A life cut short by the end of the match says nothing about how it would have gone.
  const most = limitFor(who, crowd), mine = all.filter((l) => l.bot === Number(who === 'bots') && l.ending !== 'stopped'), options = [...new Set([...(who === 'people' ? ENTRY_OPTIONS : [0]), ...mine.map((l) => upTo(l.brought))])].sort((a, b) => a - b);
  const rows = options.map((brought): EntryRow => {
    const l = mine.filter((r) => upTo(r.brought) === brought), up = l.filter((r) => r.ending === 'uploaded'), lives = total(l, (r) => r.count), uploads = total(up, (r) => r.count), seconds = total(l, (r) => r.seconds), average = per(total(l, (r) => r.brought * r.count), lives);
    // With no uploads, what one could have carried is unknown: assume no more than what was brought.
    const home = scale(countRange(uploads, HAUL_STREAK, most), per(uploads ? total(up, (r) => r.tokens) / uploads : average, lives));
    return {
      brought, average, lives, uploads, home, kills: perTenMinutes(total(l, (r) => r.kills), seconds, STREAK, most), deaths: perTenMinutes(total(l.filter((r) => r.ending === 'deleted'), (r) => r.count), seconds, STREAK, most),
      missing: brought && lives && (home.low > average || home.high < average) ? 0 : missingFor(uploads, needed('halve', HAUL_STREAK, most), hours),
    };
  });
  if (!hours) return { answer: nobody(who), rows };
  const bold = rows.filter((r) => r.brought && r.lives), base = rows.find((r) => !r.brought), said: string[] = [], sums = (l: EntryRow[]) => list(l.map((r) => String(r.brought)));
  if (who === 'bots' && !bold.length) return { answer: 'Bots never bring tokens, so only people can answer this.', rows };
  if (who === 'people' && crowd === null) return { answer: UNCOUNTED, rows };
  const pays = bold.filter((r) => r.home.low > r.average), costs = bold.filter((r) => r.home.high < r.average), safer = bold.filter((r) => base && above(base.deaths, r.deaths)), early = rows.filter((r) => r.brought && r.missing !== 0);
  if (pays.length) said.push(`Yes: those who bring ${sums(pays)} take home more than they brought, on average.`);
  if (safer.length) said.push(`Those who bring ${sums(safer)} are deleted less often, which the design wants to avoid.`);
  if (costs.length) said.push(`Bringing ${sums(costs)} costs more than it gives back, on average, as intended.`);
  const level = bold.filter((r) => !pays.includes(r) && !costs.includes(r) && r.missing === 0);
  if (level.length) said.push(`Whether bringing ${sums(level)} pays is too close to call.`);
  if (early.length) said.push(waitFor(early.map((r) => r.missing), who, crowd, early.length < rows.length - 1 ? ` on ${sums(early)}` : ''));
  return { answer: said.join(' '), rows };
}

/* ---------- The report ---------- */
/**
 * Reads the last `days` days with data of one version of the balance, by default the latest. Figures of different versions are never added
 * together. It only reads, in one short transaction, so the server keeps writing meanwhile.
 */
export function buildReport(db: DatabaseSync, days: number, version?: number, accounts: DatabaseSync | null = null): Report {
  // The Monday of a week is not a day with data.
  const daily = (Object.keys(TABLES) as TableName[]).filter((t) => !WEEKLY.has(t));
  db.exec('BEGIN');
  try {
    const all = db.prepare(`SELECT version, max(day) AS last FROM (${daily.map((t) => `SELECT version, day FROM ${t}`).join(' UNION ')}) GROUP BY version ORDER BY version`).all() as { version: number; last: string }[];
    const chosen = version ?? all.at(-1)?.version ?? BALANCE_VERSION, last = all.find((v) => v.version === chosen)?.last ?? '';
    const rows = <T>(table: TableName, keys: string, sums: string, back = days) => db.prepare(`SELECT ${keys}, ${sums.split(' ').map((s) => `sum("${s}") AS "${s}"`).join(', ')} FROM ${table} WHERE version = ? AND day > date(?, ?) GROUP BY ${keys} ORDER BY ${keys}`).all(chosen, last, `-${back} days`) as T[];
    const { from } = db.prepare(`SELECT min(day) AS "from" FROM (${daily.map((t) => `SELECT day FROM ${t} WHERE version = ?1 AND day > date(?2, ?3)`).join(' UNION ')})`).get(chosen, last, `-${days} days`) as { from: string | null };
    const held = rows<WeaponDay>('t_weapon', 'day, weapon, bot', 'seconds kills deaths'), duels = rows<DuelSum>('t_duel', 'weapon, victim, bot, victim_bot', 'kills'), zones = rows<ZoneDay>('t_zone', 'zone, bot', 'seconds deaths');
    const heat = rows<HeatSum>('t_heat', 'x, y, bot', 'seconds deaths'), flows = rows<FlowSum>('t_flow', 'source, bot', 'tokens'), lives = rows<LifeSum>('t_life', 'brought, ending, bot', 'count seconds kills tokens');
    const rounds = rows<RoundSum & { bot: number }>('t_round', 'place, bot', 'count tokens').filter((r) => r.bot === 0);
    // A week counts if any of its days is in the period, and its Monday may be up to six days before.
    const won = rows<HaulSum>('t_haul', 'won, ending, bot', 'count', days + 6), came = rows<VisitSum>('t_visit', 'life, uploaded, ending', 'count', days + 6);

    const period = 'WHERE version = ?1 AND day > date(?2, ?3)', of = [chosen, last, `-${days} days`] as const;
    const crowds = new Map((db.prepare(`SELECT weapon, max(people) AS people FROM t_weapon ${period} AND bot = 0 GROUP BY weapon`).all(...of) as { weapon: WeaponId; people: Crowd }[]).map((r) => [r.weapon, r.people]));
    const known = [...crowds.values()].filter((n) => n !== null), crowd: Crowd = known.length ? Math.max(...known) : null;
    const { since, before } = db.prepare(`SELECT min(day) FILTER (WHERE told) AS since, count(*) FILTER (WHERE NOT told) AS before FROM (
      SELECT day, people IS NOT NULL AS told FROM t_weapon ${period} AND bot = 0 UNION SELECT day, bot >= 0 FROM t_flow ${period} UNION SELECT day, victim_bot >= 0 FROM t_duel ${period})`).get(...of) as { since: string | null; before: number };

    const land = measureLand(), hoursOf = (bot: number) => total(held.filter((r) => r.bot === bot), (r) => r.seconds) / HOUR, hours = { people: hoursOf(0), bots: hoursOf(1) };
    const both = <T>(f: (who: Who) => T): Both<T> => ({ people: f('people'), bots: f('bots') });
    return {
      version: chosen, current: BALANCE_VERSION, others: all.map((v) => v.version).filter((v) => v !== chosen), from: from ?? '', to: last, hours, people: crowd, apart: { since, before: before > 0 },
      weapons: both((who) => weapons(who, held, duels, hours[who], crowds)), places: both((who) => places(who, zones, heat, land.zones, hours[who], crowd)),
      tokens: tokens(flows, lives, rounds, hours.people, crowd), entry: both((who) => entry(who, lives, hours[who], crowd)),
      hauls: both((who) => hauls(won, who === 'people' ? 0 : 1)), visits: visits(came), returns: accounts && returns(accounts),
      grid: { metres: HEAT_CELL_METRES, columns: COLUMNS, rows: ROWS, land: land.land },
    };
  } finally { db.exec('COMMIT'); }
}
