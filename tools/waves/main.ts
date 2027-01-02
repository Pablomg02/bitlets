/** Plays rounds of defending a plot, to see how far one gets with what there is at home. See `npm run waves -- --help`. */
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { isDefence, type DefenceId } from '@bitlets/shared';
import { PLAYERS, plotWith, round, type PlayerId } from './play.ts';

const HELP = `Plays rounds of defending a plot against the waves.

  npm run waves                                  the plots of docs/design.md
  npm run waves -- 20000:3000 0:0 --players good   a plot of 20,000 tokens with 3,000 more in defences, and an empty one

  --rounds <n>     of each (20)
  --players <ids>  away, learning and good (all)
  --only <ids>     buys only those defences: turret, mortar, captcha`;
/** Tokens that are in the plot and in its defences, by day, for somebody who puts a tenth of what they earn into them. */
const PLOTS = [[0, 0], [0, 500], [1500, 300], [5000, 800], [22_000, 2500], [45_000, 5000], [67_000, 7500], [135_000, 15_000], [135_000, 50_000], [600_000, 120_000], [600_000, 330_000]] as const;
interface Job { tokens: number; defences: number; who: PlayerId; seed: number; only?: DefenceId[] | undefined }
interface Played { held: number; seconds: number; broken: number; posts: number; ms: number; /** The same day, with what broke in the first one missing. */ again: number }
const START = `import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(import.meta.url)}); });`;

if (!isMainThread) parentPort!.on('message', ({ tokens, defences, who, seed, only }: Job) => { const plot = plotWith(tokens, defences, seed, only), t = performance.now(), r = round(plot, PLAYERS[who], seed), ms = performance.now() - t; parentPort!.postMessage({ held: r.held, seconds: r.seconds, broken: r.broken.length, posts: r.posts, ms, again: round(plot, PLAYERS[who], seed + 500, r.broken).held } satisfies Played); });
else {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { rounds: { type: 'string', default: '20' }, players: { type: 'string', default: 'away,learning,good' }, only: { type: 'string' }, help: { type: 'boolean' } } }); if (o.help) { console.log(HELP); process.exit(); }
  const plots = positionals.length ? positionals.map((p) => p.split(':').map(Number) as [number, number]) : PLOTS, who = o.players.split(',').filter((p): p is PlayerId => p in PLAYERS), only = o.only?.split(',').filter((d): d is DefenceId => isDefence(d as DefenceId)), n = Number(o.rounds);
  const jobs: Job[] = plots.flatMap(([tokens, defences]) => who.flatMap((w) => Array.from({ length: n }, (_, i) => ({ tokens, defences, who: w, seed: 1 + i, only })))), out: Played[] = []; let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.ceil(availableParallelism() / 2)) }, () => new Promise<void>((ok, fail) => { const w = new Worker(START, { eval: true }); let mine = -1; const go = () => { mine = next++; if (mine >= jobs.length) { void w.terminate(); ok(); } else w.postMessage(jobs[mine]); }; w.on('message', (r) => { out[mine] = r; go(); }); w.on('error', fail); go(); })));
  const mid = (list: number[], q = 0.5) => [...list].sort((a, b) => a - b)[Math.floor(q * (list.length - 1))]!; console.log(`| In the plot | In defences | They | Waves held: half of the rounds between | Middle | Minutes | Broken | Second round of the day | us a step |\n|---|---|---|---|---|---|---|---|---|`);
  plots.forEach(([tokens, defences], p) => who.forEach((w, k) => { const at = (p * who.length + k) * n, l = out.slice(at, at + n), of = (f: (r: (typeof l)[number]) => number) => l.map(f); console.log(`| ${tokens} | ${defences} | ${w} | ${mid(of((r) => r.held), 0.25)} to ${mid(of((r) => r.held), 0.75)} | ${mid(of((r) => r.held))} | ${(mid(of((r) => r.seconds)) / 60).toFixed(1)} | ${mid(of((r) => r.broken))} of ${mid(of((r) => r.posts))} | ${mid(of((r) => r.again))} | ${((l.reduce((m, r) => m + r.ms, 0) * 1000) / l.reduce((m, r) => m + r.seconds * 60, 0)).toFixed(1)} |`); }));
}
