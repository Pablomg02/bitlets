/** Pieces of the developer guide that take their facts from the repository. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BALANCE_VERSION, SNAPSHOT_RATE, TICK_RATE, WEAPONS } from '@bitlets/shared';
import { readConfig } from '../../../server/src/config.ts';
import type { Parts } from '../parts.ts';
import { ORIGIN, REPOSITORY } from '../site.ts';
import { SETTINGS, type DeveloperTexts, type SettingId } from './index.ts';

const NODE = (JSON.parse(readFileSync(join(import.meta.dirname, '../../../../package.json'), 'utf8')) as { engines: { node: string } }).engines.node.replace(/^\D+/, '');
/** What a computer needs to host the game, as `docs/self-hosting.md` says. `test/developers.test.ts` compares both. */
export const HOST = { podman: '5.3', memory: 1, disk: 2 };
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function developerParts(p: Parts, x: DeveloperTexts) {
  const config = readConfig({}, ''), repo = (path: string, text = `<code>${path}</code>`) => `<a href="${REPOSITORY}/${path.includes('#') || /\.\w+$|LICENSE$/.test(path) ? 'blob' : 'tree'}/main/${path}">${text}</a>`;
  const shown = (v: string | number | boolean) => (typeof v === 'boolean' ? (v ? x.words.yes : x.words.no) : /^https?:/.test(String(v)) ? repo('README.md', 'GitHub') : String(v));
  return {
    /** Link to a file or folder of the repository. */
    repo,
    /** The same, for documents that only exist in English. */
    doc: (path: string, text: string) => `${repo(path, text)}${x.words.inEnglish}`,
    issues: (label: string, text: string) => `<a href="${REPOSITORY}/issues?q=is%3Aissue+is%3Aopen+label%3A${label}">${text}</a>`,
    advisory: (text: string) => `<a href="${REPOSITORY}/security/advisories/new">${text}</a>`,
    run: (...lines: string[]) => `<pre class="scroll" tabindex="0" role="region" aria-label="${x.words.commands}"><code>${lines.map(escape).join('\n')}</code></pre>`,
    settings: () => p.table([x.words.setting, x.words.normally, x.words.meaning], (Object.keys(SETTINGS) as SettingId[]).map((id) => [`<code>${id}</code>`, `<span class="small">${x.words.normally}: </span>${shown(config[SETTINGS[id]])}`, x.settings[id]]), 'loose'),
    paths: (rows: [path: string, text: string][]) => `<dl class="paths">${rows.map(([path, text]) => `<div><dt>${repo(path)}</dt><dd>${text}</dd></div>`).join('')}</dl>`,
    /** The official website. */
    officialSite: ORIGIN,
    clone: `git clone ${REPOSITORY}.git`, node: NODE, host: HOST, players: config.roomSize * config.maxRooms, maxRooms: config.maxRooms, ticks: TICK_RATE, snapshots: SNAPSHOT_RATE, balance: BALANCE_VERSION,
    /** The price of the shotgun as it is written in the code, and with a discount. */
    price: { now: `price: ${WEAPONS.shotgun.price}`, then: `price: ${WEAPONS.shotgun.price - 30}`, version: `BALANCE_VERSION = ${BALANCE_VERSION}`, next: `BALANCE_VERSION = ${BALANCE_VERSION + 1}` },
  };
}
export type DeveloperParts = ReturnType<typeof developerParts>;
