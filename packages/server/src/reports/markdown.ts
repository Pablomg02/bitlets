/** Writes the report as Markdown that can also be read in a terminal. */
import { MOST, type Range } from './luck.ts';
import type { Entry, Places, Report, Tokens, Weapons, Who } from './report.ts';

const whole = (n: number) => Math.round(n).toLocaleString('en');
const short = (n: number) => (n >= 100 || !n ? whole(n) : n.toFixed(1)), exact = (n: number) => (n >= 100 || !n ? whole(n) : n.toFixed(2)), percent = (n: number) => `${Math.round(n * 100)}%`;
/** "5.3 (4.8 to 5.9)". */
const range = (r: Range, f = short) => (r.high === Infinity && !r.low ? '?' : Number.isFinite(r.value) ? `${f(r.value)} (${Number.isFinite(r.high) ? `${f(r.low)} to ${f(r.high)}` : `over ${f(r.low)}`})` : `over ${f(r.low)}`);

function table(head: string[], rows: string[][]): string {
  const width = head.map((h, i) => Math.max(h.length, 3, ...rows.map((r) => r[i]!.length))), line = (cells: string[]) => `| ${cells.map((c, i) => (i ? c.padStart(width[i]!) : c.padEnd(width[i]!))).join(' | ')} |`;
  return [line(head), `|${width.map((w, i) => (i ? `${'-'.repeat(w + 1)}:` : '-'.repeat(w + 2))).join('|')}|`, ...rows.map(line)].join('\n');
}

/** Whether a range says something: the most it can be is less than four times the least. */
const known = (r: Range | undefined) => !!r && r.high < r.low * 4;
const weapons = (w: Weapons) => {
  const ids = w.rows.map((r) => r.id), won = (a: string, b: string) => w.duels.find((d) => d.weapon === a && d.against === b)?.won;
  const share = (a: string, b: string) => { const r = won(a, b); return !r ? '' : known(r) ? String(Math.round((100 * r.value) / (1 + r.value))) : '?'; };
  const out = [table(['Weapon', 'Price', 'Hours held', 'Deletions', 'Deletions per 10 min', 'Deletions per time deleted'], w.rows.map((r) => [r.id, r.price ? String(r.price) : 'free', short(r.hours), whole(r.kills), range(r.rate), range(r.ratio, exact)]))];
  if (w.duels.some((d) => known(d.won))) out.push('Fights won out of 100 by the weapon on the left against the one above, as if all were equally common:', table(['', ...ids], ids.map((a) => [a, ...ids.map((b) => share(a, b))])));
  return out.join('\n\n');
};
const places = (p: Places, grid: Report['grid']) => {
  const out = [table(['Zone', 'Of the island', 'Of the time', 'Use for its size', 'Times deleted per 10 min'], p.rows.map((r) => [r.zone, percent(r.land), percent(r.time), range(r.use, exact), range(r.deaths)]))];
  const time = new Map(p.heat.map((h) => [h.y * grid.columns + h.x, h.seconds])), average = p.heat.reduce((n, h) => n + h.seconds, 0) / grid.land.reduce((a, b) => a + b, 0);
  // Before that it would only show where somebody happened to walk.
  if (average < 60) return `${out[0]}\n\nThe map comes out when each square of ${grid.metres} m has had a minute on average.`;
  const ink = (i: number) => { const land = grid.land[i]!, use = (time.get(i) ?? 0) / (average * land); return land < 0.25 ? ' ' : use < 0.25 ? '·' : use < 0.75 ? '░' : use < 1.5 ? '▒' : use < 3 ? '▓' : '█'; };
  // Two characters per square, so that they look square.
  const rows = Array.from({ length: grid.rows }, (_, y) => Array.from({ length: grid.columns }, (_, x) => ink(y * grid.columns + x).repeat(2)).join('').trimEnd());
  out.push(`Time in each square of ${grid.metres} m, against the average: \`·\` less than a quarter, \`░\` less, \`▒\` about the same, \`▓\` more, \`█\` over three times.`, `\`\`\`text\n${rows.join('\n')}\n\`\`\``);
  return out.join('\n\n');
};
const saved = ({ saved: s }: Tokens) => table(['Saved tokens of people', 'Tokens'], [['Taken home', `+${whole(s.home)}`], ['Brought into a match', `-${whole(s.brought)}`], ['Lost to idle compute', `-${whole(s.idle)}`]]);
const island = ({ island: i }: Tokens) => {
  const all = i.bugs + i.brought, row = (name: string, n: number) => [name, whole(n), all ? percent(n / all) : ''];
  return table(['On the island, people and bots together', 'Tokens', 'Of what enters'], [row('Dropped by bugs', i.bugs), row('Brought in by people', i.brought), row('Spent in machines', i.machines), row('Vanished', i.vanished), row('Taken home by people', i.people), row('Taken away by bots', i.bots)]);
};
const entry = (e: Entry) => table(['Tokens brought', 'Lives', 'Uploads', 'Taken home per life', 'Deletions per 10 min', 'Times deleted per 10 min'], e.rows.filter((r) => r.lives).map((r) => [String(r.brought), whole(r.lives), whole(r.uploads), range(r.home), range(r.kills), range(r.deaths)]));

const day = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function toMarkdown(r: Report): string {
  const out: string[] = ['# Balance report'], count = (who: Who) => `${short(r.hours[who])} hours of ${who}`;
  if (!r.from) return `${out[0]}\n\nThere is no data${r.others.length ? ` of version ${r.version}. There is of ${r.others.join(', ')}` : ' yet'}.\n`;
  out.push(`Version ${r.version} of the balance, ${r.from === r.to ? day(r.to) : `${day(r.from)} to ${day(r.to)}`}: ${count('people')} and ${count('bots')}.${r.others.length ? ` There is also data of version ${r.others.join(', ')}, not included here.` : ''}`);
  if (r.version !== r.current) out.push(`**The game is on version ${r.current} now.** Prices below are the current ones, which may not be those of version ${r.version}.`);
  if (!r.hours.people) out.push('**Only bots have played, so nothing here says anything about people.**');

  const section = (title: string, answers: Record<Who, { answer: string }>, body: (who: Who) => string) => {
    out.push(`## ${title}`);
    for (const who of ['people', 'bots'] as const) { out.push(`**${who === 'people' ? 'People' : 'Bots'}:** ${answers[who].answer}`); if (r.hours[who]) out.push(body(who)); }
  };
  section('Is a weapon too strong?', r.weapons, (who) => weapons(r.weapons[who]));
  section('Which parts of the island are empty?', r.places, (who) => places(r.places[who], r.grid));
  out.push('## Are there too many tokens?', `**People:** ${r.tokens.answer}`); if (r.hours.people) out.push(saved(r.tokens)); out.push(island(r.tokens));
  section('Does bringing tokens in pay off too well?', r.entry, (who) => entry(r.entry[who]));

  out.push('## How to read it',
    [
      '- `5.3 (4.8 to 5.9)` is what was measured and where the true figure may be, once luck is allowed for. Two weapons are only called different when these ranges do not touch.',
      '- A dearer weapon is meant to be stronger, so only a weapon that beats one of its price or dearer is pointed out. The design does not say how much stronger is too much: that is for you to judge.',
      `- Nobody knows who played. The ranges allow for some people being better than others, but with fewer than ${MOST.people} different players, a weapon can look strong because the good ones like it.`,
      '- Being deleted counts whoever did it: bits, bugs, a vest, or leaving halfway.',
      '- Bots follow simple rules. They avoid whoever carries a better weapon, so with bots the dear ones look safer than they are.',
    ].join('\n'));
  return `${out.join('\n\n')}\n`;
}
