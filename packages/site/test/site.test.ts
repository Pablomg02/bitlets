import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { CHAPTERS } from '../src/guide/index.ts';
import { STYLES, TEXTS, pages } from '../src/pages.ts';
import { pictures } from '../src/landing/index.ts';
import { FONTS } from '../src/fonts.ts';
import { LANGUAGES, relative } from '../src/site.ts';

const FILES = new Set([...STYLES.map((name) => `assets/${name}`), 'assets/landing/page.js', ...FONTS.map(([, name]) => `assets/fonts/${name}`)]);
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

test('the stylesheet only asks for files the build copies', () => { for (const name of ['base.css', ...STYLES]) for (const [, url] of readFileSync(join(import.meta.dirname, '../src', name), 'utf8').matchAll(/url\(([^)]+)\)/g)) assert.ok(FILES.has(`assets/${url}`), url); });

test('the landing page has a picture for every stop, on wide and narrow screens', () => { for (const name of pictures) assert.ok(existsSync(join(import.meta.dirname, `../public/landing/${name}.webp`)), name); });

test('both languages tell the same story', () => {
  const shape = (html: string) => ({ headings: html.match(/<h[23]/g)?.length, items: html.match(/<li/g)?.length, pictures: html.match(/<img/g)?.length, rows: html.match(/<tr/g)?.length, paragraphs: html.match(/<p/g)?.length });
  for (const page of ['', ...CHAPTERS.map(({ id }) => (id === 'start' ? 'guide' : `guide/${id}`))]) { const [a, b] = LANGUAGES.map((l) => shape(all.find((p) => p.path === [l === 'en' ? '' : l, page].filter(Boolean).join('/'))!.html)); assert.deepEqual(a, b, page); }
});

test('no placeholder is left in the text, and every picture is described or marked as decoration', () => {
  for (const { path, html } of all) { assert.doesNotMatch(html, /undefined|NaN|\[object|\{\w+\}(?![;}])/, path); for (const [img] of html.matchAll(/<img[^>]*>/g)) assert.match(img, / alt="/, path); }
  for (const l of LANGUAGES) for (const [id, c] of Object.entries(TEXTS[l].chapters)) assert.ok(c.title && c.lead, `${l} ${id}`);
});

test('relative links between folders', () => {
  assert.equal(relative('guide', 'guide/bugs'), 'bugs/'); assert.equal(relative('es/guide/bugs', 'guide/bugs'), '../../../guide/bugs/'); assert.equal(relative('guide', 'guide'), './'); assert.equal(relative('guide/bugs', ''), '../../');
});
