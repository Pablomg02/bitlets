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
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.\w+$/.test(f) && !/\.(br|gz)$/.test(f)).map((f) => join(dir, f)), text = files.filter((f) => /\.(html|js|css|svg|webmanifest)$/.test(f));
    assert.ok(text.length > 3); assert.ok(files.length > text.length);
    for (const f of files) {
      if (!text.includes(f)) { assert.ok(!existsSync(`${f}.br`) && !existsSync(`${f}.gz`), f); continue; }
      const whole = readFileSync(f); assert.deepEqual(brotliDecompressSync(readFileSync(`${f}.br`)), whole, f); assert.deepEqual(gunzipSync(readFileSync(`${f}.gz`)), whole, f);
    }
  } finally { rmSync(dir, { recursive: true }); }
});
