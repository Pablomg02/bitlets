import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

/** The kinds of file that shrink. Fonts, pictures and sounds are compressed inside already. */
const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.webmanifest', '.map']);

/**
 * Leaves a Brotli and a gzip copy next to every text file of a finished build, and the server sends them as they are. Both use their slowest
 * settings, which are what they do by default and level 9: it happens once, here, and not on each visit. Browsers only take Brotli over HTTPS.
 */
export function compress(dir: string) {
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!f.isFile() || !TEXT.has(extname(f.name))) continue;
    const path = join(f.parentPath, f.name), whole = readFileSync(path);
    for (const [end, small] of [['.br', brotliCompressSync(whole)], ['.gz', gzipSync(whole, { level: 9 })]] as const) if (small.length < whole.length) writeFileSync(path + end, small);
  }
}
