/**
 * Builds the site as plain files in `packages/site/dist`:
 *   npx tsx packages/site/build.ts
 * With `--viewer` the links name their index.html, for viewers that do not serve folders.
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pages } from './src/pages.ts';

const here = import.meta.dirname, out = join(here, 'dist'), viewer = process.argv.includes('--viewer');
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'assets/fonts'), { recursive: true });
for (const { path, html } of pages(viewer)) { mkdirSync(join(out, path), { recursive: true }); writeFileSync(join(out, path, 'index.html'), html); }
cpSync(join(here, 'public/guide'), join(out, 'assets/guide'), { recursive: true });
cpSync(join(here, 'src/styles.css'), join(out, 'assets/styles.css'));
// The fonts are the ones the game already uses.
const fonts = createRequire(join(here, '../client/package.json')), file = (name: string) => join(dirname(fonts.resolve(`${name}/package.json`)), 'files');
cpSync(join(file('@fontsource/titan-one'), 'titan-one-latin-400-normal.woff2'), join(out, 'assets/fonts/titan-one.woff2'));
cpSync(join(file('@fontsource-variable/figtree'), 'figtree-latin-wght-normal.woff2'), join(out, 'assets/fonts/figtree.woff2'));
cpSync(join(file('@fontsource-variable/figtree'), 'figtree-latin-ext-wght-normal.woff2'), join(out, 'assets/fonts/figtree-ext.woff2'));
console.log(`Site built in ${out}`);
