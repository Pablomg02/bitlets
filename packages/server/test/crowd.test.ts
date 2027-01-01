import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { Crowd, isInside } from '../src/api/crowd.ts';
import { networkOf } from '../src/api/request.ts';
import { readConfig } from '../src/config.ts';
import { startServer } from '../src/server.ts';

test('it knows which addresses nobody comes from on the Internet', () => {
  for (const a of ['127.0.0.1', '::1', '::ffff:10.89.0.1', '10.1.2.3', '192.168.1.5', '172.16.0.1', '172.31.9.9', '169.254.2.1', 'fe80::1%eth0', 'fd12:3456::1', 'fc00::1']) assert.ok(isInside(networkOf(a)), a);
  for (const a of ['203.0.113.7', '172.15.0.1', '172.32.0.1', '192.169.1.1', '2001:db8::1', '2606:4700::1111', '100.64.0.1', '1.10.127.0', 'fcab.example', 'unknown']) assert.ok(!isInside(networkOf(a)), a);
});

test('it tells the host once, and about refusals once an hour', () => {
  const said: string[] = []; let now = 0; const crowd = new Crowd(true, 12, (t) => said.push(t), () => now);
  crowd.from('203.0.113.7'); assert.equal(said.length, 0); crowd.from('10.0.0.1'); crowd.from('10.0.0.2'); assert.equal(said.length, 1);
  crowd.refused(); crowd.refused(); assert.equal(said.length, 2); now += 3_600_000; crowd.refused(); assert.equal(said.length, 3); assert.ok(said.every((t) => !/\d+\.\d+\.\d+/.test(t)));
  // Without a proxy, whoever plays from home is nothing strange.
  const direct = new Crowd(false, 12, (t) => said.push(t)); direct.from('192.168.1.5'); assert.equal(said.length, 3);
});

test('behind a proxy, players are told apart by what it adds and not by what they write', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-crowd-')), server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, TRUST_PROXY: 'true', MAX_PER_ADDRESS: '2' }, join(import.meta.dirname, 'site')));
  const open: WebSocket[] = [], said: string[] = [], warn = console.warn; console.warn = (t: string) => { said.push(t); };
  /** Whether somebody gets in, given the header as it reaches the game. */
  const enters = (from?: string) => new Promise<boolean>((ok) => {
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`, { headers: from ? { 'x-forwarded-for': from } : {} }); open.push(ws);
    ws.on('message', () => ok(false)); ws.on('open', () => setTimeout(ok, 150, true)); ws.on('error', () => ok(false));
  });
  try {
    assert.ok(await enters('203.0.113.7')); assert.ok(await enters('198.51.100.1, 203.0.113.7')); assert.equal(said.length, 0);
    assert.equal(await enters('198.51.100.2, 203.0.113.7'), false); assert.match(said[0]!, /MAX_PER_ADDRESS/); assert.ok(await enters('203.0.113.8')); assert.equal(said.length, 1);
    assert.ok(await enters()); assert.match(said[1]!, /does not say who each player is/);
  } finally { console.warn = warn; for (const ws of open) ws.terminate(); await server.close(); rmSync(dir, { recursive: true }); }
});
