import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { createApi } from './api/api.ts';
import { SECURITY, json } from './api/request.ts';
import type { Config } from './config.ts';
import { createLegal } from './legal/index.ts';
import type { Rooms } from './match/rooms.ts';
import type { Accounts } from './storage/accounts.ts';

export { addressOf, networkOf, sameOrigin, sessionOf } from './api/request.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

export function createHandler(config: Config, accounts: Accounts, rooms: Rooms, now: () => number = Date.now) {
  const api = createApi(config, accounts, rooms, now), legal = createLegal(config);

  function file(req: IncomingMessage, res: ServerResponse, path: string) {
    const root = normalize(config.clientDir);
    let full = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!full.startsWith(root + sep)) { res.writeHead(404, SECURITY).end(); return; }
    // Links to private rooms (/r/CODE) open the same page.
    if (/^\/r\/\w+$/.test(path)) full = join(root, 'index.html');
    if (!existsSync(full) || !statSync(full).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain', ...SECURITY }).end('Not found'); return; }
    const hashed = path.startsWith('/assets/');
    res.writeHead(200, { 'Content-Type': TYPES[extname(full)] ?? 'application/octet-stream', 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache', ...SECURITY });
    if (req.method === 'HEAD') { res.end(); return; }
    // `pipeline` also closes the file when the browser goes away halfway.
    pipeline(createReadStream(full), res, () => {});
  }

  return (req: IncomingMessage, res: ServerResponse) => {
    let path: string; try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (path === '/healthz') { json(res, 200, { ok: true, rooms: rooms.rooms.size, players: rooms.playerCount, tickMs: Math.round(rooms.load * 100) / 100 }); return; }
    if (path.startsWith('/api/')) { void api(req, res, path); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, SECURITY).end(); return; }
    const page = legal(path, new URL(req.url ?? '/', 'http://x').searchParams, req.headers['accept-language']);
    if (page) { res.writeHead(page.status, { ...page.headers, ...SECURITY }).end(req.method === 'HEAD' ? undefined : page.body); return; }
    file(req, res, path);
  };
}
