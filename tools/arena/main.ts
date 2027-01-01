/** Makes bots compete to see which ones play better. See `npm run arena -- --help`. */
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { Worker } from 'node:worker_threads';
import { BOT_LEVEL_IDS, BOT_MIX, WEAPON_IDS, type WeaponId } from '@bitlets/shared';
import { contestant, kitOf, noTally, worthOf, type DuelResult, type Job, type Result, type RoomResult, type Tally } from './play.ts';

const HELP = `Makes bots compete to see which ones play better.

  npm run arena                                     the three levels
  npm run arena -- hard hard:dodge=0 --duels 500    is dodging worth it?

Each contestant is a level, perhaps with something changed: see BOT_LEVELS in packages/shared/src/content.ts. Naming one twice gives it twice
as many places in the matches. Without any, they are shared out as in the public ones.

What comes after a + is what it starts each life with in the matches: normal+rifle+light+2patch+60ammo+100tokens, or normal+nothing for a
basic weapon and no more. A weapon may have a trait, such as raygun-long: see TRAITS. Without it, one out of eight starts with a shotgun, as bots do. Duels take no notice of it.

  --duels <n>      fights between each two, with the same weapon and abilities (300)
  --weapon <id>    the weapon of the duels, or two such as knife/raygun that they take in turns. By default, any of the basic ones
  --rooms <n>      whole matches with everybody in them (12)
  --minutes <n>    how long each one lasts (15)
  --size <n>       bits in each one (40)
  --seed <n>       to repeat it with other numbers (1)
  --workers <n>    processors it uses (half of them)
  --details        weapons, armour and abilities, too`;

/** tsx does not reach worker threads by itself. */
const START = `import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(new URL('./worker.ts', import.meta.url).href)}); });`;

/** Shares the jobs between threads. The result does not depend on how many there are. */
async function play(jobs: Job[], workers: number): Promise<Result[]> {
  const results: Result[] = Array(jobs.length), queue = jobs.map((job, i) => ({ job, i })); let done = 0;
  await Promise.all(Array.from({ length: Math.min(workers, jobs.length) }, () => new Promise<void>((ok, fail) => {
    const w = new Worker(START, { eval: true }); let lot: typeof queue = [];
    const next = () => { lot = queue.splice(0, queue[0]?.job.kind === 'duel' ? 10 : 1); if (!lot.length) { void w.terminate(); ok(); return; } w.postMessage(lot.map((l) => l.job)); };
    w.on('message', (r: Result[]) => { r.forEach((x, k) => { results[lot[k]!.i] = x; }); done += r.length; if (process.stderr.isTTY) process.stderr.write(`\r${done} of ${jobs.length} `); next(); });
    w.on('error', fail); next();
  })));
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[K');
  return results;
}

const percent = (n: number) => `${Math.round(n * 100)}%`;
/** Half the width of the range that holds the true share 95 times out of 100. */
const doubt = (p: number, n: number) => 1.96 * Math.sqrt(Math.max(0.25 / n, p * (1 - p)) / n);
function table(head: string[], rows: string[][]) {
  const wide = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length))), line = (r: string[]) => `| ${r.map((c, i) => c.padEnd(wide[i]!)).join(' | ')} |`;
  return [line(head), `|${wide.map((w) => '-'.repeat(w + 2)).join('|')}|`, ...rows.map(line)].join('\n');
}

function duels(all: DuelResult[], names: string[], details: boolean) {
  const used = WEAPON_IDS.filter((w) => all.some((d) => d.weapon === w));
  const share = (list: DuelResult[], a: string) => { const won = list.filter((d) => d.winner && d[d.winner] === a).length, drawn = list.filter((d) => !d.winner).length; return list.length ? (won + drawn / 2) / list.length : 0; };
  const between = (a: string, b: string) => all.filter((d) => (d.a === a && d.b === b) || (d.a === b && d.b === a));
  console.log(`\nDuels won by the one on the left\n\n${table(['', ...names], names.map((a) => [a, ...names.map((b) => { if (a === b) return ''; const l = between(a, b), p = share(l, a); return `${percent(p)} ±${Math.round(doubt(p, l.length) * 100)}`; })]))}`);
  if (!details) return;
  const pairs = names.flatMap((a, i) => names.slice(i + 1).map((b) => [a, b] as const));
  console.log(`\nBy the weapon of the first one\n\n${table(['', ...used, 'nobody wins'], pairs.map(([a, b]) => { const l = between(a, b); return [`${a} against ${b}`, ...used.map((w) => percent(share(l.filter((d) => d.weapon === w), a))), percent(l.filter((d) => !d.winner).length / l.length)]; }))}`);
}

function rooms(all: RoomResult[], names: string[], details: boolean) {
  const sum = Object.fromEntries(names.map((n) => [n, noTally()]));
  for (const r of all) for (const n of names) for (const k of Object.keys(sum[n]!) as (keyof Tally)[]) sum[n]![k] += r.tallies[n]![k];
  const rows = names.map((n) => {
    const t = sum[n]!, per = (v: number, digits = 1) => ((v / t.minutes) * 10).toFixed(digits);
    const each = all.map((r) => (r.tallies[n]!.uploaded / r.tallies[n]!.minutes) * 10), mean = each.reduce((a, b) => a + b, 0) / each.length, off = 1.96 * Math.sqrt(each.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, each.length - 1) / each.length);
    return [n, per(t.kills), per(t.deaths), (t.kills / Math.max(1, t.deaths)).toFixed(2), `${per(t.uploaded, 0)} ±${off.toFixed(0)}`, per(t.uploads, 2), per(t.spent, 0), per(t.byBug), per(t.bigBugs, 2), percent(t.stuck / 60 / t.minutes)];
  });
  console.log(`\nMatches, for each bit every 10 minutes\n\n${table(['', 'Deletes', 'Is deleted', 'Ratio', 'Tokens uploaded', 'Uploads', 'Spends', 'Deleted by bugs', 'Big bugs', 'Stuck'], rows)}\n\n${(all.reduce((n, r) => n + r.load, 0) / all.length).toFixed(3)} ms per step`);
  const kits = names.map((n) => [n, kitOf(n)] as const).filter(([, k]) => k);
  if (kits.length) console.log(`\nWhat they start with, every 10 minutes: what it costs them and what comes back\n\n${table(['', 'Worth', 'Lost with it', 'Things taken home', 'Left over', 'Ends in a minute', 'Seconds a life'], kits.map(([n, k]) => { const t = sum[n]!, per = (v: number) => ((v / t.minutes) * 10).toFixed(0), worth = worthOf(k!) + k!.tokens; return [n, String(worth), per(worth * t.lives), per(t.things), per(t.uploaded + t.things - worth * t.lives), percent(t.early / Math.max(1, t.lives)), ((t.minutes * 60) / Math.max(1, t.lives)).toFixed(0)]; }))}`);
  const pairs: Record<string, number> = {}; for (const r of all) for (const [k, v] of Object.entries(r.between)) pairs[k] = (pairs[k] ?? 0) + v;
  if (kits.length) console.log(`\nHow many times the one on top deletes each one on the left, every 10 minutes\n\n${table(['', ...names], names.map((b) => [b, ...names.map((a) => (((pairs[`${a} > ${b}`] ?? 0) / sum[b]!.minutes) * 10).toFixed(2))]))}`);
  if (!details) return;
  const add = <T extends Record<string, number>>(pick: (r: RoomResult) => Record<string, T>) => { const out: Record<string, T> = {}; for (const r of all) for (const [k, v] of Object.entries(pick(r))) { const o = (out[k] ??= Object.fromEntries(Object.keys(v).map((x) => [x, 0])) as T); for (const x in v) (o as Record<string, number>)[x]! += v[x]!; } return out; };
  const w = add((r) => r.weapons), a = add((r) => r.abilities), p = add((r) => r.armor), total = Object.values(w).reduce((n, x) => n + x.seconds, 0);
  console.log(`\n${table(['Weapon', 'Time held', 'Deletes per 10 min', 'Ratio'], Object.entries(w).map(([k, x]) => [k, percent(x.seconds / total), ((x.kills / x.seconds) * 600).toFixed(1), (x.kills / x.deaths).toFixed(2)]))}`);
  console.log(`\n${table(['Armour', 'Time worn', 'Deletes per 10 min', 'Is deleted'], Object.entries(p).map(([k, x]) => [k, percent(x.seconds / total), ((x.kills / x.seconds) * 600).toFixed(1), ((x.deaths / x.seconds) * 600).toFixed(1)]))}`);
  console.log(`\n${table(['Ability', 'Uses', 'Ends in a deletion'], Object.entries(a).map(([k, x]) => [k, String(x.uses), percent(x.kills / x.uses)]))}`);
}

async function main() {
  const text = { type: 'string' } as const, flag = { type: 'boolean' } as const;
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { duels: text, weapon: text, rooms: text, minutes: text, size: text, seed: text, workers: text, details: flag, help: flag } });
  if (v.help) { console.log(HELP); return; }
  const number = (name: 'duels' | 'rooms' | 'minutes' | 'size' | 'seed' | 'workers', fallback: number, least: number) => { const n = v[name] === undefined ? fallback : Number(v[name]); if (!Number.isInteger(n) || n < least) throw new Error(`--${name} needs a whole number from ${least}`); return n; };
  // Repeating one gives it more places in the matches. By default there are as many of each as in the public ones.
  const everybody = positionals.length ? positionals : BOT_LEVEL_IDS.flatMap((l) => Array<string>(BOT_MIX[l]).fill(l)), names = [...new Set(everybody)]; names.forEach((n) => { contestant(n); kitOf(n); });
  if (names.length < 2) throw new Error('It takes at least two to compete');
  const weapons = v.weapon?.split('/') as WeaponId[] | undefined; for (const w of weapons ?? []) if (!WEAPON_IDS.includes(w)) throw new Error(`There is no weapon called "${w}"`);
  const seed = number('seed', 1, 0) * 1_000_003, minutes = number('minutes', 15, 1), size = number('size', 40, 2), jobs: Job[] = [];
  for (let i = 0; i < number('rooms', 12, 0); i++) jobs.push({ kind: 'room', seed: seed + i, minutes, size, contestants: everybody });
  for (let i = 0; i < number('duels', 300, 0); i++) names.forEach((a, k) => names.slice(k + 1).forEach((b) => jobs.push({ kind: 'duel', seed: seed + i, a, b, ...(weapons ? { weapons } : {}) })));
  const results = await play(jobs, number('workers', Math.max(1, Math.floor(availableParallelism() / 2)), 1));
  const d = results.filter((r) => r.kind === 'duel'), r = results.filter((x) => x.kind === 'room');
  if (d.length) duels(d, names, !!v.details);
  if (r.length) rooms(r, names, !!v.details);
}
main().catch((e: Error) => { console.error(e.message); process.exitCode = 1; });
