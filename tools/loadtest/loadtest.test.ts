import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readConfig } from '../../packages/server/src/config.ts';
import { startServer, type RunningServer } from '../../packages/server/src/server.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-load-')); let server: RunningServer, url: string;
before(async () => { server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, ROOM_SIZE: '8', MAX_ROOMS: '2', MAX_PER_ADDRESS: '100' }, dir)); url = `ws://localhost:${server.port}/ws`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

const loadtest = (...args: string[]) => new Promise<{ code: number | null; out: string; err: string }>((done) => {
  const child = spawn(process.execPath, ['--import', 'tsx', join(import.meta.dirname, 'main.ts'), ...args]); let out = '', err = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; }); child.on('close', (code) => done({ code, out, err }));
});

test('measures a server full of players that really play', async () => {
  const moved = new Set<number>(), watch = setInterval(() => { for (const r of server.rooms.rooms.values()) for (const p of r.players) if (Math.hypot(p.bit.vx, p.bit.vy) > 50) moved.add(p.bit.id); }, 50);
  const { code, out } = await loadtest('--url', url, '--players', '10', '--seconds', '2', '--per-second', '50', '--json'); clearInterval(watch);
  const r = JSON.parse(out); assert.equal(code, 0); assert.equal(r.players, 10); assert.deepEqual(r.errors, {});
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
});
