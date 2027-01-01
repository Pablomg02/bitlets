/** The landing page: its texts and how they are laid out over the journey of `stops.ts`. */
import type { Parts } from '../parts.ts';
import { STOPS } from './stops.ts';

type Entry = [title: string, ...paragraphs: string[]];
export interface LandingTexts {
  title: string; description: string; line: string; free: string; /** Before 1.0.0. The last sentence leads to where one can help. */ alpha(help: string): string;
  story: Entry; bugs: Entry; /** What each bug is like, in one line. */ cast: { leak: string; daemon: string; firewall: string; goose: string; monolith: string };
  tokens: Entry; match: Entry; prepare: Entry; hunt: Entry; machines: Entry; pacts: Entry; cloud: Entry; /** The plot of each player, and what everything is for. */ home: Entry; lose: string; controls: string;
  fair: Entry; open: Entry; code: string; docs: string; licences: Entry[];
  play: string; pause: string;
}
/** Upright phones and small tablets: the text goes below the scene, and the pictures are narrow. Also in `page.ts`, `journey.ts` and landing.css. */
export const PHONE = '(max-width:860px) and (min-height:481px)';
export const pictures = STOPS.flatMap((_, i) => [`d${i}`, `m${i}`]);

/**
 * Sections of the page, in the order of the stops. Each one is the text of the stop with its id, in steps: on a small screen every step
 * is a plate of its own and they take turns, so none may hold more than a heading and a paragraph, or two short entries.
 */
export function sections(x: LandingTexts, p: Parts, links: { source: string; docs: string }): string {
  const step = (html: string, more = '') => `<div class="step${more}"><div>${html}</div></div>`, text = (q: string) => `<p>${q}</p>`;
  /** One step for each paragraph, and the title goes with the first. `end` goes with the last one. */
  const entry = ([title, ...rest]: Entry, level = 2, end = '') => rest.map((q, i) => step(`${i ? '' : `<h${level}>${title}</h${level}>`}${text(q)}${i === rest.length - 1 ? end : ''}`)).join('');
  const pairs = <T>(list: readonly T[]) => list.flatMap((_, i) => (i % 2 ? [] : [list.slice(i, i + 2)])), short = (title: string, q: string) => `<div><h3>${title}</h3>${text(q)}</div>`;
  const bodies: Record<string, string> = {
    story: entry(x.story),
    bugs: `${entry(x.bugs)}<div class="cast">${pairs(['leak', 'daemon', 'firewall', 'goose', 'monolith'] as const).map((two) => step(two.map((id) => short(p.words.bugNames[id], x.cast[id])).join(''))).join('')}</div>`,
    tokens: entry(x.tokens), match: entry(x.match) + entry(x.prepare, 3), hunt: entry(x.hunt), machines: entry(x.machines), pacts: entry(x.pacts),
    cloud: `${entry(x.cloud)}${step(text(`<strong>${x.lose}</strong>`))}${step(`<h3>${x.controls}</h3>${p.keys()}`, ' controls')}`,
    home: entry(x.home),
    fair: entry(x.fair),
    open: `${entry(x.open, 2, `<p class="go"><a class="button" href="${links.source}">${x.code}</a><a class="button light" href="${links.docs}">${x.docs}</a></p>`)}${pairs(x.licences).map((two) => step(two.map(([title, ...rest]) => short(title, rest.join(' '))).join(''), ' aside')).join('')}`,
  };
  return STOPS.slice(1).map((s) => { const body = bodies[s.id]; if (!body) throw new Error(`No text for ${s.id}`); return `<section id="${s.id}" class="${s.text}${s.id === 'fair' ? ' dark' : ''}"><div class="plate"><div>${body}</div></div></section>`; }).join('\n');
}
