import { AHEAD, PRIVACY, REVISED, SAID, factsFrom, type Said } from './privacy/index.ts';
import { partsFor, type Parts } from './parts.ts';
import { COVER as DEVELOPER_COVER, GROUPS as DEVELOPER_GROUPS } from './developers/index.ts';
import { en as enDevelopers } from './developers/en.ts';
import { es as esDevelopers } from './developers/es.ts';
import { developerParts } from './developers/parts.ts';
import { COVER, GROUPS, type GuideTexts } from './guide/index.ts';
import { en } from './guide/en.ts';
import { es } from './guide/es.ts';
import { en as enLanding } from './landing/en.ts';
import { es as esLanding } from './landing/es.ts';
import { PHONE, sections } from './landing/index.ts';
import { sizeOf } from './pictures.ts';
import { LANGUAGES, PLACE, REPOSITORY, folder, placeFrom, relative, type Language, type Place } from './site.ts';

export const TEXTS: Record<Language, GuideTexts> = { en, es };
/** Style sheets, each one built on top of `base.css`. */
export const STYLES = ['styles.css', 'landing.css'] as const;
export const DEVELOPERS = { en: enDevelopers, es: esDevelopers };
type To = (id: string, text: string) => string;
interface BookChapter { title: string; lead: string; alt: string; body(p: Parts, to: To, other: To): string }
/** A guide: a menu of chapters, the first of which is its front page. `colour` is one of the four at the top of styles.css. */
interface Book { id: 'guide' | 'developers'; groups: readonly { id: string; colour: string; chapters: readonly string[] }[]; cover: Record<string, string>; title(l: Language): string; group(l: Language, id: string): string; chapter(l: Language, id: string): BookChapter }
export const BOOKS: Record<Book['id'], Book> = {
  guide: { id: 'guide', groups: GROUPS.map((g) => ({ ...g, colour: g.id })), cover: COVER, title: (l) => TEXTS[l].site.title, group: (l, id) => TEXTS[l].groups[id as never], chapter: (l, id) => TEXTS[l].chapters[id as never] },
  developers: {
    id: 'developers', groups: DEVELOPER_GROUPS, cover: DEVELOPER_COVER, title: (l) => DEVELOPERS[l].title, group: (l, id) => DEVELOPERS[l].groups[id as never],
    chapter: (l, id) => { const c: (typeof DEVELOPERS)['en']['chapters']['start'] = DEVELOPERS[l].chapters[id as never]; return { ...c, body: (p, to, other) => c.body({ ...p, ...developerParts(p, DEVELOPERS[l]) }, to, other) }; },
  },
};
/** Address of a chapter inside its guide. */
const slug = (id: string) => (id === 'start' ? '' : id);
const LANDINGS = { en: enLanding, es: esLanding };
export interface Page { path: string; html: string }
const plain = (html: string) => html.replace(/<[^>]+>/g, '');
const anchor = (title: string) => plain(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const attribute = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** Settings that the website shares with the game. */
export const TAKEN = [...PLACE, ...SAID] as const;
export type Settings = Partial<Record<(typeof TAKEN)[number] | typeof AHEAD | 'COMING_SOON' | 'VERSION', string>>;
export function pages(viewer = false, said: Settings = {}): Page[] {
  const place = placeFrom(said);
  return LANGUAGES.flatMap((l) => [landing(l, viewer, place), notice(l, viewer, place, said), ...Object.values(BOOKS).flatMap((book) => book.groups.flatMap((g) => g.chapters).map((_, i) => chapter(l, book, i, viewer, place)))]);
}

/** The files of `packages/client/public/brand` that the pages use. */
export const BRAND = ['logo.svg', 'icon.svg', 'icon-192.png', 'apple-touch-icon.png', 'share.jpg'] as const;
/** `assets` is the way to that folder. */
const logo = (assets: string) => `<img src="${assets}brand/logo.svg" width="3720" height="1222" alt="Bitlets">`;
const icons = (assets: string) => `<link rel="icon" href="${assets}brand/icon-192.png" sizes="192x192" type="image/png"><link rel="icon" href="${assets}brand/icon.svg" sizes="any" type="image/svg+xml"><link rel="apple-touch-icon" href="${assets}brand/apple-touch-icon.png">`;

/** The way into the game, or when it opens. */
const way = (l: Language, { play }: Place) => (play ? `<a class="play" href="${play}">${TEXTS[l].site.play}</a>` : `<span class="play soon">${TEXTS[l].site.soon}</span>`);
/** The same in the footer of the guides, where it is one more link. */
const wayBelow = (l: Language, { play }: Place) => (play ? `<a href="${play}">${TEXTS[l].site.play}</a>` : '');

/** The licence of the pages and, on the website of somebody else, where they come from. */
const credit = (l: Language, { original }: Place) => `${original ? '' : `${TEXTS[l].site.basedOn} <a href="${REPOSITORY}">Bitlets</a>. `}${TEXTS[l].site.licence}`;
/** What the link to the code is called. */
const codeName = (l: Language, { github }: Place) => (github ? 'GitHub' : TEXTS[l].site.code);

/** Everything a page says about itself. `same` gives the folder of the same page in another language, and `picture` is relative to `assets`. */
function head(l: Language, path: string, title: string, description: string, picture: string, same: (l: Language) => string, style: string, { origin }: Place): string {
  const asset = (name: string) => relative(path, 'assets') + name, address = (f: string) => `${origin}/${f ? `${f}/` : ''}`;
  return `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<meta name="description" content="${attribute(description)}"><link rel="canonical" href="${address(path)}">${LANGUAGES.map((q) => `<link rel="alternate" hreflang="${q}" href="${address(same(q))}">`).join('')}
<meta property="og:title" content="${attribute(title)}"><meta property="og:description" content="${attribute(description)}"><meta property="og:image" content="${origin}/assets/${picture}"><meta name="twitter:card" content="summary_large_image">
${icons(asset(''))}
<link rel="preload" href="${asset('fonts/titan-one.woff2')}" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${asset(style)}">`;
}

function landing(l: Language, viewer: boolean, place: Place): Page {
  const { site, words } = TEXTS[l], path = folder(l), other = LANGUAGES.find((q) => q !== l)!, asset = (name: string) => relative(path, 'assets') + name, link = (to: string) => relative(path, to) + (viewer ? 'index.html' : '');
  const p = partsFor(l, words, (name) => asset(`guide/${name}.webp`), place), x = LANDINGS[l](p), guide = `<a href="${link(folder(l, 'guide'))}">${site.guide}</a>`, developers = `<a href="${link(folder(l, 'developers'))}">${site.developers}</a>`, source = `<a href="${attribute(place.code)}">${codeName(l, place)}</a>`, play = way(l, place);
  return { path, html: `${head(l, path, x.title, x.description, 'brand/share.jpg', (q) => folder(q), 'landing.css', place)}
<link rel="preload" as="image" href="${asset('landing/d0.webp')}" media="(min-width:861px),(max-height:480px)"><link rel="preload" as="image" href="${asset('landing/m0.webp')}" media="${PHONE}"><script type="module" src="${asset('landing/page.js')}"></script></head><body>
<a class="skip" href="#story">${site.skip}</a>
<div id="back" aria-hidden="true" data-pictures="${asset('landing/')}" data-play="${attribute(x.play)}" data-pause="${attribute(x.pause)}"><canvas></canvas><picture><source media="${PHONE}" srcset="${asset('landing/m0.webp')}"><img class="on" src="${asset('landing/d0.webp')}" alt="" fetchpriority="high"></picture></div>
<header class="top"><nav aria-label="Bitlets"><a class="brand" href="#top">${logo(asset(''))}</a>${guide}${developers.replace('<a ', '<a class="roomy" ')}${source}<a lang="${other}" hreflang="${other}" href="${link(folder(other))}">${site.otherLanguage}</a>${play}</nav></header>
<main><section id="top"><div><h1>${logo(asset(''))}</h1><div class="hello"><p>${x.line}</p>${play}${place.suggest ? `<a class="button light" href="${place.suggest}">${site.suggest}</a>` : ''}</div>${place.alpha ? `<p class="alpha">${x.alpha(link(folder(l, 'developers', 'join')))}</p>` : ''}<small class="small"><span>${x.free}</span></small></div></section>
${sections(x, p, { source: attribute(place.code), docs: link(folder(l, 'developers')) })}</main>
<footer><p class="brand">${logo(asset(''))}</p>${play}<nav aria-label="${site.guide}, ${site.developers}, ${codeName(l, place)}, ${PRIVACY[l].title}">${guide}${developers}${source}<a href="${link(folder(l, 'privacy'))}">${PRIVACY[l].title}</a></nav><small>${credit(l, place)}</small></footer>
<button id="motion" type="button" hidden><svg class="stop" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2h4v16H4zM12 2h4v16h-4z"/></svg><svg class="start" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 1l14 9-14 9z"/></svg></button>
</body></html>` };
}

/** The privacy notice. */
function notice(l: Language, viewer: boolean, place: Place, said: Said): Page {
  const { site } = TEXTS[l], x = PRIVACY[l], path = folder(l, 'privacy'), other = LANGUAGES.find((q) => q !== l)!, asset = (name: string) => relative(path, 'assets') + name, link = (to: string) => relative(path, to) + (viewer ? 'index.html' : '');
  const guide = `href="${link(folder(l, 'guide'))}">${site.guide}</a>`, developers = `href="${link(folder(l, 'developers'))}">${site.developers}</a>`, day = new Intl.DateTimeFormat(l, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${REVISED}T12:00:00Z`));
  return { path, html: `${head(l, path, `${x.title} · Bitlets`, x.lead, 'brand/share.jpg', (q) => folder(q, 'privacy'), 'styles.css', place)}</head><body>
<a class="skip" href="#text">${site.skip}</a>
<header class="top"><a class="brand" href="${link(folder(l))}">${logo(asset(''))}</a><a class="hide" ${guide}<a class="hide" ${developers}<a class="hide" href="${attribute(place.code)}">${codeName(l, place)}</a><a class="lang" lang="${other}" hreflang="${other}" href="${link(folder(other, 'privacy'))}">${site.otherLanguage}</a>${way(l, place)}</header>
<main class="alone" style="--c:var(--survive)"><article><div class="head bare"><h1>${x.title}</h1><p>${x.lead}</p></div>
<div class="cols"><div class="text" id="text">${x.body(factsFrom(said, l), place.play && `${place.play}legal/privacy?lang=${l}`, place.github ? null : attribute(new URL(place.code).host)).trim()}
<p><small>${x.revised} <time datetime="${REVISED}">${day}</time>.</small></p></div></div></article></main>
<footer><p>${credit(l, place)}</p><a ${guide}<a ${developers}<a href="${attribute(place.code)}">${codeName(l, place)}</a><a href="${link(path)}" aria-current="page">${x.title}</a>${wayBelow(l, place)}</footer>
</body></html>` };
}

/** What people see at an address that does not exist, in both languages. It can appear anywhere, so its addresses start from the root. */
export function lost(): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bitlets</title><meta name="robots" content="noindex">${icons('/assets/')}<link rel="stylesheet" href="/assets/styles.css"></head><body>
<header class="top"><a class="brand" href="/">${logo('/assets/')}</a></header>
<main class="lost">${LANGUAGES.map((l) => `<div lang="${l}"><h1>${TEXTS[l].site.lost[0]}</h1><p>${TEXTS[l].site.lost[1]}</p><p><a href="/${folder(l) ? `${folder(l)}/` : ''}">${TEXTS[l].site.home}</a> · <a href="/${folder(l, 'guide')}/">${TEXTS[l].site.guide}</a></p></div>`).join('')}</main></body></html>`;
}

function chapter(l: Language, book: Book, index: number, viewer: boolean, place: Place): Page {
  const texts = TEXTS[l], { site } = texts, all = book.groups.flatMap((g) => g.chapters.map((q) => ({ id: q, colour: g.colour }))), { id, colour } = all[index]!, path = folder(l, book.id, slug(id)), c = book.chapter(l, id), other = LANGUAGES.find((q) => q !== l)!;
  const link = (to: string) => relative(path, to) + (viewer ? 'index.html' : ''), asset = (name: string) => relative(path, 'assets') + name, to = (q: string) => link(folder(l, book.id, slug(q))), front = (b: Book['id']) => link(folder(l, b));
  const p = partsFor(l, texts.words, (name) => asset(`guide/${name}.webp`), place);
  const headings: [string, string][] = [];
  const body = c.body(p, (q, text) => `<a href="${to(q)}">${text}</a>`, (q, text) => `<a href="${link(folder(l, 'guide', slug(q)))}">${text}</a>`).trim().replace(/<h2>(.*?)<\/h2>/g, (_, title: string) => { const a = anchor(title); headings.push([a, plain(title)]); return `<h2 id="${a}">${title}</h2>`; });
  const before = all[index - 1], after = all[index + 1], cover = book.cover[id]!, title = id === 'start' ? book.title(l) : `${c.title} · ${book.title(l)}`;
  const picture = () => { const [w, h] = sizeOf(cover); return `<img src="${asset(`guide/${cover}.webp`)}" width="${w}" height="${h}" alt="${attribute(c.alt)}" fetchpriority="high">`; };
  const menu = book.groups.map((g) => `<div><h2>${book.group(l, g.id)}</h2><ul>${g.chapters.map((q) => `<li><a href="${to(q)}"${q === id ? ' aria-current="page"' : ''}>${book.chapter(l, q).title}</a></li>`).join('')}</ul></div>`).join('');
  const step = (q: typeof before, cls: string, label: string) => (q ? `<a class="${cls}" href="${to(q.id)}" style="--c:var(--${q.colour})"><span>${label}</span><b>${book.chapter(l, q.id).title}</b></a>` : '');
  return { path, html: `${head(l, path, title, c.lead, cover ? `guide/${cover}.webp` : 'brand/share.jpg', (q) => folder(q, book.id, slug(id)), 'styles.css', place)}</head><body>
<a class="skip" href="#text">${site.skip}</a>
<header class="top"><a class="brand" href="${link(folder(l))}">${logo(asset(''))}</a>${(['guide', 'developers'] as const).map((b) => `<a class="hide" href="${front(b)}"${b === book.id ? ' aria-current="true"' : ''}>${b === 'guide' ? site.guide : site.developers}</a>`).join('')}<a class="hide" href="${attribute(place.code)}">${codeName(l, place)}</a><a class="lang" lang="${other}" hreflang="${other}" href="${link(folder(other, book.id, slug(id)))}">${site.otherLanguage}</a>${way(l, place)}</header>
<div class="frame"><details class="side" open><summary>${site.menu}: <span>${c.title}</span></summary><nav aria-label="${site.chapters}">${menu}</nav></details>
<main style="--c:var(--${colour})"><article><div class="head${cover ? '' : ' bare'}"><h1>${c.title}</h1><p>${c.lead}</p>${cover ? picture() : ''}</div>
<div class="cols"><div class="text" id="text">${body}<nav class="pager" aria-label="${site.previous} / ${site.next}">${step(before, 'from', site.previous)}${step(after, 'to', site.next)}</nav></div>
${headings.length > 1 ? `<nav class="toc" aria-label="${site.onThisPage}"><b>${site.onThisPage}</b><ul>${headings.map(([a, h]) => `<li><a href="#${a}">${h}</a></li>`).join('')}</ul></nav>` : ''}</div></article></main></div>
<footer><p>${credit(l, place)}</p><a href="${front('guide')}">${site.guide}</a><a href="${front('developers')}">${site.developers}</a><a href="${attribute(place.code)}">${codeName(l, place)}</a><a href="${link(folder(l, 'privacy'))}">${PRIVACY[l].title}</a>${wayBelow(l, place)}</footer>
<script src="${asset('menu.js')}"></script>
</body></html>` };
}
