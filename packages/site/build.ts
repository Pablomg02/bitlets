/**
 * Builds the site as plain files in `packages/site/dist`:
 *   npx tsx packages/site/build.ts
 * With `--viewer` the links name their index.html, for viewers that do not serve folders. With `--out=folder` they go somewhere else.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build } from 'esbuild';
import { FONTS } from './src/fonts.ts';
import { PAGES, SAID } from './src/privacy/index.ts';
import { ORIGIN, placeFrom } from './src/site.ts';
import { BRAND, STYLES, lost, pages } from './src/pages.ts';

const here = import.meta.dirname, out = process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? join(here, 'dist'), viewer = process.argv.includes('--viewer');
rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'assets/fonts'), { recursive: true });
for (const { path, html } of pages(viewer, process.env)) { mkdirSync(join(out, path), { recursive: true }); writeFileSync(join(out, path, 'index.html'), html); }
writeFileSync(join(out, '404.html'), lost());
cpSync(join(here, 'public'), join(out, 'assets'), { recursive: true });
for (const name of BRAND) cpSync(join(here, '../client/public/brand', name), join(out, 'assets/brand', name));
for (const name of STYLES) writeFileSync(join(out, 'assets', name), `${readFileSync(join(here, 'src/base.css'), 'utf8')}\n${readFileSync(join(here, 'src', name), 'utf8')}`);
await build({ entryPoints: [join(here, 'src/menu.ts')], outdir: join(out, 'assets'), bundle: true, format: 'iife', target: 'es2022', minify: true, logLevel: 'warning' });
// The 3D background goes in a file of its own, so the page does not wait for it.
await build({ entryPoints: { page: join(here, 'src/landing/page.ts') }, outdir: join(out, 'assets/landing'), bundle: true, splitting: true, format: 'esm', target: 'es2022', minify: true, logLevel: 'warning' });
// The fonts are the ones the game already uses.
const client = createRequire(join(here, '../client/package.json'));
for (const [pack, name, file] of FONTS) cpSync(join(dirname(client.resolve(`${pack}/package.json`)), 'files', file), join(out, 'assets/fonts', name));
const place = placeFrom(process.env);
// On GitHub Pages the page already knows whose machine it is and what is written down there.
const missing = SAID.filter((k) => !process.env[k] && !(k === 'HOSTING_PROVIDER' && process.env.SERVER_COUNTRY) && !(process.env.HOSTING_PROVIDER === PAGES && !k.startsWith('OPERATOR_')));
if (missing.length) console.warn(`The privacy page says that these are not known: ${missing.join(', ')}. docs/site.md says where they come from`);
if (place.play && place.official !== (place.origin === ORIGIN)) console.warn(`The website is ${place.origin} but its Play button goes to ${place.play}. Set both SITE_DOMAIN and DOMAIN`);
console.log(`Site built in ${out}, for ${place.origin}`);
