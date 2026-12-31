/** The landing page: its texts and how they are laid out over the journey of `stops.ts`. */
import type { Parts } from '../parts.ts';
import { STOPS } from './stops.ts';

type Entry = [title: string, ...paragraphs: string[]];
export interface LandingTexts {
  title: string; description: string; line: string; free: string;
  story: Entry; bugs: Entry; /** What each bug is like, in one line. */ cast: { leak: string; daemon: string; firewall: string; goose: string };
  tokens: Entry; match: Entry; prepare: Entry; hunt: Entry; machines: Entry; pacts: Entry; cloud: Entry; /** The plot of each player, and what everything is for. */ home: Entry; lose: string; controls: string;
  fair: Entry; open: Entry; code: string; docs: string; licences: Entry[];
  play: string; pause: string;
}
export const pictures = STOPS.flatMap((_, i) => [`d${i}`, `m${i}`]);

/** Sections of the page, in the order of the stops. Each one is the text of the stop with its id. */
export function sections(x: LandingTexts, p: Parts, links: { source: string; docs: string }): string {
  const text = (list: string[]) => list.map((q) => `<p>${q}</p>`).join(''), entry = ([title, ...rest]: Entry, level = 2) => `<h${level}>${title}</h${level}>${text(rest)}`, split = ([title, ...rest]: Entry, more = '') => `<h2>${title}</h2><div class="stack">${text(rest)}</div>${more}`;
  const bodies: Record<string, string> = {
    story: split(x.story),
    bugs: split(x.bugs, `<div class="cast">${(['leak', 'daemon', 'firewall', 'goose'] as const).map((id) => `<div><h3>${p.words.bugNames[id]}</h3><p>${x.cast[id]}</p></div>`).join('')}</div>`),
    tokens: entry(x.tokens), match: entry(x.match) + entry(x.prepare, 3), hunt: entry(x.hunt), machines: entry(x.machines), pacts: entry(x.pacts),
    cloud: `${entry(x.cloud)}<p><strong>${x.lose}</strong></p><div class="controls"><h3>${x.controls}</h3>${p.keys()}</div>`,
    home: entry(x.home),
    fair: split(x.fair),
    open: `<div class="stack">${entry(x.open)}<p class="go"><a class="button" href="${links.source}">${x.code}</a><a class="button light" href="${links.docs}">${x.docs}</a></p></div><div class="stack">${x.licences.map((q) => entry(q, 3)).join('')}</div>`,
  };
  return STOPS.slice(1).map((s) => { const body = bodies[s.id]; if (!body) throw new Error(`No text for ${s.id}`); return `<section id="${s.id}" class="${s.text}${s.id === 'fair' ? ' dark' : ''}"><div class="plate"><div>${body}</div></div></section>`; }).join('\n');
}
