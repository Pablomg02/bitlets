import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { request, type IncomingHttpHeaders, type IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { compress } from '../../client/compress.ts';
import { readConfig } from '../src/config.ts';
import { ownAddress } from '../src/api/request.ts';
import { startServer, type RunningServer } from '../src/server.ts';

const dir = mkdtempSync(join(tmpdir(), 'bitlets-files-')), site = join(dir, 'site'), plain = join(dir, 'plain');
const FILES: Record<string, Buffer> = {
  'index.html': Buffer.from(`<!doctype html><title>Bitlets</title>${'<p>An island of bits</p>'.repeat(40)}`),
  'assets/app-1a2b.js': Buffer.from('console.log("Hello from the island");\n'.repeat(300)), 'assets/app-1a2b.css': Buffer.from('.bit { color: #ff5a4e; }\n'.repeat(80)),
  'data.json': Buffer.from(JSON.stringify(Array(200).fill({ bit: 1 }))), 'assets/letters-1a2b.woff2': Buffer.concat([Buffer.alloc(500), randomBytes(500)]), 'assets/tiny-1a2b.js': Buffer.from('1'),
};
let server: RunningServer;
const start = (clientDir: string) => startServer(readConfig({ PORT: '0', DATA_DIR: join(dir, 'data') }, clientDir));
before(async () => {
  for (const root of [site, plain]) { mkdirSync(join(root, 'assets'), { recursive: true }); for (const [name, body] of Object.entries(FILES)) writeFileSync(join(root, name), body); }
  compress(site); server = await start(site);
});
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

/** `fetch` would ask for compression and undo it by itself. */
const get = (path: string, accept?: string, method = 'GET', port = server.port) => new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((ok, fail) => {
  request({ port, path, method, headers: accept === undefined ? {} : { 'accept-encoding': accept } }, (r) => { const parts: Buffer[] = []; r.on('data', (c: Buffer) => parts.push(c)); r.on('end', () => ok({ status: r.statusCode!, headers: r.headers, body: Buffer.concat(parts) })); }).on('error', fail).end();
});

test('each browser gets the smallest copy it can read, with the type of the original', async () => {
  const cases: [string | undefined, string | undefined][] = [
    ['gzip, deflate, br, zstd', 'br'], ['gzip, deflate', 'gzip'], ['GZIP', 'gzip'], ['br;q=0.5, gzip;q=1.0', 'br'], ['br;q=0, gzip', 'gzip'], ['br; q=0.000, *', 'gzip'], ['*', 'br'], ['*;q=0', undefined], ['br;q=0, gzip;q=0', undefined], ['identity', undefined], ['brotli', undefined], ['', undefined], [undefined, undefined],
  ];
  for (const [accept, encoding] of cases) for (const [path, type] of [['/', 'text/html; charset=utf-8'], ['/r/ABC123', 'text/html; charset=utf-8'], ['/assets/app-1a2b.js', 'text/javascript; charset=utf-8'], ['/assets/app-1a2b.css', 'text/css; charset=utf-8'], ['/data.json', 'application/json']] as const) {
    const r = await get(path, accept), what = `${path} for "${accept}"`, whole = FILES[path === '/' || path.startsWith('/r/') ? 'index.html' : path.slice(1)]!;
    assert.equal(r.status, 200, what); assert.equal(r.headers['content-encoding'], encoding, what); assert.equal(r.headers['content-type'], type, what); assert.equal(r.headers['x-content-type-options'], 'nosniff', what);
    assert.equal(r.headers.vary, 'Accept-Encoding', `${what}: a cache in between must keep the copies apart`);
    assert.deepEqual(encoding === 'br' ? brotliDecompressSync(r.body) : encoding === 'gzip' ? gunzipSync(r.body) : r.body, whole, what);
    if (encoding) assert.ok(r.body.length < whole.length / 2, what);
  }
});

test('the page says the whole address of the picture that goes with its link', async () => {
  const old = FILES['index.html']!, page = '<!doctype html><meta property="og:image" content="/brand/share.jpg" />'.padEnd(900), behind = await startServer({ ...readConfig({ PORT: '0', DATA_DIR: join(dir, 'behind') }, site), trustProxy: true });
  const picture = async (headers: Record<string, string>, port = server.port, path = '/') => /content="([^"]*)"/.exec(await new Promise<string>((ok, fail) => { request({ port, path, headers: { 'accept-encoding': 'br', ...headers } }, (r) => { let body = ''; r.setEncoding('utf8'); r.on('data', (s: string) => (body += s)); r.on('end', () => { assert.equal(r.headers['content-encoding'], undefined); assert.equal(r.headers['cache-control'], 'no-cache'); ok(body); }); }).on('error', fail).end(); }))?.[1];
  try {
    writeFileSync(join(site, 'index.html'), page); const proxy = { host: 'inside:8080', 'x-forwarded-host': 'play.example.com', 'x-forwarded-proto': 'https' };
    assert.equal(await picture({ host: 'game.example.com:8080' }), 'http://game.example.com:8080/brand/share.jpg'); assert.equal(await picture({ host: '[::1]:8080' }, server.port, '/r/ABC123'), 'http://[::1]:8080/brand/share.jpg');
    assert.equal(await picture(proxy, behind.port), 'https://play.example.com/brand/share.jpg'); assert.equal(await picture(proxy), 'http://inside:8080/brand/share.jpg', 'without a proxy anyone could say that');
  } finally { writeFileSync(join(site, 'index.html'), old); await behind.close(); }
});

test('a host that is not one never gets into the page', () => {
  for (const host of ['a"><script>', 'a/b', "a'b", 'a b', '']) assert.equal(ownAddress({ headers: { host } } as IncomingMessage, false), null, host);
});

test('fonts and files that would not shrink go as they are', async () => {
  for (const name of ['assets/letters-1a2b.woff2', 'assets/tiny-1a2b.js']) {
    const r = await get(`/${name}`, 'gzip, br'); assert.equal(r.headers['content-encoding'], undefined); assert.equal(r.headers.vary, undefined); assert.deepEqual(r.body, FILES[name]);
  }
});

test('only names with a hash are kept, and the page is never checked against an older one', async () => {
  for (const accept of ['br', 'gzip', '']) {
    for (const path of ['/', '/index.html', '/r/ABC123', '/data.json']) { const { headers } = await get(path, accept); assert.equal(headers['cache-control'], 'no-cache'); assert.equal(headers.etag, undefined); assert.equal(headers['last-modified'], undefined); }
    assert.equal((await get('/assets/app-1a2b.js', accept)).headers['cache-control'], 'public, max-age=31536000, immutable');
  }
  // The next version arrives, compressed or not, while someone has the previous page open.
  const next = Buffer.from('<!doctype html><script type="module" src="/assets/app-3c4d.js"></script>'.repeat(9)), old = FILES['index.html']!;
  try { writeFileSync(join(site, 'index.html'), next); compress(site); assert.deepEqual(brotliDecompressSync((await get('/', 'br')).body), next); assert.deepEqual(gunzipSync((await get('/', 'gzip')).body), next); } finally { writeFileSync(join(site, 'index.html'), old); compress(site); }
});

test('asking only for the headers says the same, without the file', async () => {
  const [head, whole] = [await get('/assets/app-1a2b.js', 'br', 'HEAD'), await get('/assets/app-1a2b.js', 'br')];
  assert.equal(head.body.length, 0); for (const h of ['content-encoding', 'content-type', 'content-length', 'vary', 'cache-control']) assert.equal(head.headers[h], whole.headers[h]);
  assert.equal(Number(head.headers['content-length']), whole.body.length);
});

test('visits at the same time keep each copy of an asset apart, even with different query strings', async () => {
  const file = 'assets/match-1234.js', body = Buffer.from('const score = 1;\n'.repeat(10_000));
  assert.equal((await get('/' + file, 'br')).status, 404);
  writeFileSync(join(site, file), body); compress(site);
  await Promise.all(Array.from({ length: 18 }, async (_, i) => {
    const encoding = ['br', 'gzip', 'identity'][i % 3], r = await get('/' + file + '?visit=' + i, encoding);
    assert.equal(r.status, 200); if (encoding !== 'identity') assert.equal(Number(r.headers['content-length']), r.body.length);
    assert.equal(r.headers['content-encoding'], encoding === 'identity' ? undefined : encoding);
    assert.deepEqual(encoding === 'br' ? brotliDecompressSync(r.body) : encoding === 'gzip' ? gunzipSync(r.body) : r.body, body);
  }));
});

test('a HEAD or a stream leaves no stale size or address when the build changes', async () => {
  const file = 'assets/large-4321.js', path = '/' + file;
  writeFileSync(join(site, file), 'first');
  assert.equal((await get(path, '', 'HEAD')).headers['content-length'], '5');
  unlinkSync(join(site, file)); assert.equal((await get(path)).status, 404);
  for (const n of [230_000, 180_000]) {
    const data = randomBytes(n); writeFileSync(join(site, file), data);
    assert.deepEqual((await get(path)).body, data);
  }
  unlinkSync(join(site, file)); assert.equal((await get(path)).status, 404);
});

test('a path through the assets directory cannot make an unversioned file immutable', async () => {
  for (const path of ['/assets/..%2findex.html', '/assets/..%2fdata.json']) {
    const r = await get(path); assert.equal(r.status, 200); assert.equal(r.headers['cache-control'], 'no-cache');
  }
});

test('what is not there is not found, whatever the browser takes', async () => {
  for (const end of ['', '.br', '.gz']) writeFileSync(join(dir, `secret.txt${end}`), 'outside');
  for (const accept of ['br', 'gzip', '']) for (const path of ['/nothing.js', '/assets', '/assets/', '/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/tiny-1a2b.js%00', '/assets/app-1a2b.js/no-file']) {
    const r = await get(path, accept); assert.equal(r.status, 404, path); assert.equal(r.headers['content-encoding'], undefined); assert.ok(!r.body.includes('outside'));
  }
});

test('a build without compressed copies works', async () => {
  const other = await start(plain);
  try { const r = await get('/', 'gzip, br', 'GET', other.port); assert.equal(r.status, 200); assert.equal(r.headers['content-encoding'], undefined); assert.deepEqual(r.body, readFileSync(join(plain, 'index.html'))); } finally { await other.close(); }
});
