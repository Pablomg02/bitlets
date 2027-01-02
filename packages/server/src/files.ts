import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { ownAddress, takes } from './api/request.ts';
import type { Config } from './config.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};
/** How the page starts the address of the picture that goes with its link. */
const PICTURE = 'property="og:image" content="/';
/** Enough for the compressed scripts, styles and fonts. Larger files go out as streams. */
const BYTES = 1024 * 1024, LARGEST = 128 * 1024, FILES = 128;

interface Copy { file: string; size: number; encoding: string }
interface Asset { encodings: string[]; data: Map<string, Promise<Buffer>> }

async function describe(file: string, encoding = ''): Promise<Copy | null> {
  try {
    const info = await stat(file);
    return info.isFile() ? { file, size: info.size, encoding } : null;
  } catch (e) {
    if (['ENOENT', 'ENOTDIR', 'ENAMETOOLONG', 'EACCES'].includes((e as NodeJS.ErrnoException).code!)) return null;
    throw e;
  }
}

/** Only successful lookups of files with a hash can take space here. No address, query string or other request header is a key. */
export function createFiles(config: Config) {
  const root = resolve(config.clientDir), index = join(root, 'index.html'), assets = join(root, 'assets') + sep;
  const known = new Map<string, Asset>();
  let left = BYTES;

  /** While one copy is on its way from disk, everybody who needs it waits for the same read. */
  function load(full: string, copy: Copy, encodings: string[]) {
    const asset = known.get(full) ?? { encodings, data: new Map<string, Promise<Buffer>>() };
    const ready = asset.data.get(copy.encoding);
    if (ready) return ready;
    if (copy.size > LARGEST || copy.size > left || (!asset.data.size && known.size >= FILES)) return;
    known.set(full, asset);
    left -= copy.size;
    const forget = () => {
      left += copy.size; asset.data.delete(copy.encoding);
      if (!asset.data.size) known.delete(full);
    };
    const data = readFile(copy.file).then((body) => {
      if (body.length !== copy.size) forget();
      return body;
    }, (e) => { forget(); throw e; });
    asset.data.set(copy.encoding, data);
    return data;
  }

  return async (req: IncomingMessage, res: ServerResponse, path: string) => {
    // Links to private rooms, to friends and to the form for suggestions open the same page.
    const full = path === '/' || /^\/([rf]\/\w+|suggest)$/.test(path) ? index : join(root, path);
    if (!full.startsWith(root + sep) || full.includes('\0')) { res.writeHead(404).end(); return; }
    const hashed = full.startsWith(assets) && /-[\w-]{4,16}\.\w+$/.test(full);
    const head = req.method === 'HEAD', accepted = req.headers['accept-encoding'] ?? '';
    const choose = (encodings: string[]) => encodings.find((e) => takes(accepted, e)) ?? '';
    const asset = known.get(full);
    let encodings = asset?.encodings ?? [], encoding = choose(encodings), data = asset?.data.get(encoding);
    let file = full, size: number | undefined;
    if (!data) {
      const original = await describe(full);
      if (!original) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
      if (full === index) {
        // The build may have changed, even with the same size and timestamp. Always read the page anew, with the right host.
        const page = await readFile(full, 'utf8'), address = page.includes(PICTURE) ? ownAddress(req, config.trustProxy) : null;
        if (address) {
          const body = page.replace(PICTURE, `property="og:image" content="${address}/`);
          res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache', 'Content-Length': Buffer.byteLength(body) }).end(req.method === 'HEAD' ? undefined : body); return;
        }
      }
      // Check the copies left by packages/client/compress.ts anew for anything we have not read, even after a HEAD.
      const copies = (await Promise.all([describe(full + '.br', 'br'), describe(full + '.gz', 'gzip')])).filter((c) => c !== null);
      encodings = copies.map((c) => c.encoding); encoding = choose(encodings);
      const copy = copies.find((c) => c.encoding === encoding) ?? original;
      file = copy.file;
      if (head) size = copy.size;
      else if (hashed) data = load(full, copy, encodings);
    }
    const body = await data;
    if (res.destroyed) return;
    res.writeHead(200, {
      'Content-Type': TYPES[extname(full)] ?? 'application/octet-stream', 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      ...(encodings.length ? { Vary: 'Accept-Encoding' } : {}), ...(encoding ? { 'Content-Encoding': encoding } : {}),
      ...(body || head ? { 'Content-Length': body?.length ?? size } : {}),
    });
    if (head || body) { res.end(head ? undefined : body); return; }
    // A browser that leaves halfway also closes the file.
    pipeline(createReadStream(file), res, () => {});
  };
}
