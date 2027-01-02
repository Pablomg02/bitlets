import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { readConfig } from '../../packages/server/src/config.ts';
import { startServer, type RunningServer } from '../../packages/server/src/server.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-load-')); let server: RunningServer, url: string;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_ROOMS: '2', MAX_PER_ADDRESS: '100' }, dir)); url = `ws://localhost:${server.port}/ws`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const runIn = (env: NodeJS.ProcessEnv, ...args: string[]) => new Promise<{ code: number | null; out: string; err: string }>((done) => {
  const child = spawn(process.execPath, ['--import', 'tsx', join(import.meta.dirname, 'main.ts'), ...args], { env }); let out = '', err = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; }); child.on('close', (code) => done({ code, out, err }));
});
const loadtest = (...args: string[]) => runIn(process.env, ...args);

test('measures a server full of players that really play', async () => {
  const moved = new Set<number>(), watch = setInterval(() => { for (const r of server.rooms.rooms.values()) for (const p of r.players) if (Math.hypot(p.bit.vx, p.bit.vy) > 50) moved.add(p.bit.id); }, 50);
  const { code, out } = await loadtest('--url', url, '--players', '10', '--seconds', '2', '--per-second', '50', '--json'); clearInterval(watch);
  const r = JSON.parse(out); assert.equal(code, 0); assert.equal(r.players, 10); assert.deepEqual(r.errors, {});
  assert.ok(!('server' in r), 'the report from an existing server stays the same');
  assert.ok(r.snapshots > 8 && r.snapshots < 22, `${r.snapshots} snapshots per second`); assert.ok(r.p95 >= 40 && r.p95 <= r.p99 && r.received > 500 && r.sent > 100 && r.tickMs !== null);
  assert.ok(moved.size >= 8, `${moved.size} moved`); await new Promise((ok) => setTimeout(ok, 100)); assert.equal(server.rooms.playerCount, 0, 'nobody is left behind');
});

test('fails when a limit is exceeded or somebody does not get in', async () => {
  const slow = await loadtest('--url', url, '--players', '2', '--seconds', '1', '--max-p99', '1'); assert.equal(slow.code, 1); assert.match(slow.err, /p99 gap .* over 1$/m);
  const full = await loadtest('--url', url, '--players', '20', '--seconds', '1', '--per-second', '100'); assert.equal(full.code, 1); assert.match(full.out, /16 of 20 players[^]*4 × refused: full/);
});

test('refuses to attack other computers', async () => {
  for (const host of ['example.com', 'localhost.example.com', '10.0.0.1']) { const r = await loadtest('--url', `ws://${host}/ws`); assert.equal(r.code, 2); assert.match(r.err, /is not this computer/); }
  assert.equal((await loadtest('--players', 'many')).code, 2);
  const mixed = await loadtest('--local', '--url', url, '--i-own-this-server');
  assert.equal(mixed.code, 2); assert.match(mixed.err, /either --local or --url/);
});

test('a local run builds outside the project and removes its server and data, including when a limit fails', async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), 'bitlets local test-'));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const tmp = relative(process.cwd(), scratch);
  const env = { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp, VERSION: 'invalid', DATA_DIR: join(scratch, 'host'), PORT: 'invalid', SECRET_KEY: 'too short', MAX_PER_ADDRESS: '1' };
  const local = (...args: string[]) => runIn(env, '--local', '--players', '2', '--seconds', '1', ...args);
  const leftovers = () => readdirSync(scratch).filter((file) => file === 'host' || file.startsWith('bitlets-loadtest-'));

  const json = await local('--json'); assert.equal(json.code, 0, json.err); assert.doesNotMatch(json.err, /Telemetry stopped|could not be emptied/);
  const r = JSON.parse(json.out); assert.equal(r.players, 2); assert.deepEqual(r.errors, {});
  assert.ok(r.server.cpuPercent > 0 && r.server.peakRssMiB > 0); assert.deepEqual(leftovers(), []);

  const limited = await local('--min-snapshots', '1000'); assert.equal(limited.code, 1, limited.err);
  assert.match(limited.err, /snapshots per second, under 1000/);
  assert.match(limited.out, /% of one core/); assert.match(limited.out, /MiB highest observed RSS/); assert.deepEqual(leftovers(), []);
});
