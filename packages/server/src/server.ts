import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { WebSocketServer } from 'ws';
import { getWorld } from '@bitlets/shared';
import { listenToHost } from './admin/actions.ts';
import type { Config } from './config.ts';
import { addressOf, createHandler, sameOrigin, sessionOf } from './http.ts';
import { Rooms } from './match/rooms.ts';
import { Accounts } from './storage/accounts.ts';
import { openDatabase } from './storage/database.ts';
import { Passwords } from './storage/passwords.ts';
import { Retention } from './storage/retention.ts';
import { Vault, readKey } from './storage/vault.ts';
import { Telemetry } from './telemetry/telemetry.ts';

export interface RunningServer { port: number; rooms: Rooms; accounts: Accounts; telemetry: Telemetry; retention: Retention; close(): Promise<void> }

/**
 * What tests replace: the clock of the accounts and their limits, so they can move it (matches keep the real one), how passwords are checked, so it is quick,
 * and every how many milliseconds it looks for connections that have gone quiet.
 */
export interface Inside { now?: () => number; passwords?: Passwords; lookEvery?: number }

const DAY = 86_400_000;
/** A script for another thread. Once built they are JavaScript, in the same folders. */
const script = (name: string) => new URL(import.meta.url.endsWith('.ts') ? `./${name}.ts` : `./${name}.js`, import.meta.url);

export async function startServer(config: Config, { now = Date.now, passwords = new Passwords(), lookEvery }: Inside = {}): Promise<RunningServer> {
  getWorld();
  const db = openDatabase(config.dataDir), accounts = new Accounts(db, now, new Vault(readKey(config.dataDir, config.secretKey)), passwords);
  const telemetry = new Telemetry(config.dataDir, script('telemetry/writer'));
  accounts.onBought = (n) => telemetry.flow('looks', n, false);
  accounts.onDeleted = (id) => telemetry.forgetWho(id);
  accounts.claims.startOver();
  const rooms = new Rooms(config, accounts, telemetry, lookEvery), http = createServer(createHandler(config, accounts, rooms, now));
  const retention = new Retention(db, accounts, {
    now, days: config.inactiveDays, backupDays: config.backupDays, isBusy: (id) => rooms.playing(id) || accounts.isReturning(id), isQuiet: () => rooms.playerCount === 0, disconnect: (sessions) => rooms.disconnect(sessions),
    forgetTelemetry: () => telemetry.forget(new Date(now() - config.telemetryDays * DAY).toISOString().slice(0, 10)), file: join(config.dataDir, 'bitlets.sqlite'), emptier: script('storage/empty-wal'),
  });
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });

  http.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (!/^\/ws(\?|$)/.test(req.url ?? '') || !sameOrigin(req, config.trustProxy)) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    sockets.handleUpgrade(req, socket, head, (ws) => rooms.connect(ws, req, addressOf(req, config.trustProxy), accounts.session(sessionOf(req))));
  });
  await new Promise<void>((ok, fail) => { http.once('error', fail); http.listen(config.port, ok); });
  retention.start();
  const deaf = listenToHost(db, rooms);

  let closing: Promise<void> | null = null;
  const close = async () => {
    deaf(); rooms.close();
    for (const ws of sockets.clients) setTimeout(() => ws.terminate(), 500).unref();
    await new Promise<void>((done) => { http.close(() => done()); http.closeAllConnections(); });
    await retention.stop(); await telemetry.close(); db.close();
  };
  return { port: (http.address() as AddressInfo).port, rooms, accounts, telemetry, retention, close: () => (closing ??= close()) };
}
