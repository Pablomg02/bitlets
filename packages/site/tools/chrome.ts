/** Opens a page of `tools` in Chrome and keeps the pictures it sends. */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { FONTS } from '../src/fonts.ts';

/** `folder` starts from `packages/site`. `script` posts each picture to `/save/NAME` and its last words to `/done`: the program fails if they start with "failed". */
export async function draw(script: string, folder: string, only: string[], extension = 'webp') {
  const here = import.meta.dirname, out = join(here, '..', folder); mkdirSync(out, { recursive: true });
  const code = (await build({ entryPoints: [join(here, script)], bundle: true, format: 'esm', target: 'es2022', write: false, logLevel: 'error' })).outputFiles[0]!.text;
  const [pack, , file] = FONTS[0], font = readFileSync(join(dirname(createRequire(join(here, '../../client/package.json')).resolve(`${pack}/package.json`)), 'files', file));
  let finish: (message: string) => void; const done = new Promise<string>((ok) => { finish = ok; });
  const server = createServer(async (req, res) => {
    const parts: Buffer[] = []; for await (const c of req) parts.push(c as Buffer); const body = Buffer.concat(parts), name = /^\/save\/([\w-]+)$/.exec(req.url ?? '')?.[1];
    if (name) { writeFileSync(join(out, `${name}.${extension}`), body); console.log(`${name}.${extension}`, `${Math.round(body.length / 1024)} kB`); }
    if (req.url === '/done') finish(body.toString());
    if (req.url === '/font.woff2') { res.writeHead(200, { 'Content-Type': 'font/woff2' }).end(font); return; }
    if (req.url === '/studio.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(code); return; }
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(`<!doctype html><script>onerror = (m) => fetch('/done', { method: 'POST', body: 'failed: ' + m })</script><script type="module" src="/studio.js"></script>`);
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok));
  const profile = mkdtempSync(join(tmpdir(), 'bitlets-shoot-')), url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/?only=${only.join(',')}`;
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', ['--headless=new', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--no-first-run', `--user-data-dir=${profile}`, '--remote-debugging-port=0', url], { stdio: 'ignore' });
  chrome.on('error', () => finish('failed: cannot start Chrome, set CHROME to its path'));
  const result = await Promise.race([done, new Promise<string>((ok) => { setTimeout(() => ok('failed: no answer in 40 seconds'), 40_000).unref(); })]);
  chrome.once('exit', () => setTimeout(() => rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }), 300)); chrome.kill(); server.close(); server.closeAllConnections();
  if (result.startsWith('failed')) { console.error(result); process.exitCode = 1; }
}
