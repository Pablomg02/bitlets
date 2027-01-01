import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { VERSION, isAlpha } from '@bitlets/shared';
import { MOST_DAYS, REPOSITORY, type Config } from '../config.ts';
import { en } from './en.ts';
import { es } from './es.ts';
import { escape, link, reach } from './html.ts';

export const LEGAL_PAGES = ['privacy', 'terms', 'notice'] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];
export const LEGAL_LANGUAGES = ['en', 'es'] as const;
export type LegalLanguage = (typeof LEGAL_LANGUAGES)[number];

/** What the texts take from the settings of the server, ready to be put in a page. What the host has not said is null. */
export interface Facts {
  server: string; operator: string | null; contact: string | null; /** Whether that contact is an email. */ byEmail: boolean; details: string | null; hosting: string | null; country: string | null;
  /** The company that the connections pass through, and whether it is the one that these pages know about. */
  network: string | null; cloudflare: boolean; /** Whether the game is an alpha. */ alpha: boolean;
  /** Whether that country is outside the European Economic Area, where the GDPR is law. */
  outside: boolean;
  /** Periods, such as "2 years" or "90 days". No days at all means that there is nothing to keep. */
  inactive: string; /** Whether accounts are kept for less than what every server says at first, so some people may have been told longer. */ shortened: boolean; telemetry: string; backups: string | null; logs: string | null; noBackups: boolean; noLogs: boolean;
  minimumAge: number; signup: boolean; /** Whether players can send suggestions. */ suggestions: boolean; source: string; /** Whether the host says that the game is not the original. */ changed: boolean;
}
export interface LegalTexts {
  other: string; skip: string; pages: string; revised: string; tabs: Record<LegalPage, string>;
  privacy(f: Facts): string; terms(f: Facts): string; notice(f: Facts): string;
}
/** Change it together with the texts: the pages show it. That the game stops being an alpha changes them too. */
export const REVISED = '2027-01-01';
/** What Cloudflare says that it does with the connections that pass through it. Read on 1 January 2027: see docs/privacy.md. */
export const CLOUDFLARE = { contract: 'https://www.cloudflare.com/cloudflare-customer-dpa/', policy: 'https://www.cloudflare.com/privacypolicy/' };
const TEXTS: Record<LegalLanguage, LegalTexts> = { en, es };

const EEA = 'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK'.split(' ');

/** As in the game: the first language of the browser that we have, or English. */
export function languageOf(accepted = ''): LegalLanguage {
  const wanted = accepted.split(',').map((part) => { const [tag = '', ...rest] = part.trim().split(';'), q = /^\s*q=([\d.]+)/.exec(rest.join(';'))?.[1]; return { tag: tag.toLowerCase(), q: q === undefined ? 1 : Number(q) }; });
  return wanted.filter(({ tag, q }) => q > 0 && /^(es|en)\b/.test(tag)).sort((a, b) => b.q - a.q)[0]?.tag.startsWith('es') ? 'es' : 'en';
}

export function factsOf(c: Config, l: LegalLanguage, suggestions = c.suggestions, version = VERSION): Facts {
  const days = (n: number) => { const years = n > 0 && n % 365 === 0; return new Intl.NumberFormat(l, { style: 'unit', unit: years ? 'year' : 'day', unitDisplay: 'long' }).format(years ? n / 365 : n); };
  const said = (s: string) => (s ? escape(s) : null), period = (n: number | null) => (n ? days(n) : null);
  return {
    server: escape(c.serverName), operator: said(c.operatorName), contact: c.operatorContact ? reach(c.operatorContact) : null, byEmail: /^[^\s@]+@[^\s@]+$/.test(c.operatorContact), details: said(c.operatorDetails), hosting: said(c.hostingProvider), network: said(c.networkProvider), cloudflare: /^cloudflare\b/i.test(c.networkProvider), alpha: isAlpha(version),
    country: c.serverCountry ? new Intl.DisplayNames(l, { type: 'region' }).of(c.serverCountry) ?? null : null,
    outside: !!c.serverCountry && !EEA.includes(c.serverCountry), inactive: days(c.inactiveDays), shortened: c.inactiveDays < MOST_DAYS, telemetry: days(c.telemetryDays), backups: period(c.backupDays), logs: period(c.logDays), noBackups: c.backupDays === 0, noLogs: c.logDays === 0,
    minimumAge: c.minimumAge, signup: c.allowSignup, suggestions, source: link(c.sourceUrl, escape(c.sourceUrl.replace(/^https?:\/\//, ''))), changed: c.sourceUrl !== REPOSITORY,
  };
}

export interface Answer { status: number; headers: Record<string, string>; body: string }

/**
 * The pages at /legal. The server writes them because they depend on its settings and have to work without JavaScript. Returns null for any
 * other address.
 * `suggestions` tells whether there are any or there may be: a server that stops taking them still has the ones from before.
 */
export function createLegal(config: Config, suggestions = () => config.suggestions, version = VERSION) {
  // Both come from the build of the client. Without it, as in the tests, the pages are plain but complete.
  const assets = join(config.clientDir, 'assets'), game = join(config.clientDir, 'index.html');
  const style = existsSync(assets) ? readdirSync(assets).find((f) => /^legal-[\w-]+\.css$/.test(f)) : undefined, icon = existsSync(game) ? /<link rel="icon"[^>]*svg[^>]*>/.exec(readFileSync(game, 'utf8'))?.[0] : undefined;
  const written = new Map<string, string>();

  /** Links keep the language only when it was chosen, so an address passed on opens in the language of whoever gets it. */
  function write(page: LegalPage, l: LegalLanguage, chosen: boolean, ideas: boolean): string {
    const x = TEXTS[l], other = LEGAL_LANGUAGES.find((q) => q !== l)!, server = escape(config.serverName), to = (p: LegalPage) => `/legal/${p}${chosen ? `?lang=${l}` : ''}`, day = new Date(`${REVISED}T12:00:00Z`);
    return `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${x.tabs[page]} · ${server}</title>
<meta name="robots" content="noindex"><meta name="theme-color" content="#c4e6ee">${icon ?? ''}${style ? `<link rel="stylesheet" href="/assets/${style}">` : ''}
${LEGAL_LANGUAGES.map((q) => `<link rel="alternate" hreflang="${q}" href="/legal/${page}?lang=${q}">`).join('')}</head><body>
<a class="skip" href="#text">${x.skip}</a>
<header><nav aria-label="${x.pages}"><a href="/">Bitlets</a>${LEGAL_PAGES.map((p) => `<a href="${to(p)}"${p === page ? ' aria-current="page"' : ''}>${x.tabs[p]}</a>`).join('')}</nav><a href="/legal/${page}?lang=${other}" lang="${other}" hreflang="${other}">${x.other}</a></header>
<div class="plate"><main id="text">
${x[page](factsOf(config, l, ideas, version))}
<p class="note">${server}. ${x.revised} <time datetime="${REVISED}">${new Intl.DateTimeFormat(l, { dateStyle: 'long', timeZone: 'UTC' }).format(day)}</time>.</p>
</main></div></body></html>`;
  }

  return (path: string, query: URLSearchParams, accepted?: string): Answer | null => {
    if (!/^\/legal(\/|$)/.test(path)) return null;
    const page = LEGAL_PAGES.find((p) => path.replace(/\/$/, '') === `/legal/${p}`), asked = LEGAL_LANGUAGES.find((l) => l === query.get('lang')), l = asked ?? languageOf(accepted);
    if (!page) return { status: 404, headers: { 'Content-Type': 'text/plain' }, body: 'Not found' };
    const ideas = suggestions(), key = `${page} ${l} ${asked} ${ideas}`, body = written.get(key) ?? write(page, l, !!asked, ideas); written.set(key, body);
    return { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Language': l, 'Cache-Control': 'no-cache', Vary: 'Accept-Language' }, body };
  };
}
