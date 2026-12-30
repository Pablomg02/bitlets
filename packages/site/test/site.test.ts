import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { BOOKS, BRAND, STYLES, lost, pages } from '../src/pages.ts';
import { pictures } from '../src/landing/index.ts';
import { FONTS } from '../src/fonts.ts';
import { LANGUAGES, ORIGIN, folder, placeFrom, relative } from '../src/site.ts';
import { guideIn, type ServerInfo } from '../../client/src/net/api.ts';

const FILES = new Set([...STYLES.map((name) => `assets/${name}`), 'assets/landing/page.js', 'assets/menu.js', ...FONTS.map(([, name]) => `assets/fonts/${name}`), ...BRAND.map((name) => `assets/brand/${name}`)]);
const all = pages(), known = new Set(all.map((p) => p.path));

test('every link and picture leads somewhere', () => {
  for (const { path, html } of all) for (const [, kind, url] of html.matchAll(/\b(href|src)="([^"]+)"/g)) {
    if (/^https:/.test(url!)) continue;
    if (url!.startsWith('#')) { assert.ok(html.includes(`id="${url!.slice(1)}"`), `${path}: ${url}`); continue; }
    const target = posix.join('/', path, url!).slice(1).replace(/\/$/, '');
    if (/^assets\/(guide|landing)\/.*webp$/.test(target)) assert.ok(existsSync(join(import.meta.dirname, '../public', target.replace('assets/', ''))), `${path}: ${target}`);
    else if (target.startsWith('assets/')) assert.ok(FILES.has(target), `${path}: ${target}`);
    else assert.ok(known.has(target), `${path}: ${kind} ${url}`);
  }
});

test('the game links to the guide where it is', () => { for (const l of LANGUAGES) { const path = new URL(guideIn({ guide: 'https://example.com' } as ServerInfo, l)!).pathname; assert.equal(path, `/${folder(l, 'guide')}/`); assert.ok(known.has(path.slice(1, -1))); } assert.equal(guideIn({ guide: '' } as ServerInfo, 'es'), null); assert.equal(guideIn(null, 'es'), null); });

test('no page has a script inside, because the security policy of the server would stop it', () => { for (const html of [...all.map((p) => p.html), lost()]) assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\son\w+="/); });

test('the page for wrong addresses works from anywhere', () => { for (const [, url] of lost().matchAll(/(?:href|src)="([^"]+)"/g)) { const target = url!.slice(1).replace(/\/$/, ''); assert.ok(url!.startsWith('/') && (known.has(target) || FILES.has(target)), url); } });

test('the build leaves every file the pages ask for', () => {
  const out = mkdtempSync(join(tmpdir(), 'bitlets-site-'));
  try {
    execFileSync(process.execPath, ['--import', 'tsx', join(import.meta.dirname, '../build.ts'), `--out=${out}`]);
    for (const file of [...FILES, '404.html', ...all.map((p) => join(p.path, 'index.html'))]) assert.ok(existsSync(join(out, file)), file);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('the stylesheet only asks for files the build copies', () => { for (const name of ['base.css', ...STYLES]) for (const [, url] of readFileSync(join(import.meta.dirname, '../src', name), 'utf8').matchAll(/url\(([^)]+)\)/g)) assert.ok(FILES.has(`assets/${url}`), url); });

test('the landing page has a picture for every stop, on wide and narrow screens', () => { for (const name of pictures) assert.ok(existsSync(join(import.meta.dirname, `../public/landing/${name}.webp`)), name); });

test('both languages tell the same story', () => {
  const shape = (html: string) => ({ headings: html.match(/<h[23]/g)?.length, items: html.match(/<li/g)?.length, pictures: html.match(/<img/g)?.length, rows: html.match(/<tr/g)?.length, paragraphs: html.match(/<p/g)?.length });
  for (const page of ['', ...Object.values(BOOKS).flatMap((b) => b.groups.flatMap((g) => g.chapters).map((id) => (id === 'start' ? b.id : `${b.id}/${id}`)))]) { const [a, b] = LANGUAGES.map((l) => shape(all.find((p) => p.path === [l === 'en' ? '' : l, page].filter(Boolean).join('/'))!.html)); assert.deepEqual(a, b, page); }
});

test('no placeholder is left in the text, and every picture is described or marked as decoration', () => {
  for (const { path, html } of all) { assert.doesNotMatch(html, /undefined|NaN|\[object|\{\w+\}(?![;}])/, path); for (const [img] of html.matchAll(/<img[^>]*>/g)) assert.match(img, / alt="/, path); }
  for (const l of LANGUAGES) for (const b of Object.values(BOOKS)) for (const id of b.groups.flatMap((g) => g.chapters)) { const c = b.chapter(l, id); assert.ok(c.title && c.lead, `${l} ${b.id} ${id}`); }
});

test('relative links between folders', () => {
  assert.equal(relative('guide', 'guide/bugs'), 'bugs/'); assert.equal(relative('es/guide/bugs', 'guide/bugs'), '../../../guide/bugs/'); assert.equal(relative('guide', 'guide'), './'); assert.equal(relative('guide/bugs', ''), '../../');
});

test('the image that builds the website is the one of the game', () => {
  const from = (file: string) => /^FROM (\S+@sha256:\w+)/m.exec(readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8'))![1];
  assert.equal(from('packages/site/deploy/Containerfile'), from('Containerfile'));
});

test('the website of somebody else sends nobody to ours', () => {
  const said = { SITE_DOMAIN: 'example.com', DOMAIN: 'play.example.com', SOURCE_URL: 'https://code.example.org/isle?a=1&b="2"', ROOM_SIZE: '24' }, theirs = pages(false, said), text = (list: typeof theirs, path: string) => list.find((p) => p.path === path)!.html;
  for (const { path, html } of theirs) {
    // The developer guide is about the original project, and it can name its website and its server.
    const ours = [...html.matchAll(/(?:href|src|content)="(https?:[^"]*)"/g)].map(([, url]) => url!).filter((url) => /bitlets\.io|github\.com\/Pablomg02/i.test(url)); if (!/(^|\/)developers/.test(path)) { assert.deepEqual(ours, [], path); assert.doesNotMatch(html, />GitHub</, path); }
    assert.ok(!ours.some((url) => url.includes('bitlets.io')), path); assert.match(html, /<link rel="canonical" href="https:\/\/example\.com\//); assert.match(html, /class="play" href="https:\/\/play\.example\.com\/"/); assert.ok(html.includes('href="https://code.example.org/isle?a=1&amp;b=&quot;2&quot;"'), path);
  }
  for (const [l, official, count] of [['en', 'official server', '23'], ['es', 'servidor oficial', '23']] as const) { assert.ok(text(all, folder(l)).includes(official)); assert.ok(!text(theirs, folder(l)).includes(official)); assert.ok(text(theirs, folder(l, 'guide')).includes(count)); assert.ok(text(theirs, folder(l, 'privacy')).includes('code.example.org')); }
});

test('with half of the settings, and with wrong ones', () => {
  assert.deepEqual(placeFrom({}), placeFrom({ SITE_DOMAIN: '', DOMAIN: ' ', SOURCE_URL: '', ROOM_SIZE: '' })); assert.equal(placeFrom({}).origin, ORIGIN); assert.ok(placeFrom({}).official && placeFrom({}).github);
  assert.equal(placeFrom({ DOMAIN: 'Play.Example.com:8443' }).play, 'https://play.example.com:8443/'); assert.equal(placeFrom({ SITE_DOMAIN: 'bitlets.io', DOMAIN: 'play.bitlets.io' }).official, true); assert.equal(placeFrom({ SOURCE_URL: 'https://github.com/someone/isle' }).code, 'https://github.com/someone/isle');
  for (const bad of ['https://example.com', 'example.com/web', '"><script>', 'a b', '-example.com']) assert.throws(() => placeFrom({ SITE_DOMAIN: bad }), /Expected SITE_DOMAIN to be a domain/, bad);
});
