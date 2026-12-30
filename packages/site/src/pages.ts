import { partsFor } from './parts.ts';
import { CHAPTERS, COVER, GROUPS, slug, type ChapterId, type GuideTexts } from './guide/index.ts';
import { en } from './guide/en.ts';
import { es } from './guide/es.ts';
import { en as enLanding } from './landing/en.ts';
import { es as esLanding } from './landing/es.ts';
import { sections } from './landing/index.ts';
import { sizeOf } from './pictures.ts';
import { LANGUAGES, ORIGIN, PLAY, REPOSITORY, folder, relative, type Language } from './site.ts';

export const TEXTS: Record<Language, GuideTexts> = { en, es };
/** Style sheets, each one built on top of `base.css`. */
export const STYLES = ['styles.css', 'landing.css'] as const;
const LANDINGS = { en: enLanding, es: esLanding };
export interface Page { path: string; html: string }
const plain = (html: string) => html.replace(/<[^>]+>/g, '');
const anchor = (title: string) => plain(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const attribute = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

export function pages(viewer = false): Page[] {
  return LANGUAGES.flatMap((l) => [landing(l, viewer), ...CHAPTERS.map((_, i) => chapter(l, i, viewer))]);
}

/** Everything a page says about itself. `same` gives the folder of the same page in another language, and `picture` is relative to `assets`. */
function head(l: Language, path: string, title: string, description: string, picture: string | null, same: (l: Language) => string, style: string): string {
  const asset = (name: string) => relative(path, 'assets') + name, address = (f: string) => `${ORIGIN}/${f ? `${f}/` : ''}`;
  return `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<meta name="description" content="${attribute(description)}"><link rel="canonical" href="${address(path)}">${LANGUAGES.map((q) => `<link rel="alternate" hreflang="${q}" href="${address(same(q))}">`).join('')}
<meta property="og:title" content="${attribute(title)}"><meta property="og:description" content="${attribute(description)}">${picture ? `<meta property="og:image" content="${ORIGIN}/assets/${picture}">` : ''}
<link rel="preload" href="${asset('fonts/titan-one.woff2')}" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${asset(style)}">`;
}

function landing(l: Language, viewer: boolean): Page {
  const { site, words } = TEXTS[l], path = folder(l), other = LANGUAGES.find((q) => q !== l)!, asset = (name: string) => relative(path, 'assets') + name, link = (to: string) => relative(path, to) + (viewer ? 'index.html' : '');
  const p = partsFor(l, words, (name) => asset(`guide/${name}.webp`)), x = LANDINGS[l](p), guide = link(folder(l, 'guide')), source = `<a href="${REPOSITORY}">GitHub</a>`, play = `<a class="play" href="${PLAY}">${site.play}</a>`;
  return { path, html: `${head(l, path, x.title, x.description, 'landing/d0.webp', (q) => folder(q), 'landing.css')}
<link rel="preload" as="image" href="${asset('landing/d0.webp')}" media="(min-width:861px)"><link rel="preload" as="image" href="${asset('landing/m0.webp')}" media="(max-width:860px)"><script type="module" src="${asset('landing/page.js')}"></script></head><body>
<a class="skip" href="#story">${site.skip}</a>
<div id="back" aria-hidden="true" data-pictures="${asset('landing/')}" data-play="${attribute(x.play)}" data-pause="${attribute(x.pause)}"><canvas></canvas><picture><source media="(max-width:860px)" srcset="${asset('landing/m0.webp')}"><img class="on" src="${asset('landing/d0.webp')}" alt="" fetchpriority="high"></picture></div>
<header class="top"><nav aria-label="Bitlets"><a class="brand" href="#top">Bitlets</a><a href="${guide}">${site.guide}</a>${source}<a lang="${other}" hreflang="${other}" href="${link(folder(other))}">${site.otherLanguage}</a>${play}</nav></header>
<main><section id="top"><div><h1>Bitlets</h1><p>${x.line}</p>${play}<small><span>${x.free}</span><span>${x.keyboard}</span></small></div></section>
${sections(x, p, { source: REPOSITORY, docs: `${REPOSITORY}/blob/main/docs/architecture.md` })}</main>
<footer><p class="brand">Bitlets</p>${play}<nav aria-label="${site.guide}, GitHub"><a href="${guide}">${site.guide}</a>${source}</nav><small>${site.licence}</small></footer>
<button id="motion" type="button" hidden><svg class="stop" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2h4v16H4zM12 2h4v16h-4z"/></svg><svg class="start" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 1l14 9-14 9z"/></svg></button>
</body></html>` };
}

function chapter(l: Language, index: number, viewer: boolean): Page {
  const texts = TEXTS[l], { site } = texts, { id, group } = CHAPTERS[index]!, path = folder(l, 'guide', slug(id)), c = texts.chapters[id], other = LANGUAGES.find((q) => q !== l)!;
  const link = (to: string) => relative(path, to) + (viewer ? 'index.html' : ''), asset = (name: string) => relative(path, 'assets') + name, to = (q: ChapterId) => link(folder(l, 'guide', slug(q)));
  const p = partsFor(l, texts.words, (name) => asset(`guide/${name}.webp`));
  const headings: [string, string][] = [];
  const body = c.body(p, (q, text) => `<a href="${to(q)}">${text}</a>`).trim().replace(/<h2>(.*?)<\/h2>/g, (_, title: string) => { const a = anchor(title); headings.push([a, plain(title)]); return `<h2 id="${a}">${title}</h2>`; });
  const before = CHAPTERS[index - 1], after = CHAPTERS[index + 1], cover = COVER[id], title = id === 'start' ? site.title : `${c.title} · ${site.title}`;
  const picture = () => { const [w, h] = sizeOf(cover); return `<img src="${asset(`guide/${cover}.webp`)}" width="${w}" height="${h}" alt="${attribute(c.alt)}" fetchpriority="high">`; };
  const menu = GROUPS.map((g) => `<div><h2>${texts.groups[g.id]}</h2><ul>${g.chapters.map((q) => `<li><a href="${to(q)}"${q === id ? ' aria-current="page"' : ''}>${texts.chapters[q].title}</a></li>`).join('')}</ul></div>`).join('');
  const step = (q: typeof before, cls: string, label: string) => (q ? `<a class="${cls}" href="${to(q.id)}" style="--c:var(--${q.group})"><span>${label}</span><b>${texts.chapters[q.id].title}</b></a>` : '');
  return { path, html: `${head(l, path, title, c.lead, cover ? `guide/${cover}.webp` : null, (q) => folder(q, 'guide', slug(id)), 'styles.css')}</head><body>
<a class="skip" href="#text">${site.skip}</a>
<header class="top"><a class="brand" href="${link(folder(l))}">Bitlets</a><a class="hide" href="${to('start')}" aria-current="true">${site.guide}</a><a class="hide" href="${REPOSITORY}">GitHub</a><a class="lang" lang="${other}" hreflang="${other}" href="${link(folder(other, 'guide', slug(id)))}">${site.otherLanguage}</a><a class="play" href="${PLAY}">${site.play}</a></header>
<div class="frame"><details class="side" open><summary>${site.menu}: <span>${c.title}</span></summary><nav aria-label="${site.chapters}">${menu}</nav></details>
<main style="--c:var(--${group})"><article><div class="head${cover ? '' : ' bare'}"><h1>${c.title}</h1><p>${c.lead}</p>${cover ? picture() : ''}</div>
<div class="cols"><div class="text" id="text">${body}<nav class="pager" aria-label="${site.previous} / ${site.next}">${step(before, 'from', site.previous)}${step(after, 'to', site.next)}</nav></div>
${headings.length > 1 ? `<nav class="toc" aria-label="${site.onThisPage}"><b>${site.onThisPage}</b><ul>${headings.map(([a, h]) => `<li><a href="#${a}">${h}</a></li>`).join('')}</ul></nav>` : ''}</div></article></main></div>
<footer><p>${site.licence}</p><a href="${REPOSITORY}">GitHub</a><a href="${PLAY}">${site.play}</a></footer>
<script>{const d=document.querySelector('.side'),m=matchMedia('(max-width:900px)'),f=()=>{d.open=!m.matches};f();m.addEventListener('change',f);d.querySelector('summary').addEventListener('click',(e)=>{if(!m.matches)e.preventDefault()})}</script>
</body></html>` };
}
