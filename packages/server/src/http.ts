import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { createApi } from './api/api.ts';
import { json, ownAddress, protect } from './api/request.ts';
import type { Config } from './config.ts';
import { createLegal } from './legal/index.ts';
import type { Rooms } from './match/rooms.ts';
import type { Accounts } from './storage/accounts.ts';

export { addressOf, networkOf, sameOrigin, sessionOf } from './api/request.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

/** The compressed copies that the build leaves next to a file (packages/client/compress.ts), the smallest first. */
const COPIES = [['br', '.br'], ['gzip', '.gz']] as const;
/** How the page starts the address of the picture that goes with its link. */
const PICTURE = 'property="og:image" content="/';
/** Whether a browser takes an encoding, given its `Accept-Encoding`: it says so by name or with a `*`, and a weight of zero means no. */
function takes(accepted: string, encoding: string): boolean {
  const said = new Map(accepted.toLowerCase().split(',').map((e) => { const [name = '', weight = ''] = e.split(';').map((s) => s.trim()); return [name, !/^q=0(\.0*)?$/.test(weight)]; }));
  return said.get(encoding) ?? said.get('*') ?? false;
}

export function createHandler(config: Config, accounts: Accounts, rooms: Rooms, now: () => number = Date.now) {
  const api = createApi(config, accounts, rooms, now), legal = createLegal(config, () => config.suggestions || accounts.suggestions.any());

  function file(req: IncomingMessage, res: ServerResponse, path: string) {
    const root = normalize(config.clientDir);
    let full = normalize(join(root, path === '/' ? 'index.html' : path));
    if (!full.startsWith(root + sep)) { res.writeHead(404).end(); return; }
    // Links to private rooms (/r/CODE), to play with friends (/f/CODE) and to the form for suggestions open the same page.
    if (/^\/([rf]\/\w+|suggest)$/.test(path)) full = join(root, 'index.html');
    if (!existsSync(full) || !statSync(full).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    if (full === join(root, 'index.html')) {
      // Whoever shows a preview of a link needs the whole address of the picture. It goes without compressing: it is a couple of kilobytes, and different for each address.
      const page = readFileSync(full, 'utf8'), address = page.includes(PICTURE) ? ownAddress(req, config.trustProxy) : null;
      if (address) { res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }).end(req.method === 'HEAD' ? undefined : page.replace(PICTURE, `property="og:image" content="${address}/`)); return; }
    }
    const copies = COPIES.filter(([, end]) => existsSync(full + end)), copy = copies.find(([encoding]) => takes(String(req.headers['accept-encoding'] ?? ''), encoding));
    // Only names with a hash can be kept: under any other, the next version of the game is different. There is no ETag on purpose. It would save half a
    // kilobyte, and one made from size and date can match an older page, which asks for scripts that are gone: image builders may give every file one date.
    const hashed = path.startsWith('/assets/');
    res.writeHead(200, {
      'Content-Type': TYPES[extname(full)] ?? 'application/octet-stream', 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      ...(copies.length ? { Vary: 'Accept-Encoding' } : {}), ...(copy ? { 'Content-Encoding': copy[0] } : {}),
    });
    if (req.method === 'HEAD') { res.end(); return; }
    // `pipeline` also closes the file when the browser goes away halfway.
    pipeline(createReadStream(copy ? full + copy[1] : full), res, () => {});
  }

  function answer(req: IncomingMessage, res: ServerResponse) {
    protect(req, res, config.trustProxy);
    let path: string; try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (path === '/healthz') { json(res, 200, { ok: true, rooms: rooms.rooms.size, players: rooms.playerCount, tickMs: Math.round(rooms.load * 100) / 100 }); return; }
    if (path.startsWith('/api/')) { void api(req, res, path); return; }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const page = legal(path, new URL(req.url ?? '/', 'http://x').searchParams, req.headers['accept-language']);
    if (page) { res.writeHead(page.status, page.headers).end(page.body); return; }
    file(req, res, path);
  }
  // Out here nobody else would catch an error, and it would end every match. A disk can fail while it is being read.
  return (req: IncomingMessage, res: ServerResponse) => { try { answer(req, res); } catch (e) { console.error('A request failed:', e); if (!res.headersSent) res.writeHead(500); res.end(); } };
}
