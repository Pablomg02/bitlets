import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer } from 'ws';
import { getWorld } from '@bitlets/shared';
import type { Config } from './config.ts';
import { addressOf, createHandler, sameOrigin, sessionOf } from './http.ts';
import { Rooms } from './match/rooms.ts';
import { Accounts } from './storage/accounts.ts';
import { openDatabase } from './storage/database.ts';
import { Vault, readKey } from './storage/vault.ts';
import { Telemetry } from './telemetry/telemetry.ts';

export interface RunningServer { port: number; rooms: Rooms; accounts: Accounts; telemetry: Telemetry; close(): Promise<void> }

/** `now` is the clock of the accounts and their limits, so tests can move it. Matches keep the real one. */
export async function startServer(config: Config, now: () => number = Date.now): Promise<RunningServer> {
  getWorld();
  const db = openDatabase(config.dataDir), accounts = new Accounts(db, now, new Vault(readKey(config.dataDir, config.secretKey)));
  const telemetry = new Telemetry(config.dataDir, new URL(import.meta.url.endsWith('.ts') ? './telemetry/writer.ts' : './telemetry/writer.js', import.meta.url));
  accounts.onIdle = (n) => telemetry.flow('idle', n);
  const rooms = new Rooms(config, accounts, telemetry), http = createServer(createHandler(config, accounts, rooms, now));
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });

  http.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (!/^\/ws(\?|$)/.test(req.url ?? '') || !sameOrigin(req, config.trustProxy)) { socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; }
    sockets.handleUpgrade(req, socket, head, (ws) => rooms.connect(ws, req, addressOf(req, config.trustProxy), accounts.session(sessionOf(req))));
  });
  await new Promise<void>((ok, fail) => { http.once('error', fail); http.listen(config.port, ok); });

  let closing: Promise<void> | null = null;
  const close = async () => {
    rooms.close();
    for (const ws of sockets.clients) setTimeout(() => ws.terminate(), 500).unref();
    await new Promise<void>((done) => { http.close(() => done()); http.closeAllConnections(); });
    await telemetry.close(); db.close();
  };
  return { port: (http.address() as AddressInfo).port, rooms, accounts, telemetry, close: () => (closing ??= close()) };
}
