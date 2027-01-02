import { LEAST_HAUL, leagueOf, ARMOR, BOT_CHOICES, ERRANDS, FRIENDS, goalNow, marksAt, masteryOf, CLAIM_MINUTES, PROTECTED_DAYS, TIMED, hasSupplies, noSupplies, partsOf, type AbilityId, type BotChoice, type LeagueResult, type Look, type Mode, MODES, type Nearest, type ServerMessage, type Supplies, type WeaponId, type WeaponSkin, type Worn, type TraitId, type Stats, type Unlock } from '@bitlets/shared';
import { challengeCount, challengeText, duration, fill, itemName, list, number, rewardName, suppliesNames, t, timedCount, timedText, partName, weaponName } from '../i18n/index.ts';
import type { Studio } from '../render/studio.ts';
import { leagueBadge } from './badges.ts';
import { endedAlone } from './away.ts';
import { closest, livesAway, type Goal } from './closest.ts';
import { kit, type Again, type Entry } from './armory.ts';
import { choice, faceOf, h, jarIcon, plate, tokens } from './dom.ts';
import { abilityIcon, armorIcon, houseIcon, trophyIcon } from './icons.ts';
import type { Ahead } from '../plot/door.ts';
import { leagueTitle, placeText } from './league.ts';
import { errandCount, errandText } from '../plot/errand.ts';
import type { Offer } from './menu.ts';
import { packed, picture, prize, reward } from './reward.ts';
import { accountLevel, climbs, medal, weaponLevel } from './levels.ts';
import { bar } from './wardrobe.ts';

type Ending = Extract<ServerMessage, { t: 'end' }>;
export interface EndingActions {
  studio: Studio; look: Look; isPrivate: boolean; guest: boolean;
  entry: (() => Entry) | null; /** What they have saved, or null without an account. */ saved(): number | null; /** Done when the account has been read again: what it brought into this life has left it. */ fresh: Promise<unknown> | null;
  /** The bullets and consumables that could go to the next life, and whether they do. */
  packing(): { all: Supplies; on: boolean }; pack(on: boolean): void;
  /** What else from the inventory could go. */
  offers(): Offer[];
  /** What they went in with the last time, to put it together again. */
  outfit(): Again | null; /** Whether it had come in with something from the inventory that could be lost. */ wore: boolean;
  /** What a guest had uploaded in other lives and still waits for an account. */
  earlier: { tokens: number; minutes: number } | null;
  /** What comes next in their plot, if they have one. */
  ahead(): Ahead | null; toPlot(): void; /** Who was in the lead when this life deleted them. */ toppled: string | null; /** What this upload has opened in the menu, in words. */ opened: string;
  /** Another version is coming in, so nobody starts a life for a while. */ updating: boolean;
  /** What the account has done, with this life when it has been read again. */ done(): Stats | null; /** Puts on something that this life has won. */ wear(id: Unlock): void; /** How it looks now. */ worn(): Look;
  again(): void; menu(): void; keep(): void;
  /** To see how an elimination ends, for whoever is out of it while there is something to see. */ watch: (() => void) | null;
}
/** What the tokens of an upload take to go up. */
const COUNT_MS = 900;
/** How often it looks whether anybody has used the invitation that it shows. */
const LOOK_MS = 4000;
const linkOf = (code: string) => `${location.origin}/f/${code}`;

/** The panel in the middle of the screen: one at a time. */
export class Dialog {
  readonly root = plate({ class: 'dialog', role: 'dialog', hidden: true });
  get open() { return !this.root.hidden; }
  close() { this.forget(); this.root.hidden = true; }
  /** Whether the rest of the end of a match is unfolded. Whoever wants it finds it so the next time. */ private more = false;
  private coming: (() => void) | null = null; private due: ReturnType<typeof setTimeout> | undefined;
  private forget() { clearTimeout(this.due); this.coming = this.away = null; }
  /** What Escape does, in the ones that can be put away like that. */ private away: (() => void) | null = null;
  constructor() { addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open && this.away) { e.preventDefault(); this.away(); } }); }
  /** Whether it can be put away like that. */
  get leavable() { return !!this.away; }
  /** What Escape does in the one that has just been shown. */
  leaves(away: () => void) { this.away = away; }
  /** Closes what there is and shows something else in a moment. Until then there is nothing to press. */
  later(ms: number, show: () => void) { this.close(); this.coming = show; this.due = setTimeout(() => this.hurry(), ms); }
  /** Shows now what was coming. False when nothing was. */
  hurry() { const { coming } = this; this.forget(); coming?.(); return !!coming; }
  show(...children: (Node | null)[]) { this.forget(); faceOf(this.root).replaceChildren(...children.filter((c) => c !== null)); this.root.hidden = false; this.root.querySelector<HTMLElement>('input, button.main')?.focus({ preventScroll: true }); }

  /** `carried` is what would be lost, in words. `friends` is the invitation of its team, if it has one. */
  leave(carried: string[], go: () => void, friends: string | null) {
    const x = t();
    this.show(h('h2', null, x.leaveTitle), h('p', null, carried.length ? fill(x.leaveText, { what: list(carried) }) : x.leaveNothing), h('button', { class: 'main', type: 'button', onclick: () => this.close() }, x.stay), h('button', { type: 'button', onclick: go }, x.leaveDo), friends ? this.copier(linkOf(friends), x.friendsLink) : null);
  }

  ended(m: Ending, o: EndingActions) {
    const x = t(), s = m.summary, up = m.how === 'uploaded', { claim } = m, found = s.discovered.filter((d) => !m.weapon || m.weapon.sold || d.weapon !== m.weapon.id || d.skin !== m.weapon.skin).map((d) => h('figure', null, picture('gun', (c) => o.studio.gun(c, d.weapon, d.skin, true)), h('figcaption', null, weaponName(d.weapon, d.skin))));
    const kept = h('b', { class: 'kept-now' }), goal = h('div', { class: 'to-build' }), others = h('div', { class: 'others' }), next = m.next ? this.next(m.next, o) : null, facts = h('dl', { class: 'facts' }, [[x.survived, duration(s.seconds)], [x.kills, number(s.kills)], [x.bugsKilled, number(s.bugs)]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
    const won = (m.unlocked ?? []).map((id) => h('figure', null, reward(o.studio, id, o.look), h('figcaption', null, partName(id)), this.puttingOn(id, o))).concat((m.won ?? []).map(({ reward: r }) => h('figure', null, prize(o.studio, r), h('figcaption', null, rewardName(r), h('small', null, partsOf(r).kind === 'skin' ? x.inventory.forEver : fill(x.inventory.safeFor, { n: PROTECTED_DAYS }))))));
    const things = h('div', { class: 'taking' }), bring = h('div', { class: 'again' }), same = h('div', { class: 'same' }), mine = h('div', { class: 'levels' }), errandReady = !!m.errand && m.errand.value >= ERRANDS[m.errand.id].goal; let said = '', /** Why the same outfit could not be bought. */ wrong = '';
    // What goes takes room from the rest, so everything is painted again. Whoever uses the keyboard stays where they were.
    const draw = () => {
      const saved = o.saved(), ahead = o.ahead(); kept.hidden = saved === null || (up && m.saved && m.balance !== null); kept.textContent = fill(x.savedNow, { n: number(saved ?? 0) });
      const done = m.saved ? o.done() : null, best = s.bestWeapon; mine.replaceChildren(...(done ? [accountLevel(done), ...(best ? [h('div', { class: 'level-of' }, picture('gun', (c) => o.studio.gun(c, best, 'stock', true, marksAt(masteryOf(best, done)))), h('div', null, h('b', null, x.weapon[best]), weaponLevel(best, done)))] : [])] : []));
      // The closest one in sight, and the others with the rest. What they could pay and is not on sale now goes last.
      const goals: Goal[] = closest([...(ahead ? [{ near: ahead.can ? 1 : ahead.have >= ahead.total ? 0 : livesAway(ahead.total - ahead.have, s.tokens, LEAST_HAUL), draw: () => this.ahead(ahead) }] : []), ...(m.league?.ahead ? [this.league(m.league)] : []), ...(m.errand ? [{ near: Math.min(1, m.errand.value / ERRANDS[m.errand.id].goal), draw: () => this.errand(m.errand!) }] : []), ...(next ? [{ near: this.part(m.next!), draw: () => next }] : [])]);
      goal.replaceChildren(...goals.slice(0, 1).map((g) => g.draw())); others.replaceChildren(...goals.slice(1).map((g) => g.draw())); toPlot.hidden = !ahead?.can && !errandReady && !((m.trophy || m.stand) && m.saved);
      const row = [things, same, bring].find((b) => b.contains(document.activeElement)), at = row ? [...row.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
      bring.hidden = !this.more && !o.entry?.().value; things.replaceChildren(...this.things(m, o, (note) => { said = note; draw(); }), ...(said ? [h('p', { class: 'note', role: 'status' }, said)] : [])); if (o.entry && !m.cut) { const e = o.entry(), packs = this.bringing(e, o, draw); /* Without tokens for it there is nothing to choose. */ bring.replaceChildren(...(e.options.some((p) => p.value && !p.disabled) ? packs : packs.slice(1))); same.replaceChildren(...this.same(o, wrong, (no) => { wrong = no; draw(); })); } const n = m.cut ? 0 : o.entry?.().value ?? 0; go.textContent = n ? fill(up ? x.playAgainWith : x.againWith, { n: number(n) }) : up || m.of ? x.playAgain : x.again;
      if (row) [...row.querySelectorAll('button')][at]?.focus({ preventScroll: true });
    };
    const rest = h('div', { class: 'rest', hidden: !this.more }, facts, mine, m.league ? h('p', { class: 'in-league' }, leagueBadge(m.league.league, false), h('span', null, fill(m.league.points ? x.league.gained : x.league.now, { points: number(m.league.points), n: m.league.place, league: leagueTitle(m.league.league) }))) : null, others, found.length ? h('div', { class: 'found' }, h('h3', null, x.newDiscoveries), h('div', null, found)) : null);
    const fold = h('button', { type: 'button', class: 'plain fold', 'aria-expanded': this.more, onclick: () => { this.more = !this.more; rest.hidden = !this.more; fold.setAttribute('aria-expanded', String(this.more)); fold.textContent = this.more ? x.lessOfIt : x.moreOfIt; draw(); } }, this.more ? x.lessOfIt : x.moreOfIt);
    const { earlier } = o, toPlot = h('button', { type: 'button', class: 'home', onclick: o.toPlot }, x.plot.toPlot), go = h('button', { type: 'button', onclick: o.again }), again = (main: boolean) => { go.className = main ? 'main' : ''; return go; };
    draw(); const menu = (main = false) => h('button', { class: main ? 'main' : '', type: 'button', onclick: o.menu }, x.toMenu), keep = (main: boolean) => h('button', { class: main ? 'main' : '', type: 'button', onclick: o.keep }, x.keepThem);
    this.show(h('div', { class: 'told' }, ...(up ? this.saved(m, o) : this.lost(m, o, kept)), up ? h('p', null, kept) : null, things, same,
      earlier ? h('p', null, fill(earlier.tokens ? x.waitsFor : x.waitsForThings, { n: number(earlier.tokens), m: earlier.minutes })) : null,
      won.length ? h('div', { class: 'found won' }, h('h3', null, x.unlockedNow), h('div', null, won)) : null, m.levels ? h('div', { class: 'found won ups' }, h('h3', null, x.levels.up), h('div', null, climbs(m.levels, o.studio, o.look))) : null, m.stand ? this.feat(x.plot.feats.stand, x.plot.what.armstand, !m.saved) : null, o.opened ? h('p', { class: 'opens' }, o.opened) : null, goal, fold, rest, bring),
      // There is nowhere to play again when the server has stopped. Always in sight, however much there is above.
      h('div', { class: 'ways' }, claim ? keep(true) : null, m.cut || o.updating ? null : again(!claim), !claim && !up && earlier ? keep(false) : null, o.saved() !== null ? toPlot : null, o.watch ? h('button', { type: 'button', onclick: o.watch }, x.round.watch) : null, menu((!!m.cut || o.updating) && !claim)));
    void o.fresh?.then(() => { if (kept.isConnected) draw(); });
  }

  /** What got out, and what happens with it now. */
  private saved(m: Ending, { isPrivate, toppled, updating }: EndingActions): (Node | null)[] {
    const x = t(), s = m.summary, things = m.weapon || m.ability || m.armor || m.supplies || m.pets;
    const text = [m.cut ? (updating ? x.updating.overText : x.cutText) : updating ? x.error.updating : '', m.weapon?.sold ? fill(x.uploadedSold, { n: number(m.weapon.sold), weapon: x.weapon[m.weapon.id] }) : '', m.lent ? x.weaponLent : '', m.ability?.sold ? fill(x.abilitySold, { n: number(m.ability.sold), ability: x.ability[m.ability.id] }) : '', m.armor?.sold ? fill(x.armorSold, { n: number(m.armor.sold) }) : '', m.supplies?.full ? x.suppliesFull : '', m.homeless ? fill(x.petsHomeless, { n: m.homeless }) : '',
        m.saved && m.balance !== null ? fill(x.uploadedSaved, { n: number(m.balance) }) : m.claim ? `${fill(things ? x.uploadedGuestWeapon : x.uploadedGuest, { n: CLAIM_MINUTES })}${m.cut || updating ? '' : ` ${x.playMeanwhile}`}` : isPrivate ? x.uploadedPrivate : ''].filter(Boolean).join(' ');
    // The best one there has been takes the place of the usual words, and more room.
    return [h('h2', { class: m.best || m.place === 1 ? 'great' : '' }, m.place === 1 ? x.round.won : m.cut ? (updating ? x.updating.over : x.cutTitle) : m.best ? x.newBest : x.uploadedTitle), m.cut && !s.tokens ? null : this.counting(s.tokens + (m.bonus ?? 0) + (m.prize ?? 0) + (m.refund ?? 0) + (m.daily ?? 0), !!m.best || m.place === 1), m.prize ? h('p', { class: 'best' }, fill(x.round.prize, { n: number(m.prize) })) : null, m.bonus ? h('p', { class: 'best' }, fill(x.bonusGot, { n: number(m.bonus) })) : null, m.refund ? h('p', { class: 'best' }, fill(x.refundGot, { n: number(m.refund) })) : null, m.daily ? h('p', { class: 'best' }, fill(x.dailyGot, { n: number(m.daily) })) : null, m.most ? h('p', { class: 'best' }, x.mostBonus) : null, m.trophy ? this.feat(x.plot.feats.won, x.plot.what.trophy, !m.saved) : null, toppled ? this.topple(toppled) : null, text ? h('p', null, text) : null];
  }
  /** Who did it, what with and how close it was. */
  private lost(m: Ending, { studio, wore, isPrivate, toppled, updating }: EndingActions, kept: Node): (Node | null)[] {
    if (m.away) return endedAlone(m, isPrivate, kept); const { by, summary: { lost } } = m;
    const x = t(), { weapon: w, hp } = by ?? {}, who = by?.bit ? fill(x.deletedBy, { name: by.bit }) : by?.bug ? x.deletedByBug[by.bug] : by?.vest ? x.deletedByVest : by?.edge ? x.round.byEdge : x.deletedPlain;
    // Near the end half of what one carried goes home, and the prize with it.
    const home = isPrivate ? 0 : m.summary.tokens + (m.prize ?? 0);
    return [...(m.place ? [h('h2', null, fill(x.round.place, { n: m.place, of: m.of ?? 0 })), home ? this.counting(home) : null, home ? h('p', { class: 'best' }, fill(m.prize ? x.round.home : x.round.homeOnly, { n: number(m.prize ?? 0) })) : null, h('p', null, h('b', null, who))] : [h('h2', null, who)]), w || hp ? h('div', { class: 'killer' }, w ? picture('gun', (c) => studio.gun(c, w, 'stock', true, marksAt(by?.mastery ?? 0))) : null, h('div', null, w ? h('p', null, h('small', null, x.inHand), h('b', null, x.weapon[w]), by?.mastery ? h('small', null, fill(x.levels.theirs, { n: by.mastery })) : null) : null, hp ? h('div', null, h('div', { class: 'meter' }, h('b', { style: `width:${hp}%` })), h('small', null, fill(x.healthLeft, { n: hp }))) : null)) : null,
      h('p', null, by?.vest ? x.lostVest : home ? (m.claim ? fill(x.uploadedGuest, { n: CLAIM_MINUTES }) : '') : lost > 9 ? fill(x.lostSome, { n: number(lost) }) : wore ? '' : x.lostNothing, wore && !by?.vest ? ` ${x.armory.lost}` : '', ' ', kept), isPrivate && m.place ? h('p', null, x.uploadedPrivate) : null, updating ? h('p', null, x.error.updating) : null, toppled ? this.topple(toppled) : null];
  }
  /** The tokens go up one after another, unless whoever is looking prefers things not to move. */
  private counting(n: number, great = false) {
    const e = tokens(n, great ? 'big great' : 'big'), shown = e.lastElementChild!; if (n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return e;
    e.setAttribute('role', 'img'); e.ariaLabel = number(n); shown.textContent = '0'; let from = 0;
    const step = (now: number) => {
      if (!e.isConnected || !this.open) return;
      const part = Math.min(1, (now - (from ||= now)) / COUNT_MS); shown.textContent = number(n * (1 - (1 - part) ** 3)); if (part < 1) requestAnimationFrame(step); else e.classList.add('pop');
    };
    requestAnimationFrame(step); return e;
  }
  /** The challenge that is closest to being done. */
  private next(c: Nearest, { studio, look, guest }: EndingActions) {
    const x = t(), timed = 'reward' in c, goal = goalNow(c);
    return h('div', { class: 'next' }, h('h3', null, x.nextChallenge), timed ? prize(studio, c.reward) : c.level ? h('span', { class: 'prize' }, medal(c.level)) : reward(studio, c.id, look), h('div', null, h('b', null, timed ? timedText(TIMED[c.id]) : challengeText(c.id, c.level)), h('small', null, timed ? rewardName(c.reward) : c.level ? fill(x.levels.mark, { n: c.level }) : partName(c.id)),
      bar(c.value / goal, [timed ? timedCount({ ...TIMED[c.id], value: c.value }) : challengeCount(c.id, c.value, c.level), guest ? x.nextGuest : ''].filter(Boolean).join('. '))));
  }
  /** What the house gives for going all the way. A guest gets it with the account. */
  private feat(title: string, name: string, guest: boolean) { const x = t().plot; return h('div', { class: 'next feat' }, h('h3', null, title), trophyIcon(), h('div', null, h('b', null, name), h('small', null, guest ? x.feats.guest : x.feats.waits))); }
  private topple(name: string) { return h('p', { class: 'best' }, fill(t().toppled, { name })); }
  /** How much of a challenge is done. */
  private part(c: Nearest) { return c.value / goalNow(c); }
  /** Something that has just been won goes on with one press, if it is for wearing: a basic weapon is chosen with the rest of what one takes. */
  private puttingOn(id: Unlock, o: EndingActions): HTMLElement | null {
    const [kind, value] = id.split(':') as [string, string]; if (kind === 'weapon' || o.guest) return null; const x = t().shop, worn = () => String(o.worn()[kind as keyof Look]) === value;
    const b = h('button', { type: 'button', onclick: () => { o.wear(id); show(); } }), show = () => { b.disabled = worn(); b.textContent = worn() ? x.worn : x.wear; }; show(); return b;
  }
  /** Passing the next one in the league. */
  private league({ league, points, ahead, place }: NonNullable<Ending['league']>): Goal {
    const x = t().league, { name, points: more } = ahead!, near = livesAway(more, points, LEAST_HAUL * leagueOf(league).worth);
    return { near, draw: () => h('div', { class: 'next ahead' }, h('h3', null, x.goal), leagueBadge(league, false), h('div', null, h('b', null, fill(x.ahead, { n: number(more), name })), h('small', null, fill(x.now, { n: place, league: leagueTitle(league) })))) };
  }
  /** What they are building towards. */
  private ahead({ text, have, total, can }: Ahead) { const x = t().plot; return h('div', { class: 'next ahead' }, h('h3', null, x.next), houseIcon(), h('div', null, h('b', null, text), can ? null : h('div', { class: 'meter' }, h('b', { style: `width:${(have / total) * 100}%` })))); }
  /** The errand of the house, when this life has moved it on. */
  private errand({ id, value }: NonNullable<Ending['errand']>) { const x = t().plot.errands, { goal, gives } = ERRANDS[id], done = value >= goal; return h('div', { class: 'moved-on' }, h('b', null, `${x.one}: ${errandText(id)}`), bar(value / goal, done ? fill(x.waits, { name: t().plot.what[gives] }) : errandCount(id, value) ?? '')); }
  /** The tokens for the next life, and the bullets and consumables. */
  private bringing(e: Entry, o: EndingActions, draw: () => void) {
    const x = t(), y = x.inventory, { all, on } = o.packing();
    return [h('div', { class: 'field' }, h('small', null, x.bring), choice(x.bring, e.options, e.value, (n) => { e.pick(n); draw(); })), ...(hasSupplies(all) && !o.outfit()?.on ? [h('div', { class: 'field' }, h('small', null, y.bringThem), choice(y.bringThem, [{ value: 1, label: packed(all), title: suppliesNames(all).join(', ') }, { value: 0, label: y.bringNothing }], Number(on), (n) => { o.pack(!!n); draw(); }))] : [])];
  }
  /** Everything of the last time at once, with what it costs on the button. Nothing is bought nor taken until they press it. */
  private same(o: EndingActions, wrong: string, pressed: (wrong: string) => void): HTMLElement[] {
    const x = t(), last = o.outfit(); if (!last) return []; const said = [...new Set([wrong, last.never, last.on ? '' : last.why])].filter(Boolean).join(' ');
    // Without a way of pressing it, it is not a button: it is what they wore and why not.
    const { weapon, armor } = last.outfit, title = h('h3', null, x.sameTitle), worn = [kit(last.outfit), weapon || armor ? h('span', { 'aria-hidden': 'true' }, [weapon && x.weapon[weapon], armor && itemName(armor)].filter(Boolean).join(', ')) : null];
    if (last.why && !last.on) return [title, ...worn.filter((e) => e !== null), h('p', { class: 'note', role: 'status' }, said)];
    return [title, h('button', { type: 'button', class: 'thing', 'aria-pressed': last.on, onclick: (e) => { (e.currentTarget as HTMLButtonElement).disabled = true; void last.press().then(pressed); } }, ...worn, h('b', { class: 'goes-on' }, last.on ? x.sameGoes : last.cost ? fill(x.sameFor, { n: number(last.cost) }) : x.sameTake), last.on ? h('small', null, x.sameLeave) : null), ...(said ? [h('p', { class: 'note', role: 'status' }, said)] : [])];
  }
  /** What is in the inventory, or waits for one. What can go to the next life is chosen right here. */
  private things(m: Ending, o: EndingActions, picked: (note: string) => void): Node[] {
    const x = t(), { weapon: w, ability: a, armor, supplies } = m, rest = supplies ?? noSupplies(), offers = m.cut ? [] : o.offers();
    const gun = (id: WeaponId, skin: WeaponSkin, trait?: TraitId) => [picture('gun', (c) => o.studio.gun(c, id, skin, true)), h('span', null, weaponName(id, skin, trait))], power = (id: AbilityId) => [abilityIcon(id), h('span', null, x.ability[id])], piece = (p: Worn) => [armorIcon(p.id), h('span', null, itemName(p.id)), h('small', null, fill(x.inventory.points, { n: p.points, total: ARMOR[p.id].points }))];
    const shown = offers.length ? offers.map((f) => h('button', { type: 'button', class: 'thing', 'aria-pressed': f.on, onclick: () => picked(f.pick(!f.on)) }, 'weapon' in f ? gun(f.weapon, f.skin, f.trait) : 'ability' in f ? power(f.ability) : piece(f.armor), h('b', { class: 'goes-on' }, f.on ? x.goesAgain : x.takeAgain)))
      : [w && !w.sold ? gun(w.id, w.skin, w.trait) : null, a && !a.sold ? power(a.id) : null, armor && !armor.sold ? piece(armor) : null].filter((f) => f !== null).map((f) => h('figure', null, f));
    // Everything of a guest waits for the same thing, so it goes under one title.
    const jars = m.pets?.length ? h('div', null, m.pets.map((p) => h('figure', { class: 'caught' }, jarIcon(p), h('span', null, x.pet[p])))) : null, home = jars && !m.claim ? [h('div', { class: 'found' }, h('h3', null, x.petHome), jars)] : [], waits = m.claim ? jars : null;
    return [...home, ...(waits || shown.length || hasSupplies(rest) ? [h('div', { class: 'found' }, h('h3', null, m.claim ? x.weaponWaits : x.weaponKept), waits, offers.length ? h('p', null, x.takeWhich) : null, shown.length ? h('div', null, shown) : null, hasSupplies(rest) ? packed(rest) : null, offers.length ? h('p', { class: 'note' }, o.isPrivate ? x.takeCopy : x.takeRisk) : null)] : [])];
  }

  /** They have gone up to another league. Nothing comes with it: only what they have done, with room. */
  promoted(r: LeagueResult, done: (look: boolean) => void) {
    const x = t(), to = r.league + r.moved, leave = (look: boolean) => { this.close(); done(look); };
    this.show(h('div', { class: 'promoted' }, leagueBadge(to, false), h('h2', null, fill(x.league.promoted, { league: leagueTitle(to) })), h('p', null, placeText(r)), h('p', { class: 'note' }, x.league.newStart)), h('div', { class: 'ways' }, h('button', { class: 'main', type: 'button', onclick: () => leave(true) }, x.league.see), h('button', { type: 'button', onclick: () => leave(false) }, x.close))); this.away = () => leave(false);
  }

  /** What the match to create will be like. */
  create(bots: BotChoice, pick: (bots: BotChoice) => void, mode: Mode, play: (mode: Mode) => void, go: () => void) {
    const x = t(), way = h('div', { class: 'field' }), ways = (value: Mode) => way.replaceChildren(h('small', null, x.modes.which), choice(x.modes.which, MODES.map((m) => ({ value: m, label: x.modes[m].name })), value, (m) => { play(m); ways(m); way.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); })), box = h('div', { class: 'field' }), draw = (value: BotChoice) => box.replaceChildren(h('small', null, x.botLevel), choice(x.botLevel, BOT_CHOICES.map((b) => ({ value: b, label: x.botLevels[b] })), value, (b) => { pick(b); draw(b); box.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); }), h('p', { class: 'note' }, x.botLevelHelp));
    draw(bots); ways(mode);
    this.show(h('div', { class: 'told making' }, h('h2', null, x.roomTitle), h('p', null, x.roomBots), way, box), h('div', { class: 'ways' }, h('button', { class: 'main', type: 'button', onclick: go }, x.createRoom), h('button', { type: 'button', onclick: () => this.close() }, x.back))); this.leaves(() => this.close());
  }

  /** A button that copies a link and says so. */
  copier(link: string, text = t().copyLink) { const b = h('button', { type: 'button', onclick: () => { void navigator.clipboard?.writeText(link).then(() => { b.textContent = t().copied; }, () => {}); } }, text); return b; }
  linkField = (link: string) => h('input', { readOnly: true, value: link, 'aria-label': t().copyLink, onfocus: (e) => (e.target as HTMLInputElement).select() });

  /** The invitation to play in the same team. `look` says who is already playing with it, or null when it could not find out. */
  friends(code: string, look: () => Promise<string[] | null>, enter: () => void) {
    const x = t(), link = linkOf(code), copy = this.copier(link), who = h('p', { class: 'note', role: 'status' }, x.friendsNone);
    // On a phone, straight to the people one talks to.
    const send = matchMedia('(pointer: coarse)').matches && navigator.share ? h('button', { type: 'button', onclick: () => { void navigator.share({ title: 'Bitlets', text: x.friendsMessage, url: link }).catch(() => {}); } }, x.friendsSend) : null;
    this.show(h('div', { class: 'told' }, h('h2', null, x.withFriend), h('p', null, fill(x.friendsText, { n: FRIENDS.most })), this.linkField(link), send ? h('div', { class: 'pair' }, send, copy) : copy, h('p', { class: 'note' }, fill(x.friendsLasts, { n: FRIENDS.minutes })), who),
      // On a phone lying on its side, always in sight.
      h('div', { class: 'ways' }, h('button', { class: 'main', type: 'button', onclick: enter }, x.play), h('button', { type: 'button', onclick: () => this.close() }, x.back))); this.leaves(() => this.close());
    // It has just been asked for with a click, so most browsers let it be copied at once.
    copy.click();
    const ask = async () => { if (!who.isConnected || !this.open) return; const names = await look(); if (names) who.textContent = names.length ? fill(x.friendsIn, { names: list(names) }) : x.friendsNone; setTimeout(() => void ask(), LOOK_MS); };
    void ask();
  }

  room(code: string, enter: () => void, leave: () => void) {
    const x = t(), link = `${location.origin}/r/${code}`;
    this.show(h('div', { class: 'told' }, h('h2', null, x.roomTitle), h('p', null, x.roomText), h('div', { class: 'code' }, code), this.linkField(link), this.copier(link)), h('div', { class: 'ways' }, h('button', { class: 'main', type: 'button', onclick: enter }, x.roomEnter), h('button', { type: 'button', onclick: leave }, x.back))); this.leaves(leave);
  }

  /** Waiting for an elimination to start: how long is left and who else has come. The same one is painted again with each word of the server. */
  lobby(m: Extract<ServerMessage, { t: 'lobby' }>, act: { start(): void; leave(): void }) {
    const x = t(), y = x.round, until = performance.now() + (m.seconds ?? 0) * 1000, count = h('strong', { class: 'count-down', 'aria-hidden': 'true' }), link = m.code ? `${location.origin}/r/${m.code}` : '', held = this.open && !!this.root.querySelector('.lobby') ? (document.activeElement as HTMLElement | null)?.dataset.item : undefined;
    const names = m.names && m.names.length > 1 ? h('p', { class: 'note' }, list(m.names)) : null;
    this.show(h('div', { class: 'told lobby' }, h('h2', null, x.modes.elimination.name), m.seconds !== null ? count : null,
      h('p', { role: 'status' }, m.playing ? y.still : m.seconds === null && !m.host ? fill(y.hosts, { name: m.names?.[0] ?? '' }) : fill(m.people > 1 ? y.people : m.code ? y.only : y.alone, { n: m.people, left: m.of - m.people }), m.more ? ` ${y.more}` : ''), names, m.seconds !== null || m.host ? h('p', { class: 'note' }, y.rules) : null,
      link ? h('div', { class: 'code' }, m.code) : null, link ? this.linkField(link) : null, link ? this.copier(link) : null),
      h('div', { class: 'ways' }, m.host ? h('button', { type: 'button', class: 'main', 'data-item': 'start', disabled: !!m.playing, onclick: act.start }, y.start) : null, h('button', { type: 'button', 'data-item': 'leave', onclick: act.leave }, x.back)));
    this.leaves(act.leave); if (held) this.root.querySelector<HTMLElement>(`[data-item="${held}"]`)?.focus({ preventScroll: true }); else if (!m.host) this.root.querySelector<HTMLElement>('[data-item="leave"]')?.focus({ preventScroll: true });
    const tick = () => { if (!count.isConnected || !this.open) return; const left = Math.max(0, Math.ceil((until - performance.now()) / 1000)); if (count.textContent !== String(left)) count.textContent = String(left); setTimeout(tick, 200); }; if (m.seconds !== null) tick();
  }

  message(title: string, text: string, button: string) { this.show(h('h2', null, title), text ? h('p', null, text) : null, h('button', { class: 'main', type: 'button', onclick: () => this.close() }, button)); this.leaves(() => this.close()); }
}
