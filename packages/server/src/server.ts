import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { WebSocketServer, type ServerOptions } from 'ws';
import { getWorld } from '@bitlets/shared';
import { listenToHost } from './admin/actions.ts';
import { Crowd } from './api/crowd.ts';
import type { Config } from './config.ts';
import { addressOf, createHandler, sameOrigin, sessionOf } from './http.ts';
import { Rooms } from './match/rooms.ts';
import { Rounds } from './rounds.ts';
import { WaveRounds } from './waves.ts';
import { Accounts } from './storage/accounts.ts';
import { openDatabase } from './storage/database.ts';
import { Passwords } from './storage/passwords.ts';
import { Retention } from './storage/retention.ts';
import { Vault, readKey } from './storage/vault.ts';
import { Telemetry } from './telemetry/telemetry.ts';

export interface RunningServer { port: number; rooms: Rooms; accounts: Accounts; telemetry: Telemetry; retention: Retention; close(): Promise<void> }

/**
 * What tests replace: the clock of the accounts and their limits, so they can move it (matches keep the real one), how passwords are checked, so it is quick,
 * and every how many milliseconds it looks for connections that have gone quiet. A local load test listens only on this computer.
 */
export interface Inside { now?: () => number; passwords?: Passwords; lookEvery?: number; loopback?: boolean }

const DAY = 86_400_000;
/** How long a connection that we close has to say goodbye. Until then it takes up room, and the ones that are refused have no other limit. */
const CLOSE_MS = 3000;
/** How long a request may take to arrive, which is never more than a few kilobytes, and how often it looks at that. */
const REQUEST_TIMES = { headersTimeout: 15_000, requestTimeout: 30_000, connectionsCheckingInterval: 10_000 };
/** A script for another thread. Once built they are JavaScript, in the same folders. */
const script = (name: string) => new URL(import.meta.url.endsWith('.ts') ? `./${name}.ts` : `./${name}.js`, import.meta.url);

export async function startServer(config: Config, { now = Date.now, passwords = new Passwords(), lookEvery, loopback }: Inside = {}): Promise<RunningServer> {
  getWorld();
  const db = openDatabase(config.dataDir), accounts = new Accounts(db, now, new Vault(readKey(config.dataDir, config.secretKey)), passwords);
  const telemetry = new Telemetry(config.dataDir, script('telemetry/writer'));
  accounts.onBought = (n) => telemetry.flow('looks', n, false);
  accounts.onPlot = (flow, n) => telemetry.flow(flow, n, false);
  accounts.onArmed = (n) => telemetry.flow('armory', n, false);
  accounts.onDeleted = (id) => { telemetry.forgetWho(id); rooms.forget(id); rounds.forget(id); waves.forget(id); };
  accounts.claims.startOver();
  const rooms = new Rooms(config, accounts, telemetry, lookEvery), rounds = new Rounds(now, () => accounts.resets()), waves = new WaveRounds(rounds.judge, now, () => accounts.resets()), http = createServer(REQUEST_TIMES, createHandler(config, accounts, rooms, now, rounds, waves));
  const crowd = new Crowd(config.trustProxy, config.maxPerAddress); rooms.onCrowded = () => crowd.refused();
  const retention = new Retention(db, accounts, {
    now, days: config.inactiveDays, backupDays: config.backupDays, isBusy: (id) => rooms.playing(id) || accounts.isReturning(id), isQuiet: () => rooms.playerCount === 0, disconnect: (sessions) => rooms.disconnect(sessions),
    forgetTelemetry: () => telemetry.forget(new Date(now() - config.telemetryDays * DAY).toISOString().slice(0, 10)), file: join(config.dataDir, 'bitlets.sqlite'), emptier: script('storage/empty-wal'),
  });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false, closeTimeout: CLOSE_MS } as ServerOptions);

  http.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    // Closed on both sides: one that only we have closed stays open for as long as the other end likes, and nobody counts them.
    if (!/^\/ws(\?|$)/.test(req.url ?? '') || !sameOrigin(req, config.trustProxy)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n', () => socket.destroy()); return; }
    // As in http.ts, an error here would end every match.
    try { const session = accounts.session(sessionOf(req, config.trustProxy)), address = addressOf(req, config.trustProxy); crowd.from(address); sockets.handleUpgrade(req, socket, head, (ws) => rooms.connect(ws, req, address, session)); } catch (e) { console.error('A connection to a match failed:', e); socket.destroy(); }
  });
  await new Promise<void>((ok, fail) => { http.once('error', fail); http.listen({ port: config.port, host: loopback ? '127.0.0.1' : undefined }, ok); });
  retention.start();
  const deaf = listenToHost(db, rooms);

  let closing: Promise<void> | null = null;
  const close = async () => {
    deaf(); rooms.close(); rounds.judge.stop();
    for (const ws of sockets.clients) setTimeout(() => ws.terminate(), 500).unref();
    await new Promise<void>((done) => { http.close(() => done()); http.closeAllConnections(); });
    await retention.stop(); await telemetry.close(); db.close();
  };
  return { port: (http.address() as AddressInfo).port, rooms, accounts, telemetry, retention, close: () => (closing ??= close()) };
}
