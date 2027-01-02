/** Fills a server with simulated players and reports how it copes. See `npm run loadtest -- --help`. */
import { parseArgs } from 'node:util';
import { withLocalServer, type LocalServer } from './local.ts';
import { FakePlayer, newTally } from './player.ts';

const HELP = `Fills a Bitlets server with simulated players and reports how it copes.

  --local                start a temporary server here and measure its CPU and memory
  --url <ws://...>       where to connect without --local (ws://localhost:8080/ws)
  --players <n>          how many (50)
  --seconds <n>          how long to measure, once everybody is in (30)
  --per-second <n>       connections opened each second (25)
  --json                 print the figures as JSON
  --i-own-this-server    needed for anything but localhost

Limits. The command fails when one is exceeded:
  --max-p95 <ms>         95th percentile gap between snapshots
  --max-p99 <ms>         99th percentile gap between snapshots
  --max-bytes <n>        bytes received per second by each player
  --min-snapshots <n>    snapshots received per second by each player
  --max-errors <n>       refused, failed or dropped connections (0)

For an existing server, set MAX_PER_ADDRESS high enough for all the players. Each room takes ROOM_SIZE players.`;

class Misuse extends Error {}
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];
const wait = (seconds: number) => new Promise((ok) => setTimeout(ok, seconds * 1000));
const round = (n: number, digits = 1) => Number(n.toFixed(digits));

function readOptions(args: string[]) {
  const text = { type: 'string' } as const, flag = { type: 'boolean' } as const;
  let given; try {
    given = parseArgs({ args, options: { local: flag, url: text, players: text, seconds: text, 'per-second': text, json: flag, 'i-own-this-server': flag, help: flag, 'max-p95': text, 'max-p99': text, 'max-bytes': text, 'min-snapshots': text, 'max-errors': text } }).values;
  } catch (e) { throw new Misuse((e as Error).message); }
  const number = <T>(name: 'players' | 'seconds' | 'per-second' | 'max-p95' | 'max-p99' | 'max-bytes' | 'min-snapshots' | 'max-errors', fallback: T, least = 0) => {
    const v = given[name]; if (v === undefined) return fallback;
    const n = Number(v); if (v.trim() === '' || !Number.isFinite(n) || n < least) throw new Misuse(`--${name} needs a number, got "${v}"`);
    return n;
  };
  if (given.local && given.url !== undefined) throw new Misuse('Choose either --local or --url');
  const address = given.url ?? 'ws://localhost:8080/ws';
  if (!URL.canParse(address) || !/^wss?:$/.test(new URL(address).protocol)) throw new Misuse(`--url needs an address like ws://localhost:8080/ws, got "${address}"`);
  const url = new URL(address);
  // Pointed at somebody else's server, this is an attack.
  if (!LOCAL.includes(url.hostname) && !given['i-own-this-server']) throw new Misuse(`${url.hostname} is not this computer. If the server is yours, add --i-own-this-server`);
  return {
    url, local: !!given.local, help: !!given.help, json: !!given.json, players: Math.floor(number('players', 50, 1)), seconds: number('seconds', 30, 1), perSecond: number('per-second', 25, 0.1),
    maxP95: number('max-p95', null), maxP99: number('max-p99', null), maxBytes: number('max-bytes', null), minSnapshots: number('min-snapshots', null), maxErrors: number('max-errors', 0),
  };
}

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? Infinity;

/** Milliseconds of work per tick, as the server itself reports them. Null when it does not. */
async function tickTime(url: URL): Promise<number | null> {
  try {
    const health = new URL('/healthz', url); health.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
    const { tickMs } = (await (await fetch(health, { signal: AbortSignal.timeout(2000) })).json()) as { tickMs?: unknown };
    return typeof tickMs === 'number' ? tickMs : null;
  } catch { return null; }
}

async function measure(o: ReturnType<typeof readOptions>, server?: LocalServer) {
  const url = server?.url ?? o.url;
  const tally = newTally(), players: FakePlayer[] = [], ticks: number[] = [];
  for (let i = 0; i < o.players; i++) { players.push(new FakePlayer(url.href, i + 1, tally)); await wait(1 / o.perSecond); }
  // The last ones need a moment to get in.
  await wait(1.5);
  if (server) await server.start();
  tally.recording = true;
  const start = performance.now(), idle = performance.eventLoopUtilization();
  while (performance.now() - start < o.seconds * 1000) { await wait(Math.min(1, o.seconds)); const t = await tickTime(url); if (t !== null) ticks.push(t); }
  const seconds = (performance.now() - start) / 1000, busy = performance.eventLoopUtilization(idle).utilization, playing = players.filter((p) => p.playing).length;
  // Freeze the last gaps now. Wait for the reading before any departures can add to the server's work.
  const reading = server?.finish();
  if (reading) for (const p of players) p.stop();
  const usage = reading && await reading;
  for (const p of players) p.leave();
  tally.recording = false;
  const gaps = tally.gaps.sort((a, b) => a - b), each = (n: number) => n / seconds / o.players;
  await wait(0.3);
  return {
    players: playing, seconds: round(seconds), snapshots: round(each(tally.snapshots), 2), p95: round(percentile(gaps, 0.95)), p99: round(percentile(gaps, 0.99)), worst: round(gaps.at(-1) ?? Infinity),
    received: Math.round(each(tally.received)), sent: Math.round(each(tally.sent)), tickMs: ticks.length ? percentile(ticks.sort((a, b) => a - b), 0.5) : null,
    errors: Object.fromEntries(tally.errors), busy: round(busy * 100, 0), server: usage,
  };
}
type Result = Awaited<ReturnType<typeof measure>>;

function describe(r: Result, o: ReturnType<typeof readOptions>) {
  const errors = Object.entries(r.errors).map(([why, n]) => `${n} × ${why}`).join(', ') || 'none';
  const advice = o.local ? 'Try fewer players, or run the server separately and use --url.' : 'Run several copies with fewer players each.';
  return [
    `${r.players} of ${o.players} players, measured for ${r.seconds} s`,
    `  snapshots per second     ${r.snapshots} each`,
    `  gap between snapshots    ${Number.isFinite(r.worst) ? `p95 ${r.p95} ms, p99 ${r.p99} ms, worst ${r.worst} ms` : 'none arrived'}`,
    `  received per second      ${r.received} bytes each`,
    `  sent per second          ${r.sent} bytes each`,
    `  errors                   ${errors}`,
    `  server                   ${r.tickMs === null ? 'does not say how long a tick takes' : `${r.tickMs} ms of work per tick, of ${round(1000 / 60)} available`}`,
    ...(r.server ? [`  server CPU               ${r.server.cpuPercent}% of one core`, `  server memory            ${r.server.peakRssMiB} MiB highest observed RSS`] : []),
    ...(r.busy > 70 ? [`  This tool was busy ${r.busy}% of the time: the gaps may be its own fault. ${advice}`] : []),
  ].join('\n');
}

const exceeded = (r: Result, o: ReturnType<typeof readOptions>) => [
  o.maxP95 !== null && r.p95 > o.maxP95 && `p95 gap ${r.p95} ms, over ${o.maxP95}`,
  o.maxP99 !== null && r.p99 > o.maxP99 && `p99 gap ${r.p99} ms, over ${o.maxP99}`,
  o.maxBytes !== null && r.received > o.maxBytes && `${r.received} bytes per second, over ${o.maxBytes}`,
  o.minSnapshots !== null && r.snapshots < o.minSnapshots && `${r.snapshots} snapshots per second, under ${o.minSnapshots}`,
  Object.values(r.errors).reduce((n, v) => n + v, 0) > o.maxErrors && `more than ${o.maxErrors} errors`,
].filter((x) => x !== false);

try {
  const o = readOptions(process.argv.slice(2));
  if (o.help) console.log(HELP);
  else {
    const r = o.local ? await withLocalServer(o.players, (server) => measure(o, server)) : await measure(o);
    const over = exceeded(r, o);
    console.log(o.json ? JSON.stringify(r) : describe(r, o));
    for (const line of over) console.error(`Limit exceeded: ${line}`);
    process.exit(over.length ? 1 : 0);
  }
} catch (e) {
  if (!(e instanceof Misuse)) throw e;
  console.error(`${e.message}\nRun with --help to see the options.`); process.exitCode = 2;
}
