import { ABILITY_IDS, BASE_WEAPONS, COLORS, ENTRY_OPTIONS, EYES, HATS, IDLE, SHAPES, WEAPON_IDS, skinsOf, type AbilityId, type WeaponId, type WeaponSkin } from '@bitlets/shared';
import { LANGUAGES, duration, fill, number, setLanguage, t, type Language } from '../i18n/index.ts';
import { api, ownName, type Profile, type ServerInfo } from '../net/api.ts';
import { outlinePath } from '../render/outlines.ts';
import { QUALITIES } from '../render/quality.ts';
import type { Studio } from '../render/studio.ts';
import { VOLUMES, saveSettings, type Settings } from '../settings.ts';
import { AccountForms } from './account/index.ts';
import { warning } from './account/notice.ts';
import { choice, faceOf, h, legal, outline, plate, tokens } from './dom.ts';

const DAY = 86_400_000;
export type Sheet = 'bit' | 'collection' | 'ranking' | 'options' | 'account';
export interface MenuActions { play(): void; createRoom(): void; changed(): void }
export interface Session { profile: Profile | null; info: ServerInfo | null; room: string | null; /** Tokens spent on idle compute since the last visit. */ idle: number; claim: { token: string; tokens: number } | null }

/** The main menu: what you need to start on the left, everything else in a sheet on the right. */
export class Menu {
  readonly root: HTMLElement;
  sheet: Sheet | null = null;
  readonly session: Session = { profile: null, info: null, room: null, idle: 0, claim: null };
  private settings: Settings; private studio: Studio; private act: MenuActions; private forms: AccountForms;
  private start = plate({ class: 'start' }); private nav = h('nav', null); private panel = plate({ class: 'sheet', hidden: true }); private help = h('div', { class: 'help' });
  private portrait: HTMLCanvasElement | null = null; private error = ''; private busy = false; private saving: ReturnType<typeof setTimeout> | undefined;

  constructor(settings: Settings, studio: Studio, act: MenuActions) {
    this.settings = settings; this.studio = studio; this.act = act;
    this.forms = new AccountForms(this.session, settings, () => { if (this.session.profile) this.error = ''; this.changed(); this.render(); });
    this.root = h('div', { class: 'menu' }, this.start, this.nav, this.panel, this.help);
  }

  async load() {
    const before = this.session.profile, [info, me] = await Promise.all([api.info(), api.me()]);
    if (info.ok) this.session.info = info.value; else this.error = t().error.offline;
    // Signing in or out while this was on its way is newer than what it says.
    if (this.session.profile !== before) { this.render(); return; }
    if (me.ok && !me.value) { if (before) this.error = t().error.signed_out; this.session.profile = null; }
    if (me.ok && me.value) { this.session.profile = me.value; this.session.idle ||= me.value.idle; this.settings.look = me.value.look; this.changed(); }
    this.render();
  }
  show(error = '') { this.error = error; this.busy = false; this.root.hidden = false; void this.load(); this.render(); }
  hide() { this.root.hidden = true; this.sheet = null; this.session.idle = 0; }
  working(on: boolean) { this.busy = on; if (on) this.error = ''; this.render(); }
  open(s: Sheet | null) { this.sheet = this.sheet === s ? null : s; this.forms.reset(); this.render(); }
  /** Goes straight to creating an account, to keep a haul. */
  keep(token: string, amount: number) { this.session.claim = { token, tokens: amount }; this.sheet = null; this.open('account'); this.forms.go('signUp'); }

  /** The most tokens the player can bring, given what is saved. */
  get entry() { const saved = this.session.profile?.tokens ?? 0; return this.settings.entry <= saved ? this.settings.entry : 0; }
  entryOptions() { const saved = this.session.profile?.tokens ?? 0; return ENTRY_OPTIONS.map((n) => ({ value: n, label: n ? number(n) : t().bringNone, disabled: n > saved })); }
  setEntry(n: number) { this.settings.entry = n; saveSettings(this.settings); }

  private changed() { saveSettings(this.settings); this.act.changed(); }
  private set<K extends keyof Settings>(k: K, v: Settings[K]) { this.settings[k] = v; this.changed(); this.render(); }

  render() {
    this.renderStart(); const x = t();
    const tabs: [Sheet, string][] = [['bit', x.tabBit], ['collection', x.tabCollection], ['ranking', x.tabRanking], ['options', x.tabOptions], ['account', this.session.profile ? `${x.tabAccount}${warning(this.session.profile) ? ' (1)' : ''}` : x.signIn]];
    this.nav.replaceChildren(...tabs.map(([s, name]) => h('button', { type: 'button', 'aria-pressed': this.sheet === s, onclick: () => this.open(s) }, name)));
    this.panel.hidden = !this.sheet; this.help.hidden = !!this.sheet; this.root.classList.toggle('with-sheet', !!this.sheet); this.portrait = null;
    if (this.sheet) faceOf(this.panel).replaceChildren(h('button', { type: 'button', class: 'close', onclick: () => this.open(null), 'aria-label': x.close }, '✕'), ...this[this.sheet]());
    this.help.replaceChildren(...this.keys());
  }
  private keys() { const x = t(); return ([['WASD', x.moveKeys], [x.mouse, x.aimKeys], ['Q  E', x.abilityKeys], ['F', x.useKey], ['1  2  3', x.patchKeys], ['T', x.uploadKey]] as const).map(([k, v]) => h('div', null, h('b', null, k), h('span', null, v))); }

  /* ---------- Left panel ---------- */
  private renderStart() {
    const x = t(), { profile: p, info, room } = this.session, s = this.settings;
    const kept = (p?.protected ?? []).filter((w) => w.until > Date.now()), weapon = (id: WeaponId, note?: string) => ({ value: id, label: note ? [x.weapon[id], h('small', null, note)] : x.weapon[id] });
    if (!(BASE_WEAPONS as readonly string[]).includes(s.weapon) && !kept.some((w) => w.weapon === s.weapon)) s.weapon = 'pistol';
    const left = (until: number) => { const n = Math.ceil((until - Date.now()) / DAY); return n > 1 ? fill(x.protectedDays, { n }) : x.protectedDay; };
    const name = h('input', { value: s.name, maxLength: 16, placeholder: x.namePlaceholder, 'aria-label': x.name, autocomplete: 'off', spellcheck: false, oninput: () => { s.name = name.value.replace(/[^\p{L}\p{N}_-]/gu, ''); if (name.value !== s.name) name.value = s.name; saveSettings(s); } });
    faceOf(this.start).replaceChildren(...[
      h('header', null, h('h1', null, 'Bitlets'), ownName(info) ? h('p', null, ownName(info)) : null),
      p ? h('div', { class: 'bank' }, tokens(p.tokens), h('small', null, `${p.name}, ${fill(x.rank, { n: p.rank })}`)) : h('div', { class: 'field' }, name),
      this.session.idle > 0 ? h('p', { class: 'note' }, fill(x.idle, { n: number(this.session.idle), safe: number(IDLE.safe) })) : null,
      warning(p) ? h('button', { type: 'button', class: 'plain warn', onclick: () => { if (this.sheet !== 'account') this.open('account'); } }, warning(p)) : null,
      h('button', { type: 'button', class: 'main play', disabled: this.busy, onclick: () => this.act.play() }, this.busy ? x.connecting : room ? fill(x.joinRoom, { code: room }) : x.play),
      this.error ? h('p', { class: 'error', role: 'alert' }, this.error) : null,
      h('div', { class: 'field' }, h('small', null, x.bring), choice(x.bring, this.entryOptions(), this.entry, (n) => { this.setEntry(n); this.render(); }), h('p', { class: 'note' }, p ? x.bringHelp : x.bringGuest)),
      h('div', { class: 'field' }, h('small', null, x.baseWeapon), choice(x.baseWeapon, [...BASE_WEAPONS.map((w) => weapon(w)), ...kept.map((w) => weapon(w.weapon, left(w.until)))], s.weapon, (w) => this.set('weapon', w))),
      h('div', { class: 'field' }, h('small', null, x.twoAbilities), choice<AbilityId>(x.twoAbilities, ABILITY_IDS.map((a) => ({ value: a, label: x.ability[a], title: x.abilityInfo[a] })), s.abilities, (a) => { if (!s.abilities.includes(a)) this.set('abilities', [s.abilities[1], a]); }, 'thirds')),
      info?.privateRooms && !room ? h('button', { type: 'button', disabled: this.busy, onclick: () => this.act.createRoom() }, x.createRoom) : null,
      info ? h('p', { class: 'note' }, info.players ? fill(x.playersOnline, { n: info.players }) : x.nobodyOnline) : null,
    ].filter((c) => c !== null));
  }

  /* ---------- Sheets ---------- */
  private bit(): HTMLElement[] {
    const x = t(), s = this.settings, look = s.look, set = (change: Partial<typeof look>) => { s.look = { ...look, ...change }; this.changed(); this.render(); if (this.session.profile) { clearTimeout(this.saving); this.saving = setTimeout(() => void api.saveLook(s.look), 700); } };
    this.portrait = h('canvas', { class: 'portrait' });
    return [h('h2', null, x.tabBit), h('div', { class: 'editor' }, this.portrait, h('div', { class: 'parts' },
      h('div', { class: 'field' }, h('small', null, x.shape), choice(x.shape, SHAPES.map((v) => ({ value: v, label: outline(outlinePath(v), x.shapes[v]), title: x.shapes[v] })), look.shape, (shape) => set({ shape }), 'shapes')),
      h('div', { class: 'field' }, h('small', null, x.color), choice(x.color, COLORS.map((c, i) => ({ value: i, label: h('span', { style: `background:${c}`, 'aria-label': `${x.color} ${i + 1}` }) })), look.color, (color) => set({ color }), 'colors')),
      h('div', { class: 'field' }, h('small', null, x.eyes), choice(x.eyes, EYES.map((v) => ({ value: v, label: x.eyeKinds[v] })), look.eyes, (eyes) => set({ eyes }))),
      h('div', { class: 'field' }, h('small', null, x.hat), choice(x.hat, HATS.map((v) => ({ value: v, label: x.hats[v] })), look.hat, (hat) => set({ hat }), 'quarters'))))];
  }

  private gun(id: WeaponId, skin: WeaponSkin, known: boolean, className = 'gun') { const c = h('canvas', { class: className }); requestAnimationFrame(() => { if (c.isConnected) this.studio.gun(c, id, skin, known); }); return c; }

  private collection(): HTMLElement[] {
    const x = t(), p = this.session.profile, have = new Set(p?.collection ?? BASE_WEAPONS.map((w) => `${w}:stock`)), stats = new Map((p?.weapons ?? []).map((w) => [w.id, w])), top = p?.weapons.find((w) => w.seconds > 0), n = p?.totals ?? {};
    const all = WEAPON_IDS.flatMap((w) => skinsOf(w).map((s) => `${w}:${s}`)), foundWeapons = WEAPON_IDS.filter((w) => skinsOf(w).some((s) => have.has(`${w}:${s}`))), found = all.filter((i) => have.has(i));
    const how = (s: WeaponSkin) => (s === 'stock' ? x.howStock : s === 'firewall' ? x.howFirewall : s === 'goose' ? x.howGoose : '');
    const fact = (k: string, v: string) => h('div', null, h('dt', null, k), h('dd', null, v));
    const bestSkin = (w: WeaponId) => skinsOf(w).filter((s) => have.has(`${w}:${s}`)).at(-1) ?? 'stock';
    return [
      h('h2', null, x.tabCollection),
      p ? h('div', { class: 'favourite' }, top ? this.gun(top.id, bestSkin(top.id), true, 'gun large') : null, h('div', null, h('small', null, x.mostUsed), h('h3', null, top ? x.weapon[top.id] : x.none), top ? h('p', { class: 'note' }, fill(x.weaponStats, { kills: number(top.kills), time: duration(top.seconds) })) : null),
        h('dl', { class: 'facts' }, fact(x.kills, number(n.kills ?? 0)), fact(x.deaths, number(n.deaths ?? 0)), fact(x.bugsKilled, number(Object.entries(n).reduce((q, [k, v]) => q + (k.startsWith('bug_') ? v : 0), 0))), fact(x.played, duration(n.seconds ?? 0)), fact(x.bestUpload, number(n.best_upload ?? 0)), fact(x.driven, n.metres && n.metres >= 1000 ? `${(n.metres / 1000).toFixed(1)} km` : `${n.metres ?? 0} m`)))
        : h('div', { class: 'pitch' }, h('p', null, x.collectionGuest), h('button', { type: 'button', class: 'main', onclick: () => { this.open('account'); this.forms.go('signUp'); } }, x.signUp)),
      h('p', { class: 'count' }, h('b', null, `${foundWeapons.length}/${WEAPON_IDS.length}`), ` ${x.weaponsFound}`, h('b', null, `${found.length}/${all.length}`), ` ${x.skinsFound}`), h('p', { class: 'note' }, x.howFound),
      ...WEAPON_IDS.map((w) => {
        const s = stats.get(w), known = foundWeapons.includes(w);
        return h('section', { class: 'weapon' }, h('div', { class: 'title' }, h('h3', null, known ? x.weapon[w] : '???'), s ? h('small', null, fill(x.weaponStats, { kills: number(s.kills), time: duration(s.seconds) })) : null),
          h('div', { class: 'skins' }, skinsOf(w).map((k) => { const mine = have.has(`${w}:${k}`); return h('figure', { class: mine ? '' : 'unknown' }, this.gun(w, k, mine), h('figcaption', null, mine ? x.skin[k] : how(k))); })));
      }),
    ];
  }

  private ranking(): HTMLElement[] {
    const x = t(), list = h('ol', { class: 'rich' }), p = this.session.profile;
    void api.leaderboard().then((r) => { if (!r.ok) { list.replaceChildren(h('p', { class: 'error' }, x.error[r.error])); return; } list.replaceChildren(...(r.value.length ? r.value.map((a, i) => h('li', { class: a.name === p?.name ? 'mine' : '' }, h('b', null, i + 1), h('span', null, a.name), tokens(a.tokens))) : [h('p', null, x.rankingEmpty)])); });
    return [h('h2', null, x.tabRanking), h('p', { class: 'note' }, x.rankingHelp), ...(p && !p.inRanking ? [h('p', null, fill(x.rankingAway, { n: p.rank }))] : []), list];
  }

  private options(): HTMLElement[] {
    const x = t(), s = this.settings, yes = [{ value: 1, label: x.on }, { value: 0, label: x.off }], levels = VOLUMES.map((v, i) => ({ value: v, label: [x.off, x.soundLow, x.soundMedium, x.soundHigh][i]! })), row = (label: string, control: HTMLElement) => h('div', { class: 'option' }, h('span', null, label), control);
    return [h('h2', null, x.tabOptions),
      row(x.language, choice<Language>(x.language, (Object.keys(LANGUAGES) as Language[]).map((l) => ({ value: l, label: LANGUAGES[l] })), s.language, (l) => { setLanguage(l); this.set('language', l); })),
      row(x.camera, choice(x.camera, [{ value: 'low' as const, label: x.cameraLow }, { value: 'tilted' as const, label: x.cameraTilted }], s.camera, (v) => this.set('camera', v))),
      row(x.quality, choice(x.quality, QUALITIES.map((v) => ({ value: v, label: x.qualities[v] })), s.quality, (v) => this.set('quality', v))),
      row(x.sound, choice<number>(x.sound, levels, s.volume, (v) => this.set('volume', v))),
      row(x.music, choice<number>(x.music, levels, s.music, (v) => this.set('music', v))),
      row(x.names, choice(x.names, yes, Number(s.names), (v) => this.set('names', !!v))), row(x.shake, choice(x.shake, yes, Number(s.shake), (v) => this.set('shake', !!v))),
      h('p', { class: 'note' }, x.optionsKept),
      h('p', { class: 'note links' }, legal('privacy', x.privacy), legal('terms', x.terms), legal('notice', x.legalNotice), this.session.info ? h('a', { href: this.session.info.source, target: '_blank', rel: 'noopener' }, x.source) : null)];
  }
  private account(): HTMLElement[] { return this.forms.render(); }

  /** Called every frame while the menu is visible. */
  animate(time: number) { if (this.portrait?.isConnected) this.studio.bit(this.portrait, this.settings.look, this.settings.weapon, time); }
}
