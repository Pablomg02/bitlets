import '@fontsource/titan-one/400.css';
import '@fontsource-variable/figtree/index.css';
import './styles.css';
import './touch/touch.css';
import { nextFor, type Mode, AMMO_IDS, CLAIM_MINUTES, PATCH_IDS, RANGE, isBase, isWorth, TICK_RATE, clamp, type ItemId, type PatchId, type NoticeCode, type Self, type ServerMessage, type Ware } from '@bitlets/shared';
import { Attract } from './attract.ts';
import { Back } from './back.ts';
import { createAudio, type UiSound } from './audio/index.ts';
import { fill, list, setLanguage, t } from './i18n/index.ts';
import { Input, type Action } from './input.ts';
import { Install } from './install/index.ts';
import { api } from './net/api.ts';
import { keepToken, keptToken } from './net/away.ts';
import { Connection, type JoinOptions } from './net/connection.ts';
import { LEAD, Match, type Controls } from './net/match.ts';
import { Renewal } from './net/renewal.ts';
import { Door } from './plot/door.ts';
import { Studio } from './render/studio.ts';
import type { Focus, GameView } from './render/view.ts';
import { loadSettings, saveSettings } from './settings.ts';
import { watchHands } from './touch/hands.ts';
import { Thumbs } from './touch/thumbs.ts';
import { CutSign, askToLeave, offerReturn } from './ui/away.ts';
import { Dialog } from './ui/dialog.ts';
import { h } from './ui/dom.ts';
import { Hud } from './ui/hud.ts';
import { Menu } from './ui/menu.ts';
import { tellNews } from './ui/news.ts';
import { Overlay, type Screen } from './ui/overlay.ts';
import { RoundSign } from './ui/round.ts';
import { UpdateSign } from './ui/updating.ts';

const settings = loadSettings(); setLanguage(settings.language);
const picture = h('canvas', null), labels = h('canvas', { class: 'labels' }), stage = h('main', { class: 'stage' }, picture, labels); document.body.append(stage);

/** What each notice sounds like. The rest are silent. */
const NOTICE_SOUNDS: Partial<Record<NoticeCode, UiSound>> = { friend_in: 'take', hunted: 'denied', upgraded: 'buy', upgrade_most: 'denied', upgrade_middle: 'denied', took_weapon: 'take', lent_weapon: 'take', took_ability: 'take', pact_yes: 'take', bought: 'buy', pact_ready: 'buy', not_enough: 'denied', market_sold: 'denied', market_won: 'denied', patches_full: 'denied', took_armor: 'take', armor_worn: 'denied', armor_none: 'denied', armor_full: 'denied', already_yours: 'denied', team_full: 'denied', no_bullets: 'denied', no_bullets_swap: 'denied', bullets_full: 'denied', bullets_none: 'denied', order_hit: 'denied', order_busy: 'denied', order_upload: 'denied', order_dropped: 'denied', upload_hit: 'denied', upload_moved: 'denied', open_hit: 'denied', open_moved: 'denied', mega_coming: 'call', mega_share: 'take', round_won: 'upload', round_winner: 'call', upload_closed: 'denied', upload_edge: 'denied', pact_none: 'denied' };

/** What the picture has to itself after being deleted, so that one sees what happened before reading it. */
const LAST_LOOK_MS = 700;

/** How often the menu looks again for the bit that was left on the island while there is no connection, and how long it gives the server to notice that nobody is with it, a couple of times. */
const LOOK_AGAIN_MS = 4000, NOTICED_MS = 1500, TIMES = 2;
/** How often it looks whether there is something open that going back should close. */
const BACK_MS = 250;
/** How often it looks whether there is another version and the page can load again. */
const RENEW_MS = 1000;

/** The 3D picture is most of the page. It comes on its own so that the menu does not wait for it. */
const world = import('./render/view.ts');
const failed = (e: unknown) => { console.error(e); stage.append(h('div', { class: 'plate dialog' }, h('div', { class: 'face' }, h('h2', null, t().noGraphics), h('p', null, t().noGraphicsText)))); };

function start() {
  let view: GameView | null = null, waiting: (() => void) | null = null, lost = false, /** It cannot draw. */ blind = false;
  const studio = new Studio(), overlay = new Overlay(labels), dialog = new Dialog(), audio = createAudio();
  /** A hidden tab keeps quiet, but the song goes on underneath instead of starting over. */
  const levels = () => { audio.setVolume(settings.volume); audio.setMusicVolume(document.hidden ? 0 : settings.music); };
  levels(); audio.music('menu'); document.addEventListener('visibilitychange', levels); for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, () => audio.unlock());
  /** An empty island, until the bots of the menu can come out. */
  let nobody: Match | null = null;
  let door: Door | null = null;
  let attract: Attract | null = null, match: Match | null = null, connection: Connection | null = null, room: string | null = null, isPrivate = false, tokens: number | null = null, /** It has not been told yet who it plays with. */ greeting = false, debt = 0, last = performance.now() / 1000, /** Whether this life came in with something from the inventory. */ wore = false, /** What comes next should be the same life as before: this connection has already been in, or it goes back to what another page left halfway. */ returning = false, /** Who was in the lead when this life deleted them. */ toppled: string | null = null, search: ReturnType<typeof setTimeout> | undefined, /** Whether it is being asked if they leave during a cut. */ asked = false;

  const hailed = () => { if (!settings.hailed) { settings.hailed = true; saveSettings(settings); } };
  const act = (a: Action): boolean => {
    if (!match || !connection || ((dialog.open || connection.over) && a.k !== 'menu')) return false;
    if (a.k === 'use') { if (!hud.toggleShop(match)) { connection.send({ t: 'use' }); hud.tried(match); } }
    if (a.k === 'upload') connection.send({ t: 'upload' });
    if (a.k === 'peace' && match.me) { connection.send({ t: 'peace' }); hailed(); }
    if (a.k === 'slot') { if (hud.shop === null) usePatch(a.i); else if (hud.stock[a.i]) buy(hud.stock[a.i]!); }
    if (a.k === 'shop') hud.togglePortable(match);
    if (a.k === 'shelf') { if (typeof hud.shop !== 'number') return false; if (!a.again) hud.nextShelf(); }
    if (a.k === 'map' && match.me) hud.toggleMap();
    if (a.k === 'turn' && !hud.busy) { settings.radar = !settings.radar; saveSettings(settings); }
    if (a.k === 'menu') { if (dialog.hurry()) return true; if (hud.throwing !== null) hud.throwing = null; else if (hud.busy) hud.close(); else if (!match.me || connection.over) toMenu(); else if (dialog.open) dialog.close(); else if (connection.cut) { asked = true; askToLeave(dialog, () => toMenu()); } else { input.release(); thumbs.release(); dialog.leave(/* In a private match all of it is a copy. */ isPrivate ? [] : menu.carried(match.me), () => toMenu(), menu.session.friends); } }
    return true;
  };
  /** An order leaves the hands free: the list closes and the match goes on. */
  const buy = (item: ItemId | Ware | 'upgrade') => { if (item === 'upgrade') { const me = match?.me, step = me && nextFor(me); if (step) connection?.send({ t: 'upgrade', weapon: me.weapon, mk: step.mk }); } else if (hud.shop === 'market') connection?.send({ t: 'deal', ware: item as Ware }); else if (hud.shop !== 'portable') connection?.send({ t: 'buy', item: item as ItemId }); else { connection?.send({ t: 'order', item: item as ItemId }); hud.close(); } };
  /** Where the mouse or the finger points, on the ground. */
  const pointed = () => { if (!view || !input.mouse.seen) return {}; const [x, y] = view.ground(input.mouse.x, input.mouse.y); return { x: Math.round(x), y: Math.round(y) }; };
  const usePatch = (i: number, at: { x?: number; y?: number } = pointed()) => { hud.throwing = null; connection?.send({ t: 'patch', i, ...(match?.me?.patches[i] === 'frost' ? at : {}) }); };
  const input = new Input(stage, act);
  const hands = watchHands(() => { stage.classList.toggle('fingers', hands.fingers); hud.throwing = null; input.release(); thumbs.release(); }); stage.classList.toggle('fingers', hands.fingers); input.fingers = () => hands.fingers;
  // With the mouse, throwing takes two steps: the button and then the place.
  input.onPoint = () => { if (hud.throwing === null) return false; usePatch(hud.throwing); return true; };
  /** What gives way to another weapon: whichever of the two is not the basic one. Of two that look like it, the basic one is taken to be the one with fewer upgrades. A protected one never leaves the inventory, but what a machine has made of it does fall. */
  const outgoing = ({ weapon, skin, trait, mk, back }: Self) => {
    const { basic, stored } = menu, both = [{ weapon, skin, trait, mk }, ...(back ? [back] : [])], own = both.filter((g) => g.weapon === basic.weapon && g.skin === basic.skin).sort((a, b) => (a.mk ?? 0) - (b.mk ?? 0))[0], held = both.filter((g) => g !== own && isWorth({ id: g.weapon, skin: g.skin, ...(g.mk ? { mk: g.mk } : {}) })), g = held.find((o) => !isBase(o.weapon)) ?? held[0];
    return g ? { weapon: g.weapon, skin: g.skin, trait: g.trait, mk: g.mk, kept: !g.mk && stored?.weapon === g.weapon && stored.skin === g.skin && stored.trait === g.trait } : null;
  };
  const hud = new Hud({ ability: (i) => input.press(i), reload: () => input.reload(), swap: () => input.swap(), patch: (i) => { if (match?.me?.patches[i] !== 'frost') usePatch(i); else hud.throwing = hud.throwing === i ? null : i; }, found: () => audio.ui('take'), buy, shop: () => act({ k: 'shop' }), use: () => act({ k: 'use' }), upload: () => act({ k: 'upload' }), counts: () => !isPrivate, peace: () => act({ k: 'peace' }), unhailed: () => !settings.hailed, hailed, menu: () => { hud.throwing = null; act({ k: 'menu' }); }, map: () => act({ k: 'map' }), turn: () => act({ k: 'turn' }), radar: () => settings.radar, outgoing, untaught: () => !settings.taught && !isPrivate, taught: () => { settings.taught = true; saveSettings(settings); }, newcomer: () => !settings.home && !menu.session.profile?.totals.uploads, fingers: () => hands.fingers });
  /** Says that a button can also be aimed, once. */
  let told = false;
  const thumbs = new Thumbs(stage, hud.root, () => hands.fingers, { playing: () => (match ? !!match.me && !dialog.open && !connection?.over : !!door?.playing), skill: (b) => hud.skill(b), press: (i) => input.press(i), throwAt: (i, at) => usePatch(i, at), blind: () => { if (!told) { told = true; hud.say(t().dragToAim, 3.5); } } });
  /** How the private match that they are creating will be played. */
  let making: Mode = 'king';
  /** They are out of an elimination and have asked to see how it ends. */
  let watching = false;
  const install = new Install(settings, dialog, () => !menu.session.profile, () => { if (!menu.root.hidden) menu.render(); });
  const menu: Menu = new Menu(settings, studio, { install, play: () => void play(menu.session.room), invite: () => void invite(), alone: () => befriend(null), createRoom: () => dialog.create(settings.bots, (bots) => { settings.bots = bots; saveSettings(settings); }, making, (mode) => { making = mode; }, () => void createRoom()), enter: (code) => void enter(code), changed: () => { attract?.dress(settings.look); view?.setQuality(settings.quality, settings.level); levels(); door?.account(menu.session.profile); }, plot: () => void home(), city: () => void town(), news: (done) => tellNews(dialog, done), plotLine: (other) => door?.line(other) ?? { text: '', ready: false, ahead: null }, uncovered: () => door?.fit(), promoted: (r, done) => { if (dialog.open) return; audio.ui('upload'); dialog.promoted(r, done); } });
  /** Their plot: behind the menu for whoever has one, and a page of its own. */
  door = new Door({
    stage, audio, view: () => view, profile: () => menu.session.profile, take: (p) => menu.refresh(p), news: () => { if (!menu.root.hidden) menu.render(); }, menu: (error) => { menu.show(error); menu.root.querySelector<HTMLElement>('.to-plot')?.focus({ preventScroll: true }); }, signUp: () => menu.keep(true), play: () => menu.depart(), armory: () => menu.toArmory(), opened: (step) => menu.first.has(step), plan: () => settings.plan, setPlan: (p) => { settings.plan = p; if (p) settings.wish = null; saveSettings(settings); }, refresh: () => void menu.load(), notes: () => settings.plot, noted: () => saveSettings(settings), strolled: () => settings.city, stroll: () => { if (!settings.city) { settings.city = true; saveSettings(settings); } }, hands: { on: (on) => { input.enabled = on; input.release(); thumbs.release(); debt = 0; }, read: (live, screen, step) => controls(live, screen, step), guide: (on) => thumbs.draw(on), fingers: () => hands.fingers, firing: () => input.firing || thumbs.firing, shakes: () => settings.shake },
    owner: () => { const { weapon, skin } = menu.basic, p = menu.session.profile, stored = p?.stored ?? []; return { look: settings.look, weapon, skin, guns: [...stored.map((s) => ({ id: s.weapon, skin: s.skin })), { id: weapon, skin }], gear: p ? { armor: p.storedArmor.map((s) => s.armor), patches: PATCH_IDS.flatMap((k) => Array<PatchId>(p.supplies.patches[k]).fill(k)), ammo: AMMO_IDS.filter((k) => p.supplies.ammo[k]) } : { armor: [], patches: [], ammo: [] } }; },
  });
  const home = () => away(() => door!.enter()), town = () => away(() => door!.toCity());
  /** To the plot or to the city. */
  async function away(go: () => ReturnType<Door['enter']>): Promise<void> {
    // Somebody who has already said that they are going to the island, or to another place, is not to be in two.
    if (menu.busy) return; if (blind) { dialog.message(t().noGraphics, t().noGraphicsText, t().close); return; } dialog.close(); menu.working(true); if (!view) { waiting = () => { menu.working(false); void away(go); }; if (lost) location.reload(); return; }
    const error = await go(); menu.working(false); if (error) menu.say(t().error[error]); else if (door!.inside) menu.hide();
    // What was missing may be a piece of this page that the server no longer has.
    if (error === 'offline') void renewal.look();
  }
  /** The house behind the menu is a way in too. */
  const homely = (e: MouseEvent) => !match && !menu.busy && !menu.root.hidden && !menu.sheet && !dialog.open && [stage, picture, labels].includes(e.target as HTMLElement) && !!door?.hit(e.clientX - stage.getBoundingClientRect().left, e.clientY - stage.getBoundingClientRect().top);
  stage.addEventListener('click', (e) => { if (homely(e)) void home(); }); stage.addEventListener('mousemove', (e) => { const over = homely(e); if (stage.classList.contains('knock') !== over) stage.classList.toggle('knock', over); });
  const cut = new CutSign({ retry: () => connection?.hurry(), menu: () => toMenu() }); addEventListener('online', () => { if (connection) connection.hurry(); else void seek(); });
  const sign = new UpdateSign(), round = new RoundSign({ next: () => connection?.send({ t: 'watch' }), again: () => rejoin(), menu: () => toMenu() });
  stage.append(thumbs.root, hud.root, round.root, round.watching, sign.root, cut.root, menu.root, dialog.root);
  /** Somebody is writing, or has written a password. What a field of the settings says is already kept. */
  const writing = () => !!document.activeElement?.matches('input, textarea, select') || [...menu.root.querySelectorAll<HTMLInputElement>('input[type=password]')].some((i) => i.value);
  const renewal = new Renewal({
    ask: async () => { const r = await api.info(); if (r.ok) menu.session.info = r.value; return r.ok ? r.value.version : undefined; },
    // What a guest has uploaded and waits for an account is only known here.
    free: () => !match && !connection && !dialog.open && !menu.busy && !menu.sheet && !menu.keeping && !menu.root.hidden && !door!.inside && !menu.waiting() && !writing(), reload: () => location.reload(),
  });
  // The menu asks for it each time that it opens, and a page may be left open for days.
  setInterval(() => { renewal.heard(menu.session.info?.version); renewal.tick(!!match && !connection?.over); }, RENEW_MS); document.addEventListener('visibilitychange', () => { if (!document.hidden && !match) void renewal.look(); });
  menu.session.room = /^\/r\/(\w+)$/.exec(location.pathname)?.[1]?.toUpperCase() ?? null;
  menu.session.friends = /^\/f\/(\w+)$/.exec(location.pathname)?.[1]?.toUpperCase() ?? null;
  // The website links to the form for suggestions. Closing it should not leave them at an address that opens it again.
  if (location.pathname === '/suggest') { menu.askForIdeas(true); history.replaceState(history.state, '', '/'); }

  // What closes is what Escape would close, wherever they are. It is not a key that anybody has pressed, so it does not change how the game is played.
  const back = new Back(history, () => location.pathname, () => !!match || (dialog.open ? dialog.leavable : door!.inside || (!menu.root.hidden && !!menu.sheet)), () => { (document.activeElement as HTMLElement | null)?.blur(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); });
  addEventListener('popstate', () => back.gone()); setInterval(() => back.tick(), BACK_MS); for (const k of ['pointerup', 'keydown'] as const) addEventListener(k, (e) => { if (e.isTrusted) back.touch(); });

  /** The match or the friends that are chosen go in the address, so that opening the page again leads to the same ones. */
  function address() { const { room: chosen, friends } = menu.session; history.replaceState(history.state, '', chosen ? `/r/${chosen}` : friends ? `/f/${friends}` : '/'); }
  /** Keeps an invitation, or forgets the one there was. */
  function befriend(code: string | null) { if (menu.session.friends !== code) menu.session.mates = []; menu.session.friends = code; address(); }
  async function invite() {
    menu.working(true); let code = menu.session.friends;
    // The one from before may not be good any more.
    if (code) { const r = await api.friends(code); if (!r.ok && r.error === 'not_found') code = null; }
    if (!code) { const r = await api.invite(); if (!r.ok) { menu.working(false); menu.say(t().error[r.error]); return; } befriend((code = r.value.code)); }
    menu.working(false); dialog.friends(code, () => menu.look(), () => { dialog.close(); menu.depart(); });
  }

  async function play(code: string | null) {
    dialog.close();
    if (blind) { menu.working(false); dialog.message(t().noGraphics, t().noGraphicsText, t().close); return; }
    menu.working(true); room = code; wore = false;
    if (!view) { waiting = () => void play(code); if (lost) location.reload(); return; }
    // The session may have ended with the page open, overnight for example. It is better to say so than to let someone play as a guest without knowing it.
    if (menu.session.profile) {
      const me = await api.me();
      if (me.ok && !me.value) { menu.signedOut(); if (match) toMenu(); menu.show(t().error.signed_out); return; }
      // What is known here may be from before the last match. It is better to stop than to start with another weapon without a word.
      const problem = me.ok && me.value ? menu.refresh(me.value) : null; if (problem) { if (match) toMenu(); menu.working(false); menu.say(problem); return; }
    }
    const friends = code || menu.mode !== 'king' ? null : menu.session.friends; greeting = !!friends; connect(code, { name: settings.name, look: settings.look, weapon: menu.basic.weapon, skin: menu.basic.skin, abilities: settings.abilities, entry: menu.mode === 'king' ? menu.entry : 0, mode: menu.mode, ...(menu.stored ? { stored: menu.stored.id } : {}), ...(menu.found ? { storedAbility: menu.found.id } : {}), ...(menu.armor ? { storedArmor: menu.armor.id } : {}), supplies: menu.supplies, ...(friends ? { friends } : {}) });
  }
  function connect(code: string | null, options: JoinOptions, resume?: string) {
    watching = false; clearTimeout(search); connection?.leave(); returning = resume !== undefined; connection = new Connection(code, options, {
      message: (m) => receive(m),
      // Closing a session ends its match as if the bit had been deleted, and says why afterwards.
      status: (s, error) => { if (s === 'reconnecting' && !match) { toMenu(t().error.offline); return; } if (s === 'playing' && asked) { asked = false; dialog.close(); } if (error === 'no_team' || error === 'team_full') befriend(null); /* With the final screen in front it does not matter any more, but whoever is watching would be left looking at a picture that does not move. */ if (s === 'closed' && (!connection?.over || watching || error === 'kicked')) toMenu(t().error[error ?? 'offline']); },
    }, resume);
  }
  /** Back to the bit that is still on the island. It goes in with nothing else: all that it has is there. */
  function goBack(code: string | null) {
    dialog.close(); menu.working(true); if (!view) { waiting = () => goBack(code); if (lost) location.reload(); return; }
    room = code; wore = false; connect(code, { name: settings.name, look: settings.look, weapon: menu.basic.weapon, skin: menu.basic.skin, abilities: settings.abilities, entry: 0 }, keptToken() ?? '');
  }
  /** From the menu: whether a bit of theirs was left on the island, by a cut or by closing the page, or how it ended without them. */
  async function seek(opened = false, times = TIMES): Promise<void> {
    clearTimeout(search); const later = (ms: number) => { search = setTimeout(() => void seek(false, times), ms); }; if (match || connection) return; if (dialog.open) { later(LOOK_AGAIN_MS); return; }
    const token = keptToken(), r = await api.away(token); if (match || connection) return; if (!r.ok) { if (r.error === 'offline' && (token || !opened)) later(LOOK_AGAIN_MS); return; }
    const { bit, end, busy } = r.value; if (!bit && !end && times-- > 0) { later(NOTICED_MS); return; } if (!bit && !end && (busy || !token)) { keepToken(null); return; }
    await menu.load(); if (match || connection || dialog.open) { later(LOOK_AGAIN_MS); return; }
    // A guest left something halfway, and so long ago that the server does not remember it.
    if (!bit && !end) { keepToken(null); if (!menu.session.profile) dialog.message(t().cut.over, fill(t().cut.expired, { n: CLAIM_MINUTES }), t().close); return; }
    if (bit) offerReturn(dialog, bit.seconds, () => goBack(r.value.room), () => void seek()); else { room = r.value.room; isPrivate = room !== null; ended(end!); }
  }
  function heard(e: Parameters<Match['onFx']>[0]) {
    const me = match?.scene.bits.find((b) => b.id === match!.followed); if (me) audio.play(e, Math.hypot(e.x - me.x, e.y - me.y), clamp((e.x - me.x) / 700, -1, 1));
  }
  function receive(m: ServerMessage) {
    // Only the server knows what a new life has taken: this page may be going back to one that had already started.
    if ((m.t === 'welcome' || m.t === 'resume') && m.took) menu.spent(m.took);
    if ((m.t === 'welcome' && m.guest) || (m.t === 'resume' && !menu.session.profile)) keepToken(m.resume);
    if (m.t === 'resume') wore = menu.taken(isPrivate, m.wears ?? null);
    if (m.t === 'lobby') {
      // What there was before is over: behind the waiting room goes what there is behind the menu.
      if (match) { match = null; hud.stop(); input.enabled = false; thumbs.release(); audio.music('menu'); }
      menu.hide(); dialog.lobby(m, { start: () => connection?.start(), leave: () => toMenu() }); return;
    }
    if (m.t === 'welcome') {
      renewal.forget(); dialog.close(); menu.mode = m.mode;
      // The session may have ended in another tab: the server knows better.
      if (m.guest) menu.signedOut();
      const resumed = (): [string, number] => (!returning ? ['', 0] : m.back ? [t().cut.back, 2] : [t().cut.another, 6]), back = !!match, together = !!match?.friends.length; isPrivate = m.private; const risky = menu.taken(isPrivate, m.wears ?? null); if (!back || risky) wore = risky;
      match = new Match(m.id, true); attract = null; tokens = null; match.onFx = heard; debt = 0; toppled = null; audio.music('match'); if (back) { if (together && !m.friends) { befriend(null); hud.say(t().error.team_full, 5); } else hud.say(...resumed()); returning = true; return; } menu.hide(); door?.close(); if (!settings.played) { settings.played = true; saveSettings(settings); } hud.start(); if (returning) hud.say(...resumed()); else if (m.mode === 'elimination' && !m.back) hud.say(t().round.begins, 7); else hud.say(greeting && !m.friends ? t().otherMatch : m.back ? t().cut.back : t().notice.welcome, 5); returning = true; if (m.friends) befriend(m.friends); else greeting = false; input.enabled = true; input.release(); thumbs.release();
    }
    if (m.t === 's') {
      match?.receive(m, performance.now() / 1000);
      if (greeting && match?.friends.length) { greeting = false; hud.say(fill(t().together, { names: list(match.friends.map((f) => f[1])) }), 6); }
    }
    if (m.t === 'notice' && m.code === 'round_winner' && match) { match.over = true; match.champion = String(m.p?.name ?? ''); }
    if (m.t === 'notice') { const first = match?.top[0]; if (m.code === 'you_deleted' && first && first[2] >= LEAD && first[1] === m.p?.name && first[0] !== match!.id) { toppled = first[1]; hud.say(fill(t().toppled, { name: toppled }), 5); } else hud.notice(m); const s = NOTICE_SOUNDS[m.code]; if (s) audio.ui(s); }
    if (m.t === 'updating') renewal.announce(m.seconds);
    if (m.t === 'end') ended(m);
  }
  function ended(m: Extract<ServerMessage, { t: 'end' }>) {
    audio.ui(m.how === 'uploaded' ? 'upload' : 'deleted'); tokens = null;
    // Until the server knows that it has arrived, it would tell it again.
    const heard = connection?.send({ t: 'seen' }); if (m.away || !heard) void api.awaySeen(keptToken()); keepToken(null);
    if (m.expired) { dialog.message(t().cut.over, fill(t().cut.expired, { n: CLAIM_MINUTES }), t().close); return; }
    hud.over(); if (m.how === 'uploaded' && !m.cut && !settings.home) { settings.home = true; saveSettings(settings); }
    hud.close(); input.release(); thumbs.release(); const earlier = menu.waiting(), { profile } = menu.session; /* What was read after opening the page already counts. */ if (match || !profile) menu.received(m);
    // What was brought in went with it. Bringing as much again is for them to say, not for the button to do.
    if (m.how === 'deleted' && settings.entry && !m.of) menu.setEntry(0); const fresh = profile ? api.me().then((r) => { if (r.ok && r.value && menu.session.profile) menu.refresh(r.value); }) : null;
    const show = () => dialog.ended(m, {
      studio, look: settings.look, menu: () => toMenu(), again: () => { if (m.of) { rejoin(); return; } dialog.close(); hud.start(); if (!connection?.alive) { void play(room); return; } connection.send({ t: 'again', entry: menu.entry, look: settings.look, supplies: menu.supplies, stored: menu.stored?.id ?? null, storedAbility: menu.found?.id ?? null, storedArmor: menu.armor?.id ?? null }); },
      watch: m.of && m.place !== 1 && !m.cut && !m.away && match ? () => { watching = true; dialog.close(); } : null,
      entry: profile && !m.of ? () => ({ value: menu.entry, options: menu.entryOptions(), pick: (n) => menu.setEntry(n) }) : null, packing: () => menu.packing(), pack: (on) => menu.pack(on), offers: () => menu.offers(), outfit: () => (isPrivate ? null : menu.again()), wore,
      isPrivate, guest: !profile, earlier, ahead: () => door?.ahead() ?? null, saved: () => menu.session.profile?.tokens ?? null, fresh, done: () => menu.done, wear: (id) => menu.putOn(id), worn: () => settings.look, toppled, updating: renewal.coming, opened: menu.opened, toPlot: () => { toMenu(); void home(); }, keep: () => { toMenu(); menu.keep(); },
    });
    if (!match) { show(); dialog.leaves(() => toMenu()); } else if (m.how === 'uploaded') show(); else dialog.later(LAST_LOOK_MS, show);
  }
  /** Another elimination. It is another match, with its own waiting room: nobody comes back to the one where they have been deleted. */
  function rejoin() { watching = false; menu.playing('elimination'); void play(room); }
  function toMenu(error = '') {
    watching = false; const left = !!connection?.cut && !connection.over; if (!left) keepToken(null); connection?.leave(); connection = null; match = null; cut.update(null); input.enabled = false; thumbs.release(); hud.stop(); dialog.close(); audio.music('menu');
    // Without a network it is still a good one.
    if (error && error !== t().error.offline && menu.session.room) { menu.session.room = null; address(); }
    menu.show(error); void seek(false, left ? TIMES : 0);
  }
  async function createRoom() {
    dialog.close(); menu.working(true); const r = await api.createRoom(settings.bots, making); menu.working(false);
    // Whoever closes the window without going in would lose the match that they have just created: it goes back to it.
    const show = (code: string) => dialog.room(code, () => { dialog.close(); menu.session.room = code; address(); menu.depart(() => show(code), making); }, () => { dialog.close(); menu.session.room = null; address(); menu.render(); });
    if (r.ok) show(r.value.code); else menu.show(t().error[r.error]);
  }

  /** With the code of somebody else. What one can take depends on how it is played. */
  async function enter(code: string) {
    menu.working(true); const r = await api.room(code); menu.working(false); if (!r.ok) { const gone = r.error === 'not_found'; if (gone) { menu.session.room = null; address(); } menu.say(t().error[gone ? 'no_room' : r.error]); return; }
    menu.session.room = code; address(); menu.depart(null, r.value.mode);
  }

  const resize = () => { const w = stage.clientWidth, height = stage.clientHeight; view?.resize(w, height); overlay.resize(w, height); thumbs.release(); };
  new ResizeObserver(resize).observe(stage); resize();

  /** What is pressed right now, by whoever plays in the picture that `screen` draws. */
  const controls = (live: Match, screen: Screen, step: number): Controls => {
    const bit = live.scene.bits.find((b) => b.me), keys = input.read((x, y) => { const [gx, gy] = screen.ground(x, y); return bit ? Math.atan2(gy - bit.y, gx - bit.x) : 0; }), touch = hands.fingers ? thumbs.read(live, screen, step) : null;
    // A keyboard next to the screen can walk for a thumb.
    return touch ? { ...(touch.mx || touch.my ? touch : { ...touch, mx: keys.mx, my: keys.my }), fire: touch.fire || keys.fire, press: touch.press | keys.press } : keys;
  };
  function frame(ms: number) {
    if (!view) return;
    requestAnimationFrame(frame);
    const now = ms / 1000, dt = Math.min(0.1, Math.max(0.001, now - last)), step = 1 / TICK_RATE; last = now;
    if (!match && door?.draw(now, dt)) { if (!door.inside) menu.animate(now); return; }
    const range = match ? null : door?.range ?? null; if (!match && !range && view.ready) attract ??= new Attract(settings.look);
    // In the firing range everything is in this page, and waits until it can be drawn.
    const live = match ?? range?.shots.match ?? null, m = live ?? attract?.match ?? (nobody ??= new Match(-1, false)); let focus: Focus | null = null;
    if (live && (match || view.ready)) {
      debt = Math.min(debt + dt, step * 8);
      for (; debt >= step; debt -= step) {
        const free = range ? !range.playing : dialog.open || !!connection?.over || !!connection?.cut;
        const c = controls(live, view, step), mine = free ? { ...c, mx: 0, my: 0, fire: false, press: 0 } : c;
        if (range) range.tick(mine); else { const out = match!.tick(mine); if (out) connection?.send(out); }
      }
      // Another round may have taken its place.
      if (range) range.shots.match.update(range.shots.time + debt, dt, debt / step); else live.update(performance.now() / 1000, dt, debt / step);
    } else if (!range) attract?.update(dt);
    const star = m.scene.bits.find((b) => b.id === m.followed);
    if (star) focus = { x: star.x, y: star.y, a: star.a, ride: star.ride ? Math.hypot(star.vx, star.vy) / 470 : 0, ...(match ? { far: !!star.line, show: match.threat, huge: match.nearMega } : {}) };
    // There the picture stays still, so that every target is always in it.
    if (range) focus = { x: RANGE.x, y: RANGE.y, a: 0, ride: 0 };
    const wide = stage.clientWidth > 860;
    view.draw(m.scene, focus, m.day, { tilt: settings.camera === 'low' ? 42 : 60, shake: settings.shake ? m.shake : 0, kick: settings.shake, aside: live || !wide ? 0 : 0.14, lookAhead: !!match }, now, dt);
    if (match?.me) { if (tokens !== null && match.me.tokens > tokens) audio.ui('coin'); tokens = match.me.tokens; }
    if (match) hud.update(match, view, dt, input.firing || thumbs.firing); else if (range) range.animate(); else menu.animate(now);
    round.update(match, performance.now() / 1000, watching && !dialog.open);
    sign.update(match && !connection?.cut && !connection?.over && !dialog.open ? renewal.left : null, isPrivate);
    cut.update(match && connection?.cut && !connection.over && !dialog.open ? connection.waits : null);
    const guide = thumbs.draw(hands.fingers && (range ? range.playing : !!match?.me && !dialog.open && !connection?.over));
    overlay.draw(m, view, { names: range ? range.bars : settings.names && (!!match || !menu.sheet), signs: !range && (!!match || !menu.sheet), places: match ? hud.covered : null, hint: match && !dialog.open ? hud.hint(match) : null, button: hands.fingers, guide, still: !settings.shake });
    range?.paint(labels.getContext('2d')!, view);
  }
  // The default sample is a space, shared by two font files. Names with extra letters load the other one when needed.
  void document.fonts.load('20px "Titan One"', 'A'); menu.show(); void seek(true);
  world.then(({ GameView }) => requestAnimationFrame(() => {
    // Loading it, starting it and the first frame go apart, so that the page can answer in between.
    try { view = new GameView(picture, 2720, 5000); } catch (e) { console.error(e); blind = true; void play(null); return; }
    view.onAdapt = (level) => { settings.level = level; saveSettings(settings); }; view.setQuality(settings.quality, settings.level); resize(); requestAnimationFrame(frame); waiting?.();
  }), (e: unknown) => { console.error(e); lost = true; menu.show(t().error.offline); });
}

try { start(); } catch (e) { failed(e); }
