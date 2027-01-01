import { ARMOR, BOT_CHOICES, ERRANDS, FRIENDS, CHALLENGES, CLAIM_MINUTES, PROTECTED_DAYS, TIMED, hasSupplies, noSupplies, partsOf, type AbilityId, type BotChoice, type Look, type Nearest, type ServerMessage, type Supplies, type WeaponId, type WeaponSkin, type Worn } from '@bitlets/shared';
import { challengeCount, challengeText, duration, fill, itemName, list, number, rewardName, suppliesNames, t, timedCount, timedText, partName, weaponName } from '../i18n/index.ts';
import type { Studio } from '../render/studio.ts';
import { leagueBadge } from './badges.ts';
import { endedAlone } from './away.ts';
import { kit, type Again, type Entry } from './armory.ts';
import { choice, faceOf, h, plate, tokens } from './dom.ts';
import { abilityIcon, armorIcon, houseIcon } from './icons.ts';
import type { Ahead } from '../plot/door.ts';
import { leagueTitle } from './league.ts';
import { errandCount, errandText } from '../plot/errand.ts';
import type { Offer } from './menu.ts';
import { packed, picture, prize, reward } from './reward.ts';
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
  ahead(): Ahead | null; toPlot(): void;
  again(): void; menu(): void; keep(): void;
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
  private coming: (() => void) | null = null; private due: ReturnType<typeof setTimeout> | undefined;
  private forget() { clearTimeout(this.due); this.coming = null; }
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
    const kept = h('b', { class: 'kept-now' }), plot = h('div', { class: 'to-build' }), facts = h('dl', { class: 'facts' }, [[x.survived, duration(s.seconds)], [x.kills, number(s.kills)], [x.bugsKilled, number(s.bugs)]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
    const won = (m.unlocked ?? []).map((id) => h('figure', null, reward(o.studio, id, o.look), h('figcaption', null, partName(id)))).concat((m.won ?? []).map(({ reward: r }) => h('figure', null, prize(o.studio, r), h('figcaption', null, rewardName(r), h('small', null, partsOf(r).kind === 'skin' ? x.inventory.forEver : fill(x.inventory.safeFor, { n: PROTECTED_DAYS }))))));
    const things = h('div', { class: 'taking' }), bring = h('div', { class: 'again' }), same = h('div', { class: 'same' }), errandReady = !!m.errand && m.errand.value >= ERRANDS[m.errand.id].goal; let said = '', /** Why the same outfit could not be bought. */ wrong = '';
    // What goes takes room from the rest, so everything is painted again. Whoever uses the keyboard stays where they were.
    const draw = () => {
      const saved = o.saved(), ahead = o.ahead(); kept.hidden = saved === null || (up && m.saved && m.balance !== null); kept.textContent = fill(x.savedNow, { n: number(saved ?? 0) }); plot.replaceChildren(...(ahead ? [this.ahead(ahead)] : [])); toPlot.hidden = !ahead?.can && !errandReady;
      const row = [things, same, bring].find((b) => b.contains(document.activeElement)), at = row ? [...row.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement) : -1;
      things.replaceChildren(...this.things(m, o, (note) => { said = note; draw(); }), ...(said ? [h('p', { class: 'note', role: 'status' }, said)] : [])); if (o.entry && !m.cut) { bring.replaceChildren(...this.bringing(o.entry(), o, draw)); same.replaceChildren(...this.same(o, wrong, (no) => { wrong = no; draw(); })); } const n = m.cut ? 0 : o.entry?.().value ?? 0; go.textContent = n ? fill(up ? x.playAgainWith : x.againWith, { n: number(n) }) : up ? x.playAgain : x.again;
      if (row) [...row.querySelectorAll('button')][at]?.focus({ preventScroll: true });
    };
    const { earlier } = o, toPlot = h('button', { type: 'button', class: 'home', onclick: o.toPlot }, x.plot.toPlot), go = h('button', { type: 'button', onclick: o.again }), again = (main: boolean) => { go.className = main ? 'main' : ''; return go; };
    draw(); const menu = (main = false) => h('button', { class: main ? 'main' : '', type: 'button', onclick: o.menu }, x.toMenu), keep = (main: boolean) => h('button', { class: main ? 'main' : '', type: 'button', onclick: o.keep }, x.keepThem);
    this.show(h('div', { class: 'told' }, ...(up ? this.saved(m, o) : this.lost(m, o, kept)), up ? h('p', null, kept) : null, things, same,
      earlier ? h('p', null, fill(earlier.tokens ? x.waitsFor : x.waitsForThings, { n: number(earlier.tokens), m: earlier.minutes })) : null,
      won.length ? h('div', { class: 'found won' }, h('h3', null, x.unlockedNow), h('div', null, won)) : null, facts, m.league ? h('p', { class: 'in-league' }, leagueBadge(m.league.league, false), h('span', null, fill(m.league.points ? x.league.gained : x.league.now, { points: number(m.league.points), n: m.league.place, league: leagueTitle(m.league.league) }))) : null, m.errand ? this.errand(m.errand) : null, plot, m.next ? this.next(m.next, o) : null, found.length ? h('div', { class: 'found' }, h('h3', null, x.newDiscoveries), h('div', null, found)) : null, bring),
      // There is nowhere to play again when the server has stopped. Always in sight, however much there is above.
      h('div', { class: 'ways' }, up && claim ? keep(true) : null, m.cut ? null : again(!up || !claim), !up && earlier ? keep(false) : null, o.saved() !== null ? toPlot : null, menu(!!m.cut && !claim)));
    void o.fresh?.then(() => { if (kept.isConnected) draw(); });
  }

  /** What got out, and what happens with it now. */
  private saved(m: Ending, { isPrivate }: EndingActions): (Node | null)[] {
    const x = t(), s = m.summary, things = m.weapon || m.ability || m.armor || m.supplies;
    const text = [m.cut ? x.cutText : '', m.weapon?.sold ? fill(x.uploadedSold, { n: number(m.weapon.sold), weapon: x.weapon[m.weapon.id] }) : '', m.lent ? x.weaponLent : '', m.ability?.sold ? fill(x.abilitySold, { n: number(m.ability.sold), ability: x.ability[m.ability.id] }) : '', m.armor?.sold ? fill(x.armorSold, { n: number(m.armor.sold) }) : '', m.supplies?.full ? x.suppliesFull : '',
        m.saved && m.balance !== null ? fill(x.uploadedSaved, { n: number(m.balance) }) : m.claim ? `${fill(things ? x.uploadedGuestWeapon : x.uploadedGuest, { n: CLAIM_MINUTES })}${m.cut ? '' : ` ${x.playMeanwhile}`}` : isPrivate ? x.uploadedPrivate : ''].filter(Boolean).join(' ');
    return [h('h2', null, m.cut ? x.cutTitle : x.uploadedTitle), m.cut && !s.tokens ? null : this.counting(s.tokens), m.best ? h('p', { class: 'best' }, x.newBest) : null, text ? h('p', null, text) : null];
  }
  /** Who did it, what with and how close it was. */
  private lost(m: Ending, { studio, wore, isPrivate }: EndingActions, kept: Node): (Node | null)[] {
    if (m.away) return endedAlone(m, isPrivate, kept); const { by, summary: { lost } } = m;
    const x = t(), { weapon: w, hp } = by ?? {}, who = by?.bit ? fill(x.deletedBy, { name: by.bit }) : by?.bug ? x.deletedByBug[by.bug] : by?.vest ? x.deletedByVest : x.deletedPlain;
    return [h('h2', null, who), w || hp ? h('div', { class: 'killer' }, w ? picture('gun', (c) => studio.gun(c, w, 'stock', true)) : null, h('div', null, w ? h('p', null, h('small', null, x.inHand), h('b', null, x.weapon[w])) : null, hp ? h('div', null, h('div', { class: 'meter' }, h('b', { style: `width:${hp}%` })), h('small', null, fill(x.healthLeft, { n: hp }))) : null)) : null,
      h('p', null, by?.vest ? x.lostVest : lost > 9 ? fill(x.lostSome, { n: number(lost) }) : wore ? '' : x.lostNothing, wore && !by?.vest ? ` ${x.armory.lost}` : '', ' ', kept)];
  }
  /** The tokens go up one after another, unless whoever is looking prefers things not to move. */
  private counting(n: number) {
    const e = tokens(n, 'big'), shown = e.lastElementChild!; if (n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return e;
    e.setAttribute('role', 'img'); e.ariaLabel = number(n); shown.textContent = '0'; let from = 0;
    const step = (now: number) => {
      if (!e.isConnected || !this.open) return;
      const part = Math.min(1, (now - (from ||= now)) / COUNT_MS); shown.textContent = number(n * (1 - (1 - part) ** 3)); if (part < 1) requestAnimationFrame(step); else e.classList.add('pop');
    };
    requestAnimationFrame(step); return e;
  }
  /** The challenge that is closest to being done. */
  private next(c: Nearest, { studio, look, guest }: EndingActions) {
    const x = t(), timed = 'reward' in c, goal = timed ? TIMED[c.id].goal : CHALLENGES[c.id].goal;
    return h('div', { class: 'next' }, h('h3', null, x.nextChallenge), timed ? prize(studio, c.reward) : reward(studio, c.id, look), h('div', null, h('b', null, timed ? timedText(TIMED[c.id]) : challengeText(c.id)), h('small', null, timed ? rewardName(c.reward) : partName(c.id)),
      bar(c.value / goal, [timed ? timedCount({ ...TIMED[c.id], value: c.value }) : challengeCount(c.id, c.value), guest ? x.nextGuest : ''].filter(Boolean).join('. '))));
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
    if (last.why && !last.on) return [kit(last.outfit), h('p', { class: 'note', role: 'status' }, said)];
    return [h('button', { type: 'button', class: 'thing', 'aria-pressed': last.on, onclick: (e) => { (e.currentTarget as HTMLButtonElement).disabled = true; void last.press().then(pressed); } }, kit(last.outfit), h('b', null, last.on ? x.goesAgain : last.cost ? fill(x.armory.againFor, { n: number(last.cost) }) : x.armory.again)), ...(said ? [h('p', { class: 'note', role: 'status' }, said)] : [])];
  }
  /** What is in the inventory, or waits for one. What can go to the next life is chosen right here. */
  private things(m: Ending, o: EndingActions, picked: (note: string) => void): Node[] {
    const x = t(), { weapon: w, ability: a, armor, supplies } = m, rest = supplies ?? noSupplies(), offers = m.cut ? [] : o.offers();
    const gun = (id: WeaponId, skin: WeaponSkin) => [picture('gun', (c) => o.studio.gun(c, id, skin, true)), h('span', null, weaponName(id, skin))], power = (id: AbilityId) => [abilityIcon(id), h('span', null, x.ability[id])], piece = (p: Worn) => [armorIcon(p.id), h('span', null, itemName(p.id)), h('small', null, fill(x.inventory.points, { n: p.points, total: ARMOR[p.id].points }))];
    const shown = offers.length ? offers.map((f) => h('button', { type: 'button', class: 'thing', 'aria-pressed': f.on, onclick: () => picked(f.pick(!f.on)) }, 'weapon' in f ? gun(f.weapon, f.skin) : 'ability' in f ? power(f.ability) : piece(f.armor), h('small', null, f.on ? x.goesAgain : x.takeAgain)))
      : [w && !w.sold ? gun(w.id, w.skin) : null, a && !a.sold ? power(a.id) : null, armor && !armor.sold ? piece(armor) : null].filter((f) => f !== null).map((f) => h('figure', null, f));
    return shown.length || hasSupplies(rest) ? [h('div', { class: 'found' }, h('h3', null, m.claim ? x.weaponWaits : x.weaponKept), shown.length ? h('div', null, shown) : null, hasSupplies(rest) ? packed(rest) : null, offers.length ? h('p', { class: 'note' }, o.isPrivate ? x.takeCopy : x.takeRisk) : null)] : [];
  }

  /** What the match to create will be like. */
  create(bots: BotChoice, pick: (bots: BotChoice) => void, go: () => void) {
    const x = t(), box = h('div', { class: 'field' }), draw = (value: BotChoice) => box.replaceChildren(h('small', null, x.botLevel), choice(x.botLevel, BOT_CHOICES.map((b) => ({ value: b, label: x.botLevels[b] })), value, (b) => { pick(b); draw(b); box.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); }), h('p', { class: 'note' }, x.botLevelHelp));
    draw(bots);
    this.show(h('h2', null, x.roomTitle), h('p', null, x.roomBots), box, h('button', { class: 'main', type: 'button', onclick: go }, x.createRoom), h('button', { type: 'button', onclick: () => this.close() }, x.back));
  }

  /** A button that copies a link and says so. */
  private copier(link: string, text = t().copyLink) { const b = h('button', { type: 'button', onclick: () => { void navigator.clipboard?.writeText(link).then(() => { b.textContent = t().copied; }, () => {}); } }, text); return b; }
  private linkField = (link: string) => h('input', { readOnly: true, value: link, 'aria-label': t().copyLink, onfocus: (e) => (e.target as HTMLInputElement).select() });

  /** The invitation to play in the same team. `look` says who is already playing with it, or null when it could not find out. */
  friends(code: string, look: () => Promise<string[] | null>, enter: () => void) {
    const x = t(), link = linkOf(code), copy = this.copier(link), who = h('p', { class: 'note', role: 'status' }, x.friendsNone);
    // On a phone, straight to the people one talks to.
    const send = matchMedia('(pointer: coarse)').matches && navigator.share ? h('button', { type: 'button', onclick: () => { void navigator.share({ title: 'Bitlets', text: x.friendsMessage, url: link }).catch(() => {}); } }, x.friendsSend) : null;
    this.show(h('div', { class: 'told' }, h('h2', null, x.withFriend), h('p', null, fill(x.friendsText, { n: FRIENDS.most })), this.linkField(link), send ? h('div', { class: 'pair' }, send, copy) : copy, h('p', { class: 'note' }, fill(x.friendsLasts, { n: FRIENDS.minutes })), who),
      // On a phone lying on its side, always in sight.
      h('div', { class: 'ways' }, h('button', { class: 'main', type: 'button', onclick: enter }, x.play), h('button', { type: 'button', onclick: () => this.close() }, x.back)));
    // It has just been asked for with a click, so most browsers let it be copied at once.
    copy.click();
    const ask = async () => { if (!who.isConnected || !this.open) return; const names = await look(); if (names) who.textContent = names.length ? fill(x.friendsIn, { names: list(names) }) : x.friendsNone; setTimeout(() => void ask(), LOOK_MS); };
    void ask();
  }

  room(code: string, enter: () => void) {
    const x = t(), link = `${location.origin}/r/${code}`;
    this.show(h('h2', null, x.roomTitle), h('p', null, x.roomText), h('div', { class: 'code' }, code), this.linkField(link), this.copier(link), h('button', { class: 'main', type: 'button', onclick: enter }, x.roomEnter), h('button', { type: 'button', onclick: () => this.close() }, x.back));
  }

  message(title: string, text: string, button: string) { this.show(h('h2', null, title), text ? h('p', null, text) : null, h('button', { class: 'main', type: 'button', onclick: () => this.close() }, button)); }
}
