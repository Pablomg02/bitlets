/**
 * Builds the site as plain files in `packages/site/dist`:
 *   npx tsx packages/site/build.ts
 * With `--viewer` the links name their index.html, for viewers that do not serve folders.
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { FONTS } from './src/fonts.ts';
import { pages } from './src/pages.ts';

const here = import.meta.dirname, out = join(here, 'dist'), viewer = process.argv.includes('--viewer');
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'assets/fonts'), { recursive: true });
for (const { path, html } of pages(viewer)) { mkdirSync(join(out, path), { recursive: true }); writeFileSync(join(out, path, 'index.html'), html); }
cpSync(join(here, 'public/guide'), join(out, 'assets/guide'), { recursive: true });
cpSync(join(here, 'src/styles.css'), join(out, 'assets/styles.css'));
// The fonts are the ones the game already uses.
const client = createRequire(join(here, '../client/package.json'));
for (const [pack, name, file] of FONTS) cpSync(join(dirname(client.resolve(`${pack}/package.json`)), 'files', file), join(out, 'assets/fonts', name));
console.log(`Site built in ${out}`);
