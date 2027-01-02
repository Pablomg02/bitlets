/** Writes the report as Markdown that can also be read in a terminal. */
import { FEWEST_PEOPLE } from '../telemetry/schema.ts';
import { enough, type Range } from './luck.ts';
import { FEWEST, type Hauls, type Visits } from './stay.ts';
import type { Crowd, Entry, OnIsland, Places, Report, Tokens, WeaponRow, Weapons, Who } from './report.ts';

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
const crowd = (n: Crowd) => (n === null ? '?' : n ? whole(n) : `under ${FEWEST_PEOPLE}`);
const weapons = (w: Weapons, who: Who) => {
  const ids = w.rows.map((r) => r.id), won = (a: string, b: string) => w.duels.find((d) => d.weapon === a && d.against === b)?.won;
  const share = (a: string, b: string) => { const r = won(a, b); return !r ? '' : known(r) ? String(Math.round((100 * r.value) / (1 + r.value))) : '?'; };
  // Bots are not counted: there are always as many as fit.
  const columns: [string, (r: WeaponRow) => string][] = [
    ['Weapon', (r) => r.id], ['Worth', (r) => (r.price ? String(r.price) : 'free')], ...(who === 'people' ? [['People in a day', (r) => (r.hours ? crowd(r.people) : '0')] satisfies [string, (r: WeaponRow) => string]] : []), ['Hours held', (r) => short(r.hours)],
    ['Deletions', (r) => whole(r.kills)], ['Of people', (r) => (r.ofPeople === null ? '?' : percent(r.ofPeople))], ['Deletions per 10 min', (r) => range(r.rate)], ['Deletions per time deleted', (r) => range(r.ratio, exact)],
  ];
  const out = [table(columns.map(([name]) => name), w.rows.map((r) => columns.map(([, cell]) => cell(r))))];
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
const saved = ({ saved: s }: Tokens) => table(['Saved tokens of people', 'Tokens'], [['Taken home, with what weapons and the rest would sell for', `+${whole(s.home)}`], ['Of those, the bonus for uploading a lot at once', whole(s.bonus)], ['Of those, for the first upload of the day', whole(s.daily)], ['Brought into a match', `-${whole(s.brought)}`], ['Things from the inventory brought into a match', `-${whole(s.gear)}`], ['Spent on looks', `-${whole(s.looks)}`], ['Put into plots', `-${whole(s.plots)}`], ['Spent in the armoury', `-${whole(s.arms)}`], ['Spent on traits at the workbench', `-${whole(s.bench)}`], ['Given back by selling in plots', `+${whole(s.sold)}`], /* Only days from before they stopped have any. */ ...(s.tips ? [['Tips of the servers in plots', `+${whole(s.tips)}`]] : [])]);
const island = ({ island: i }: Tokens) => {
  const both = (s: OnIsland) => i.people[s] + i.bots[s], comes = (['bug', 'entry', 'start', 'sale'] as const), goes = (['machine', 'vanished', 'removed', 'upload'] as const), sum = (l: readonly OnIsland[], f = both) => l.reduce((n, s) => n + f(s), 0), all = sum(comes);
  if (!all) return '';
  const line = (name: string, sign: string, people: number, bots: number) => [name, ...[people, bots, people + bots].map((n) => (Math.round(n) ? sign + whole(n) : '0')), percent((people + bots) / all)], row = (name: string, sign: string, s: OnIsland) => line(name, sign, i.people[s], i.bots[s]);
  return table(['On the island', 'Of people', 'Of bots', 'Together', 'Of what enters'], [
    row('Dropped by bugs they delete', '+', 'bug'), row('Brought in', '+', 'entry'), row('Carried when a match opens', '+', 'start'), row('Paid for the weapon when bots upload', '+', 'sale'),
    row('Spent in machines', '-', 'machine'), row('Vanished', '-', 'vanished'), row('Gone with bots that leave and matches that end', '-', 'removed'), row('Uploaded', '-', 'upload'),
    ['Still there, in open matches', '', '', whole(all - sum(goes)), percent((all - sum(goes)) / all)],
  ]);
};
const entry = (e: Entry) => table(['Brought, up to', 'Lives', 'Uploads', 'Taken home per life', 'Deletions per 10 min', 'Times deleted per 10 min'], e.rows.filter((r) => r.lives).map((r) => [String(r.brought), whole(r.lives), whole(r.uploads), range(r.home), range(r.kills), range(r.deaths)]));

const share = (n: number, of: number) => (of >= FEWEST ? percent(n / of) : '?');
const haul = (l: Hauls) => table(['Won in that life', 'Lives', 'Uploaded', 'Of those lives'], l.rows.map((r, i) => [l.rows[i + 1] ? `${r.from} to ${l.rows[i + 1]!.from - 1}` : `${r.from} or more`, whole(r.lives), whole(r.uploads), share(r.uploads, r.lives)]));
const visit = (v: Visits) => table(['Life of the visit', 'Lives', 'Uploaded', 'First upload of the visit', 'Start another one'], v.rows.map((r, i) => [v.rows[i + 1] ? String(r.life) : `${r.life} or more`, whole(r.lives), whole(r.uploads), whole(r.first), r.again === null ? '?' : percent(r.again)]));

const day = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function toMarkdown(r: Report): string {
  const out: string[] = ['# Balance report'], count = (who: Who) => `${short(r.hours[who])} hours of ${who}`;
  if (!r.from) return `${out[0]}\n\nThere is no data${r.others.length ? ` of version ${r.version}. There is of ${r.others.join(', ')}` : ' yet'}.\n`;
  out.push(`Version ${r.version} of the balance, ${r.from === r.to ? day(r.to) : `${day(r.from)} to ${day(r.to)}`}: ${count('people')} and ${count('bots')}.${r.others.length ? ` There is also data of version ${r.others.join(', ')}, not included here.` : ''}`);
  if (r.version !== r.current) out.push(`**The game is on version ${r.current} now.** What weapons are worth below is what they are worth now, which may not be those of version ${r.version}.`);
  if (r.apart.before && r.hours.people) out.push(r.apart.since ? `Until ${day(r.apart.since)} people were not counted, and nothing told their victims and tokens from those of bots. Those columns only have what came after.` : 'Those days did not count people, nor tell their victims and tokens from those of bots.');
  if (!r.hours.people) out.push('**Only bots have played, so nothing here says anything about people.**');

  const section = (title: string, answers: Record<Who, { answer: string }>, body: (who: Who) => string) => {
    out.push(`## ${title}`);
    for (const who of ['people', 'bots'] as const) { out.push(`**${who === 'people' ? 'People' : 'Bots'}:** ${answers[who].answer}`); if (r.hours[who]) out.push(body(who)); }
  };
  section('Is a weapon too strong?', r.weapons, (who) => weapons(r.weapons[who], who));
  section('Which parts of the island are empty?', r.places, (who) => places(r.places[who], r.grid));
  out.push('## Are there too many tokens?', `**People:** ${r.tokens.answer}`); if (r.hours.people) out.push(saved(r.tokens)); if (island(r.tokens)) out.push(island(r.tokens));
  section('Does bringing tokens in pay off too well?', r.entry, (who) => entry(r.entry[who]));
  section('Do they stay with a good haul?', r.hauls, (who) => haul(r.hauls[who]));
  out.push('## Do people play again?', r.visits.answer); if (r.visits.rows[0]!.lives) out.push(visit(r.visits)); if (r.returns) out.push('## Do they come back?', r.returns.answer);

  out.push('## How to read it',
    [
      '- `5.3 (4.8 to 5.9)` is what was measured and where the true figure may be, once luck is allowed for. Two weapons are only called different when these ranges do not touch.',
      '- A dearer weapon is meant to be stronger, so only a weapon that beats one of its price or dearer is pointed out. The design does not say how much stronger is too much: that is for you to judge.',
      `- Nobody knows who played, only how many different people held each weapon on its best day. The fewer they are the wider the ranges, because a weapon can look strong just because the good ones like it. With fewer than ${enough('compare')}, no amount of play shows that one is twice as strong as another, only bigger differences.`,
      '- An account is one person all day, and a guest is a new one each time they come in. The people of different days are never added up: they may be the same.',
      '- What is won, and which life of a visit it is, go by whole weeks: all that have some of these days. Lives that the end of the match cut short are not in them. A visit ends when the connection does, so whoever goes through the menu starts another one.',
      '- Whoever comes back is worked out from when the accounts that there are now were created and last used. It is always about the last 60 days, until now. Guests are not in it, nor accounts that have been deleted.',
      '- People and bots pick up what the others drop, so on the island only what they have together adds up.',
      '- Being deleted counts whoever did it: bits, bugs, a vest, or leaving halfway.',
      '- Bots follow simple rules. They avoid whoever carries a better weapon, so with bots the dear ones look safer than they are.',
    ].join('\n'));
  return `${out.join('\n\n')}\n`;
}
