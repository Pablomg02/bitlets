import { partsFor } from './parts.ts';
import { CHAPTERS, COVER, GROUPS, slug, type ChapterId, type GuideTexts } from './guide/index.ts';
import { en } from './guide/en.ts';
import { es } from './guide/es.ts';
import { sizeOf } from './pictures.ts';
import { LANGUAGES, ORIGIN, PLAY, REPOSITORY, folder, relative, type Language } from './site.ts';

export const TEXTS: Record<Language, GuideTexts> = { en, es };
export interface Page { path: string; html: string }
const plain = (html: string) => html.replace(/<[^>]+>/g, '');
const anchor = (title: string) => plain(title).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const attribute = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

export function pages(viewer = false): Page[] {
  const all = LANGUAGES.flatMap((l) => CHAPTERS.map((c, i) => chapter(l, i, viewer)));
  // Until the landing page moves here, the root opens the guide.
  const go = LANGUAGES.map((l) => ({ path: folder(l), html: `<!doctype html><html lang="${l}"><meta charset="utf-8"><title>Bitlets</title><meta http-equiv="refresh" content="0; url=guide/${viewer ? 'index.html' : ''}"><a href="guide/${viewer ? 'index.html' : ''}">${TEXTS[l].site.guide}</a></html>` }));
  return [...go, ...all];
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
  return { path, html: `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<meta name="description" content="${attribute(c.lead)}"><link rel="canonical" href="${ORIGIN}/${path}/">${LANGUAGES.map((q) => `<link rel="alternate" hreflang="${q}" href="${ORIGIN}/${folder(q, 'guide', slug(id))}/">`).join('')}
<meta property="og:title" content="${title}"><meta property="og:description" content="${attribute(c.lead)}">${cover ? `<meta property="og:image" content="${ORIGIN}/assets/guide/${cover}.webp">` : ''}
<link rel="preload" href="${asset('fonts/titan-one.woff2')}" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${asset('styles.css')}"></head><body>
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
