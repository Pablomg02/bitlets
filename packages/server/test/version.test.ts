import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

/* What people run is what is built, so this builds it. In `node_modules`, because what the server does not bundle is looked for from where it is. */
const root = join(import.meta.dirname, '../../..'), out = mkdtempSync(join(root, 'node_modules/.version-')), data = mkdtempSync(join(tmpdir(), 'bitlets-version-')), run = promisify(execFile);
after(() => { for (const d of [out, data]) rmSync(d, { recursive: true, force: true }); });
const env = (VERSION: string, more: Record<string, string> = {}) => ({ PATH: process.env.PATH, HOME: process.env.HOME, VERSION, ...more }) as NodeJS.ProcessEnv;
const scripts = (dir: string): string => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.js$/.test(f)).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');

test('the server that is built says its version, and its pages stop speaking of an alpha at 1.0.0', async () => {
  for (const [version, said, alpha] of [['0.1.0', '0.1.0', true], ['', 'dev', true], ['1.0.0', '1.0.0', false]] as const) {
    const dir = join(out, `server-${said}`); await run(process.execPath, ['--import', 'tsx', join(root, 'packages/server/build.ts'), `--out=${dir}`], { env: env(version) });
    const p = spawn(process.execPath, ['--no-warnings', join(dir, 'main.js')], { env: env('9.9.9', { PORT: '0', DATA_DIR: data, OPERATOR_NAME: 'x', OPERATOR_CONTACT: 'x' }), stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      const port = await new Promise<string>((ok, no) => { p.stdout.on('data', (d) => { const m = /localhost:(\d+)/.exec(String(d)); if (m) ok(m[1]!); }); p.on('exit', () => no(new Error('it has not started'))); }), at = `http://localhost:${port}`;
      assert.equal(((await (await fetch(`${at}/healthz`)).json()) as { version: string }).version, said, 'the one of the build, whatever the variable says later');
      for (const [l, says] of [['en', /While the game is in alpha/], ['es', /Mientras el juego esté en alfa/]] as const) assert.equal(says.test(await (await fetch(`${at}/legal/terms?lang=${l}`)).text()), alpha, `${said} ${l}`);
    } finally { const gone = new Promise((ok) => p.once('exit', ok)); p.kill(); await gone; }
  }
  await assert.rejects(run(process.execPath, ['--import', 'tsx', join(root, 'packages/server/build.ts'), `--out=${out}/bad`], { env: env('v0.1.0') }), /Expected VERSION/);
});

test('the page and the demo have it too', async () => {
  let names: string[] | undefined;
  for (const where of ['packages/client', 'packages/client/showcase']) for (const version of ['0.1.987', '']) {
    const dir = join(out, `${where.replaceAll('/', '-')}-${version}`); await run(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build', join(root, where), '--outDir', dir, '--emptyOutDir', '--logLevel', 'error'], { env: env(version), cwd: join(root, where), maxBuffer: 1e8 });
    const code = scripts(dir); assert.ok(!code.includes('__VERSION__'), where);
    if (where === 'packages/client/showcase') { assert.equal(code.includes('0.1.987'), version !== '', where); continue; }
    // The game reads the version from the page. A different version alone must leave every script in the browser's cache.
    const page = readFileSync(join(dir, 'index.html'), 'utf8'), files = readdirSync(join(dir, 'assets'));
    assert.ok(page.includes('data-version="' + (version || 'dev') + '"'));
    assert.ok(code.includes('dataset.version')); assert.ok(!code.includes('0.1.987'));
    const links = files.filter((f) => /^(figtree-latin-wght-normal|titan-one-latin-400-normal|three)-.*\.(woff2|js)$/.test(f));
    assert.equal(links.length, 3);
    for (const f of links) assert.ok(page.includes('href="/assets/' + f + '"'));
    const current = files.filter((f) => f.endsWith('.js')).sort();
    assert.ok(current.length > 1); if (names) assert.deepEqual(current, names); else names = current;
  }
});
