import type { IncomingMessage, ServerResponse } from 'node:http';
import { VERSION } from '@bitlets/shared';
import { createApi } from './api/api.ts';
import { json, protect } from './api/request.ts';
import type { Config } from './config.ts';
import { createFiles } from './files.ts';
import { createLegal } from './legal/index.ts';
import type { Rooms } from './match/rooms.ts';
import { Rounds } from './rounds.ts';
import { WaveRounds } from './waves.ts';
import type { Accounts } from './storage/accounts.ts';

export { addressOf, networkOf, sameOrigin, sessionOf } from './api/request.ts';

export function createHandler(config: Config, accounts: Accounts, rooms: Rooms, now: () => number = Date.now, rounds = new Rounds(now), waves = new WaveRounds(rounds.judge, now)) {
  const api = createApi(config, accounts, rooms, now, rounds, waves), file = createFiles(config), legal = createLegal(config, () => config.suggestions || accounts.suggestions.any());

  async function answer(req: IncomingMessage, res: ServerResponse) {
    protect(req, res, config.trustProxy);
    let path: string, url: URL; try { url = new URL(req.url ?? '/', 'http://x'); path = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
    if (path === '/healthz') { json(res, 200, { ok: true, version: VERSION, rooms: rooms.rooms.size, players: rooms.playerCount, tickMs: Math.round(rooms.load * 100) / 100, updatesIn: rooms.updatesIn }); return; }
    if (path.startsWith('/api/')) { void api(req, res, path); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const page = legal(path, url.searchParams, req.headers['accept-language']);
    if (page) { res.writeHead(page.status, page.headers).end(page.body); return; }
    return file(req, res, path);
  }
  // Out here nobody else would catch an error, and it would end every match. A disk can fail while it is being read.
  return (req: IncomingMessage, res: ServerResponse) => answer(req, res).catch((e) => {
    console.error('A request failed:', e); if (!res.headersSent) res.writeHead(500); res.end();
  });
}
