import { ARMOR, BOT_CHOICES, CLAIM_MINUTES, PROTECTED_DAYS, hasSupplies, noSupplies, partsOf, type BotChoice, type Look, type ServerMessage, type Supplies } from '@bitlets/shared';
import { duration, fill, itemName, number, rewardName, suppliesNames, t, unlockName, weaponName } from '../i18n/index.ts';
import type { Studio } from '../render/studio.ts';
import { choice, faceOf, h, plate, tokens } from './dom.ts';
import { abilityIcon, armorIcon } from './icons.ts';
import { packed, picture, prize, reward } from './reward.ts';

type Ending = Extract<ServerMessage, { t: 'end' }>;

/** The panel in the middle of the screen: one at a time. */
export class Dialog {
  readonly root = plate({ class: 'dialog', role: 'dialog', hidden: true });
  get open() { return !this.root.hidden; }
  close() { this.root.hidden = true; }
  show(...children: (Node | null)[]) { faceOf(this.root).replaceChildren(...children.filter((c) => c !== null)); this.root.hidden = false; this.root.querySelector<HTMLElement>('input, button.main')?.focus({ preventScroll: true }); }

  leave(carried: number, go: () => void) {
    const x = t();
    this.show(h('h2', null, x.leaveTitle), h('p', null, fill(x.leaveText, { n: number(carried) })), h('button', { class: 'main', type: 'button', onclick: () => this.close() }, x.stay), h('button', { type: 'button', onclick: go }, x.leaveDo));
  }

  ended(m: Ending, o: { entry: (() => { value: number; options: { value: number; label: string; disabled: boolean }[]; pick(n: number): void }) | null; /** The bullets and consumables that could go to the next life, and whether they do. */ packing(): { all: Supplies; on: boolean }; pack(on: boolean): void; isPrivate: boolean; studio: Studio; look: Look; again(): void; menu(): void; keep(claim: string): void }) {
    const x = t(), s = m.summary, found = s.discovered.filter((d) => !m.weapon || m.weapon.sold || d.weapon !== m.weapon.id || d.skin !== m.weapon.skin).map((d) => { const c = h('canvas', { class: 'gun' }); requestAnimationFrame(() => o.studio.gun(c, d.weapon, d.skin, true)); return h('figure', null, c, h('figcaption', null, `${x.weapon[d.weapon]}${d.skin === 'stock' ? '' : `, ${x.skin[d.skin]}`}`)); });
    const facts = h('dl', { class: 'facts' }, [[x.survived, duration(s.seconds)], [x.kills, number(s.kills)], [x.bugsKilled, number(s.bugs)]].map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
    const won = (m.unlocked ?? []).map((id) => h('figure', null, reward(o.studio, id, o.look), h('figcaption', null, unlockName(id)))).concat((m.won ?? []).map(({ reward: r }) => h('figure', null, prize(o.studio, r), h('figcaption', null, rewardName(r), h('small', null, partsOf(r).kind === 'skin' ? x.inventory.forEver : fill(x.inventory.safeFor, { n: PROTECTED_DAYS }))))));
    const tail = [won.length ? h('div', { class: 'found won' }, h('h3', null, x.unlockedNow), h('div', null, won)) : null, facts, found.length ? h('div', { class: 'found' }, h('h3', null, x.newDiscoveries), h('div', null, found)) : null];
    if (m.how === 'uploaded') {
      const claim = m.claim ?? null;
      this.show(h('h2', null, m.cut ? x.cutTitle : x.uploadedTitle), m.cut && !s.tokens ? null : tokens(s.tokens, 'big'), this.kept(o.studio, m, !!claim), h('p', null, [m.cut ? x.cutText : '', m.weapon?.sold ? fill(x.uploadedSold, { n: number(m.weapon.sold), weapon: x.weapon[m.weapon.id] }) : '', m.ability?.sold ? fill(x.abilitySold, { n: number(m.ability.sold), ability: x.ability[m.ability.id] }) : '', m.armor?.sold ? fill(x.armorSold, { n: number(m.armor.sold) }) : '', m.supplies?.full ? x.suppliesFull : '', m.saved && m.balance !== null ? fill(x.uploadedSaved, { n: number(m.balance) }) : claim ? fill(m.weapon || m.ability || m.armor || m.supplies ? x.uploadedGuestWeapon : x.uploadedGuest, { n: CLAIM_MINUTES }) : o.isPrivate ? x.uploadedPrivate : ''].filter(Boolean).join(' ')), ...tail,
        claim ? h('button', { class: 'main', type: 'button', onclick: () => o.keep(claim) }, x.keepThem) : null, h('button', { class: claim ? '' : 'main', type: 'button', onclick: o.menu }, x.toMenu));
      return;
    }
    const who = m.by?.bit ? fill(x.deletedBy, { name: m.by.bit }) : m.by?.bug ? x.deletedByBug[m.by.bug] : m.by?.vest ? x.deletedByVest : x.deletedPlain;
    const { entry } = o, box = h('div', { class: 'again' });
    // Each one takes room from the other, so both are painted again. Whoever uses the keyboard stays in the row where they were.
    const draw = (row = -1) => {
      const e = entry!(), { all, on } = o.packing(), y = x.inventory;
      box.replaceChildren(h('div', { class: 'field' }, h('small', null, x.bring), choice(x.bring, e.options, e.value, (n) => { e.pick(n); draw(0); })), ...(hasSupplies(all) ? [h('div', { class: 'field' }, h('small', null, y.bringThem), choice(y.bringThem, [{ value: 1, label: packed(all), title: suppliesNames(all).join(', ') }, { value: 0, label: y.bringNothing }], Number(on), (n) => { o.pack(!!n); draw(1); }))] : []));
      box.children[row]?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    };
    if (entry) draw();
    this.show(h('h2', null, who), h('p', null, m.by?.vest ? x.lostVest : s.lost > 9 ? fill(x.lostSome, { n: number(s.lost) }) : x.lostNothing), ...tail, entry ? box : null, h('button', { class: 'main', type: 'button', onclick: o.again }, x.again), h('button', { type: 'button', onclick: o.menu }, x.toMenu));
  }

  private kept(studio: Studio, { weapon: w, ability: a, armor, supplies }: Ending, waits: boolean) {
    const x = t(), things = [w && !w.sold ? h('figure', null, picture('gun', (c) => studio.gun(c, w.id, w.skin, true)), h('figcaption', null, weaponName(w.id, w.skin))) : null, a && !a.sold ? h('figure', null, abilityIcon(a.id), h('figcaption', null, x.ability[a.id])) : null, armor && !armor.sold ? h('figure', null, armorIcon(armor.id), h('figcaption', null, itemName(armor.id), h('small', null, fill(x.inventory.points, { n: armor.points, total: ARMOR[armor.id].points })))) : null].filter((f) => f !== null), rest = supplies ?? noSupplies();
    return things.length || hasSupplies(rest) ? h('div', { class: 'found' }, h('h3', null, waits ? x.weaponWaits : x.weaponKept), things.length ? h('div', null, things) : null, hasSupplies(rest) ? packed(rest) : null) : null;
  }

  /** What the match to create will be like. */
  create(bots: BotChoice, pick: (bots: BotChoice) => void, go: () => void) {
    const x = t(), box = h('div', { class: 'field' }), draw = (value: BotChoice) => box.replaceChildren(h('small', null, x.botLevel), choice(x.botLevel, BOT_CHOICES.map((b) => ({ value: b, label: x.botLevels[b] })), value, (b) => { pick(b); draw(b); box.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus(); }), h('p', { class: 'note' }, x.botLevelHelp));
    draw(bots);
    this.show(h('h2', null, x.roomTitle), h('p', null, x.roomBots), box, h('button', { class: 'main', type: 'button', onclick: go }, x.createRoom), h('button', { type: 'button', onclick: () => this.close() }, x.back));
  }

  room(code: string, enter: () => void) {
    const x = t(), link = `${location.origin}/r/${code}`, copy = h('button', { type: 'button', onclick: () => { void navigator.clipboard?.writeText(link).then(() => { copy.textContent = x.copied; }); } }, x.copyLink);
    this.show(h('h2', null, x.roomTitle), h('p', null, x.roomText), h('div', { class: 'code' }, code), h('input', { readOnly: true, value: link, 'aria-label': x.copyLink, onfocus: (e) => (e.target as HTMLInputElement).select() }), copy, h('button', { class: 'main', type: 'button', onclick: enter }, x.roomEnter), h('button', { type: 'button', onclick: () => this.close() }, x.back));
  }

  message(title: string, text: string, button: string) { this.show(h('h2', null, title), text ? h('p', null, text) : null, h('button', { class: 'main', type: 'button', onclick: () => this.close() }, button)); }
}
