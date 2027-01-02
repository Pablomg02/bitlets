import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { build } from 'vite';

test('the build leaves compressed copies of everything but fonts and photographs', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-build-'));
  try {
    await build({ root: join(import.meta.dirname, '..'), logLevel: 'error', build: { outDir: dir, emptyOutDir: true } });
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.\w+$/.test(f) && !/\.(br|gz)$/.test(f)).map((f) => join(dir, f)), text = files.filter((f) => /\.(html|js|css|svg)$/.test(f));
    assert.ok(text.length > 3); assert.ok(files.length > text.length);
    for (const f of files) {
      if (!text.includes(f)) { assert.ok(!existsSync(`${f}.br`) && !existsSync(`${f}.gz`), f); continue; }
      const whole = readFileSync(f); assert.deepEqual(brotliDecompressSync(readFileSync(`${f}.br`)), whole, f); assert.deepEqual(gunzipSync(readFileSync(`${f}.gz`)), whole, f);
    }
  } finally { rmSync(dir, { recursive: true }); }
});

test('a new version with the same client changes the page and leaves the scripts in the cache', async () => {
  const previous = process.env.VERSION;
  const assets = async (version: string) => {
    process.env.VERSION = version;
    const built = await build({ root: join(import.meta.dirname, '..'), logLevel: 'error', build: { write: false } });
    const files = [built].flat().flatMap((b) => 'output' in b ? b.output : []), page = files.find((f) => f.fileName === 'index.html');
    assert.ok(page?.type === 'asset' && String(page.source).includes('data-version="' + version + '"'));
    const links = files.filter((f) => /\/(figtree-latin-wght-normal|titan-one-latin-400-normal|three)-/.test(f.fileName));
    assert.equal(links.length, 3);
    for (const f of links) assert.ok(String(page.source).includes('href="/' + f.fileName + '"'));
    const scripts = files.filter((f) => f.fileName.endsWith('.js')).map((f) => f.fileName);
    assert.ok(scripts.length > 1);
    return scripts.sort();
  };
  try { assert.deepEqual(await assets('0.2.3'), await assets('0.2.4')); }
  finally { if (previous === undefined) delete process.env.VERSION; else process.env.VERSION = previous; }
});
