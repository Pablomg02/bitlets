/**
 * What the rest of the page knows about the plot: when it is behind the menu, when somebody is in it and when it has to go. Nothing of it stays while a match goes on. This part is small and is always
 * here; the picture and what one builds with come later, with `index.ts`.
 */
import { ERRANDS, NO_WAVES, cityName, yardPlan, uncollected, type Step } from '@bitlets/shared';
import type { Audio } from '../audio/index.ts';
import { dayOf, fill, number, t } from '../i18n/index.ts';
import { api, type ApiError, type Profile } from '../net/api.ts';
import type { GameView } from '../render/view.ts';
import type { Frame } from './camera.ts';
import { LIGHT, MOMENTS, hourOf, lightAt, momentOf, type Moment } from './clock.ts';
import { goalOf, type Plan } from './goals.ts';
import type { Notes } from './notes.ts';
import { PlotStore } from './store.ts';
import { built, trial } from './trial.ts';
import type { CityPage, CityWorld, RangePage } from '../city/index.ts';
import { Lodging, type Trouble } from '../city/lodging.ts';
import type { Lived, Self } from '../city/people.ts';
import type { PlotPage } from './page.ts';
import type { Hands, WavesPage } from './waves-page.ts';
import type { Owner, PlotWorld } from './world.ts';

type Lib = typeof import('./index.ts');
export interface House {
  stage: HTMLElement; audio: Audio; view(): GameView | null; profile(): Profile | null; take(p: Profile): void; owner(): Omit<Owner, 'tokens'>;
  /** The menu has to be written again, because there is something new to say. */
  news(): void; /** Goes back to the menu, with what has gone wrong if anything has. */ menu(error?: string): void; signUp(): void; play(): void; /** Opens what they can take to a match. */ armory(): void; /** Whether the menu has opened that for them yet. */ opened(step: Step): boolean; /** What they have marked as their goal. */ plan(): Plan | null; setPlan(p: Plan | null): void; /** Asks the server again how the account is. */ refresh(): void;
  /** What this browser remembers about the plot, and that it has changed. */ notes(): Notes; noted(): void; /** Whether they have been in the city, and that they have. */ strolled(): boolean; stroll(): void; /** The keys, the mouse and the thumbs, for a bit that is not in a match: in the firing range and defending the plot. */ hands: Hands;
}
/** What comes next in their plot: how much they have of what it takes. `can` when it is enough. */
export interface Ahead { text: string; have: number; total: number; can: boolean }
/** Milliseconds of each frame that go into building it, behind the menu and when somebody is waiting for it. */
const BUILDING = 4, HURRY = 12;
/** Milliseconds between two looks at who is in the city, or until it is known if it is not. Somebody who comes back to the page, or wants to know who sees them, does not wait: for them it only has to be so new. */
const NEWS = 60_000, SOON = 10_000, FRESH = 5000;
/** Seconds that the island takes to leave its place to the plot. */
const FADE = 0.3;
/** Seconds between attempts to bring in the plot behind the menu if the network is down. Opening it by hand never waits. */
const RETRY = 5, LONGEST_RETRY = 60;

/** The city that is on the page. `lives` is whether it is where they live, or one with bots only. */
interface Town { page: CityPage; world: CityWorld; lib: typeof import('../city/index.ts'); city: Lived; lives: boolean; guest: boolean; self: Self }

export class Door {
  private retryAt = 0; private pause = RETRY;
  private house: House; private mine: PlotStore; private pretend: PlotStore | null = null; private last: Profile | null = null; private lib: Lib | null = null; private fetching: Promise<Lib> | null = null;
  private world: PlotWorld | null = null; private of: PlotStore | null = null; private page: PlotPage | null = null; private behind = false; private fading = 0; private worn = ''; private opening = 0; /** The light that they have chosen, until the page is closed. */ private light: Moment | null = null;
  /** The city, while somebody is in it, and what is known of it. */
  private town: Town | null = null; private lodging: Lodging; private looked = 0; private looking = false;
  /** The firing range, while somebody is in it. The page draws it as a match. */
  range: RangePage | null = null;
  /** A round against the waves, while somebody defends their plot. */
  private siege: WavesPage | null = null;
  /** Whether what is pressed moves somebody in one of these. */
  get playing() { return !!this.range?.playing || !!this.siege?.playing; }
  /** They have asked to live in the city, and nothing has said that they do. */
  private hoping = false; /** Whether a guest has been told that what they build is not kept. */ private warned = false;
  constructor(house: House) { this.house = house; this.mine = new PlotStore({ load: api.plot, build: api.build, errand: api.errand, bench: api.bench }, { tokens: () => house.profile()?.tokens ?? 0, take: (p) => this.take(p) });
    this.lodging = new Lodging({ city: api.city, moveIn: api.moveIn, show: api.showInCity }, () => house.profile()?.name ?? ''); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.watch(FRESH); });
    this.mine.onChange = (e) => this.changed(this.mine, e); }
  /** The server says how the account is now, which may be another one. */
  private take(p: Profile) { const other = p.created !== this.last?.created; if (!other) this.last = p; this.house.take(p); if (other) this.account(p); }
  /** Whether somebody is in it. */
  get inside() { return !!this.page || !!this.siege || !!this.town || !!this.range; }

  /** The account may be another one, or have something new. */
  account(p: Profile | null) {
    if (p?.created !== this.last?.created) { this.mine.forget(); this.lodging.forget(); this.hoping = false; if (this.of === this.mine || this.town || this.range) { const was = this.inside; this.close(); if (was) this.house.menu(p ? t().plot.otherAccount : t().error.signed_out); } }
    if (p && p !== this.last) { this.last = p; void this.mine.load(); } else this.last = p; this.dress();
  }
  private get owner(): Owner { return { ...this.house.owner(), tokens: this.of?.tokens ?? 0 }; }
  /** Its owner may look different, or have other things to show. */
  private dress() { const { world, of } = this; if (!world || !of?.plot) return; const o = this.owner, worn = JSON.stringify(o); if (worn === this.worn) return; this.worn = worn; world.update(of.plot, o); }
  private changed(s: PlotStore, error: ApiError | null) { if (s === this.of && s.plot) { this.world?.update(s.plot); if (!this.siege) this.world?.breaks((s.waves ?? NO_WAVES).broken); this.dress(); this.page?.changed(error); } if (error && s === this.mine) this.house.refresh(); if (!this.inside) this.house.news(); }

  /** What comes next, or null if there is nothing or it is not known yet. */
  ahead(): Ahead | null {
    const x = t().plot, { plot, tokens } = this.mine, g = this.house.profile() && plot ? goalOf(plot, tokens, this.house.plan(), this.mine.time) : null; if (!g) return null; const name = g.what === 'house' ? x.nextHouse : x.what[g.what], can = g.price <= tokens && g.why !== 'back';
    return { text: g.why === 'back' ? fill(x.week.backShort, { name, date: dayOf(g.back ?? 0) }) : can && g.why === 'space' ? fill(x.space, { name: g.what in x.one ? x.one[g.what as keyof typeof x.one] : name }) : can ? fill(x.canHave, { name }) : fill(x.saving, { name, n: number(tokens), total: number(g.price) }), have: tokens, total: g.price, can };
  }
  /** What the button of the menu says: what the house has for them, or what comes next, unless there is another goal. */
  line(other: boolean): { text: string; /** Something is waiting for them. */ ready: boolean; ahead: Ahead | null } { const x = t().plot, { errands } = this.mine, done = this.house.profile() && errands && uncollected(errands), ahead = other ? null : this.ahead(); if (done) return { text: fill(x.errands.waits, { name: x.what[ERRANDS[done].gives] }), ready: true, ahead: null }; return { text: !this.house.profile() ? x.lookIn : ahead ? ahead.text : x.enter, ready: false, ahead }; }
  /** Whether a dot of the window is on something of the plot that is behind the menu. */
  hit(x: number, y: number) { return this.behind && !this.inside && !!this.world?.under(x, y); }
  private get moment(): Moment { return this.light ?? momentOf(lightAt(hourOf(new Date()))); }

  private fetch() {
    return (this.fetching ??= import('./index.ts').then((l) => (this.lib = l)).catch((e: unknown) => {
      this.fetching = null; this.retryAt = performance.now() / 1000 + this.pause; this.pause = Math.min(LONGEST_RETRY, this.pause * 2); throw e;
    }));
  }
  /** The plot of whoever is here, once it is known. Without an account there is one to try. */
  private async whose(): Promise<PlotStore | ApiError> {
    const guest = !this.house.profile(); if (guest && !this.pretend) { const { keeper, purse } = trial(), s = (this.pretend = new PlotStore(keeper, purse)); s.onChange = (e) => this.changed(s, e); } const store = guest ? this.pretend! : this.mine;
    try { await this.fetch(); } catch (e) { console.error(e); return 'offline'; } if (!store.plot) { const e = await store.load(); if (e) return e; } return store;
  }
  /** Goes in. */
  async enter(): Promise<ApiError | null> {
    const turn = ++this.opening, store = await this.whose(); if (typeof store === 'string') return store; if (turn !== this.opening || this.page || !store.plot || !this.house.view()) return null; const guest = store !== this.mine;
    this.show(store); while (this.world && !this.world.prepare(HURRY)) await new Promise(requestAnimationFrame); if (turn !== this.opening || !this.world) return null; const { world } = this, view = this.house.view()!; this.endCity(); this.endRange(); this.endSiege(); this.house.stage.classList.add('at-home'); this.behind = false; this.fading = 0; this.house.stage.classList.remove('changing');
    this.page = new this.lib!.PlotPage({ world, store, audio: this.house.audio, trial: guest, act: { leave: () => this.leave(), signUp: () => { this.leave(); this.house.signUp(); }, play: () => { this.leave(); this.house.play(); }, armory: () => { this.leave(); this.house.armory(); }, guns: () => (this.house.profile()?.stored ?? []).map(({ id, weapon, skin, trait, until }) => ({ id, weapon, skin, ...(trait ? { trait } : {}), safe: until > store.time })), opened: (step) => this.house.opened(step), plan: () => this.house.plan(), setPlan: (q) => this.house.setPlan(q), notes: () => this.house.notes(), noted: () => this.house.noted(), moment: () => this.moment, turnSky: () => { world.sky = this.turnSky(); }, city: () => this.toCity(), defend: (counts) => this.defend(counts), loses: () => this.loses(guest), photograph: (wanted) => world.photograph(view.renderer, wanted) } }); this.house.stage.append(this.page.root); this.page.begin(); return null;
  }
  /* ---------- The waves ---------- */
  /** To defend the plot. A round that counts is played with what the server says that there is, and one to practise, with everything whole. It stays in the plot if it cannot start, and says why. */
  private async defend(counts: boolean): Promise<ApiError | null> {
    const turn = ++this.opening, { of: store, world, lib } = this, view = this.house.view(); if (!store?.plot || !world || !lib || !view) return null; const whose = this.house.profile()?.name ?? '', real = counts && store === this.mine, { look, skin, weapon } = this.house.owner(), ours = { look, ...(weapon === 'pistol' ? { skin } : {}) };
    // What has just been built has to be there.
    if (real && store.busy) return 'slow_down'; const r = real ? await api.startWaves(whose) : null; if (r && !r.ok) return r.error; if (turn !== this.opening || this.world !== world || !store.plot) return null;
    const best = store.waves?.best ?? 0, round = r ? r.value : { seed: Math.floor(Math.random() * 2 ** 31), plan: yardPlan(store.plot), broken: [] }; this.page?.end(); this.page = null; this.endSiege();
    this.siege = new lib.WavesPage({
      world, audio: this.house.audio, hands: this.house.hands, counts: real, round: { seed: round.seed, plan: round.plan, broken: round.broken, ...ours }, act: {
        home: () => void this.fromSiege(), again: () => void this.defend(counts).then((e) => { if (e) void this.fromSiege(e); }),
        send: async (tape) => { const a = await api.endWaves(r?.ok ? r.value.id : '', tape, whose); if (!a.ok) return a; store.hear(a.value); return { ok: true, value: { held: a.value.held, given: a.value.given, best } }; },
      },
    });
    this.house.stage.append(this.siege.root); this.siege.begin(); return null;
  }
  private async fromSiege(error?: ApiError) { const e = (await this.enter()) ?? error; if (e) this.page?.tell(e); }
  private endSiege() { if (!this.siege) return; this.siege.end(); this.siege = null; this.world?.breaks((this.of?.waves ?? NO_WAVES).broken); }

  private turnSky() { this.light = MOMENTS[(MOMENTS.indexOf(this.moment) + 1) % MOMENTS.length]!; return LIGHT[this.light]; }

  /** Whether a guest who leaves would lose what they have built, and has not been told. */
  private loses(guest: boolean) { if (!guest || this.warned || !built(this.pretend?.plot ?? null)) return false; return (this.warned = true); }

  /* ---------- The city ---------- */
  /** Goes to the city. Whoever does not live in one sees a city with bots around their plot, and nobody sees them. */
  async toCity(): Promise<ApiError | null> {
    const turn = ++this.opening, store = await this.whose(); if (typeof store === 'string') return store; if (turn !== this.opening) return null; const guest = store !== this.mine;
    if (!guest) { const e = await this.trying(() => this.lodging.look(NEWS)); if (e === 'other_account') { this.house.menu(t().plot.otherAccount); return null; } if (turn !== this.opening) return null; if (e) return e === 'unknown' ? 'offline' : e; }
    return this.arrive(turn, store);
  }
  /** Does something that says whose page this is. If it is no longer so, finds out who it is: the same person with another name tries again, and for anybody else the page starts over. */
  private async trying(what: () => Promise<Trouble | null>): Promise<Trouble | null> {
    const e = await what(); if (e === 'signed_out') { this.house.refresh(); return e; } if (e !== 'other_account') return e; const me = await api.me(); if (!me.ok) return 'unknown'; if (!me.value) { this.house.refresh(); return 'signed_out'; }
    const same = me.value.created === this.last?.created; this.take(me.value); return same ? what() : e;
  }
  /** Builds a city and goes in once its street can be seen. Until then, one stays where one was. With `from`, it is because something has changed there, and if they have left meanwhile it is not needed. */
  private async arrive(turn: number, store: PlotStore, from?: Town): Promise<ApiError | null> {
    let lib: typeof import('../city/index.ts'); try { lib = await import('../city/index.ts'); } catch (e) { console.error(e); return 'offline'; } const view = this.house.view(), gone = () => turn !== this.opening || (!!from && this.town !== from); if (gone() || !store.plot || !view) return null;
    const guest = store !== this.mine, { state } = this.lodging, lives = !guest && lib.isLived(state), city = !guest && lib.isLived(state) ? state : lib.pretend(state?.now), self: Self = { name: this.house.profile()?.name ?? '', look: this.house.owner().look, plot: store.plot }, { clientWidth: width, clientHeight: height } = this.house.stage, { seat } = city, world = new lib.CityWorld(lib.homesOf(city, self), seat, { width, height, x: 0, y: 50, w: width, h: Math.max(90, height - 160) }, view.shadows);
    world.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; world.sky = this.light && LIGHT[this.light]; /* The last piece and the first picture go in different frames. */ for (let ready = false; !ready; ) { ready = !world.warm(view.renderer) && world.prepare(HURRY); await new Promise(requestAnimationFrame); if (gone()) { world.dispose(); return null; } }
    this.page?.end(); this.page = null; this.endCity(); this.endRange(); this.behind = false; this.fading = 0; this.house.stage.classList.remove('changing'); this.house.stage.classList.add('at-home'); const arrived = lives && this.hoping; if (lives) this.hoping = false;
    const page = new lib.CityPage({ world, name: lives ? cityName(city.city) : t().city.some, audio: this.house.audio, seat, who: lives ? 'neighbour' : guest ? 'guest' : 'visitor', first: !this.house.strolled(), arrived, act: { home: () => void this.enter(), range: () => void this.toRange(), leave: () => this.leave(), signUp: () => { this.leave(); this.house.signUp(); }, moment: () => this.moment, turnSky: () => { world.sky = this.turnSky(); }, settle: () => this.moveIn(store), shown: () => this.lodging.state?.shown ?? null, barred: () => !!this.lodging.state?.barred, report: async (seat, name) => { const r = await api.reportPlot(seat, name, this.house.profile()?.name ?? ''); return r.ok ? null : r.error; }, show: (on) => this.trying(() => this.lodging.show(on)), look: () => this.trying(() => this.lodging.look(FRESH)), loses: () => this.loses(guest) } });
    this.town = { page, world, lib, city, lives, guest, self }; this.looked = Date.now(); this.house.stroll(); this.house.stage.append(page.root); page.begin(); return null;
  }
  /** To the firing range, from the city. What was known of who is signed in is what it goes by: the server looks at it again with each round. */
  private async toRange(): Promise<void> {
    const turn = ++this.opening; let lib: typeof import('../city/index.ts'); try { lib = await import('../city/index.ts'); } catch (e) { console.error(e); return; } const view = this.house.view(); if (turn !== this.opening || !this.town || !view) return;
    const name = this.house.profile()?.name ?? null, whose = name ?? ''; this.endCity(); this.house.stage.classList.remove('at-home');
    // While it is being drawn, each frame does a part of what is missing.
    const ready = async () => { while (!view.ready && this.range) await new Promise(requestAnimationFrame); }, range = (this.range = new lib.RangePage({ audio: this.house.audio, name, act: { city: () => void this.fromRange(), signUp: () => { this.leave(); this.house.signUp(); }, look: () => this.house.owner().look, hands: (on) => this.house.hands.on(on), ready, board: async () => { const r = await api.range(); return r.ok && r.value.name !== whose ? { ok: false, error: 'other_account' } : r; }, start: () => api.startRound(whose), send: (round, tape) => api.sendRound(round, tape, whose) } }));
    this.house.stage.append(range.root); range.begin();
  }
  private async fromRange() { const e = await this.toCity(); if (e && this.range) { this.leave(); this.house.menu(t().error[e]); } }
  private endRange() { this.range?.end(); this.range = null; }
  private async moveIn(store: PlotStore): Promise<Trouble | null> { const turn = ++this.opening; this.hoping = true; const e = await this.trying(() => this.lodging.moveIn()); if (e && e !== 'unknown') this.hoping = false; return e || turn !== this.opening ? e : this.arrive(turn, store); }
  /** Looks at who is there now, if it is long enough since the last time. */
  private watch(age = NEWS) {
    const { town } = this; if (!town || this.looking || Date.now() - this.looked < (town.guest || this.lodging.state ? age : Math.min(age, SOON))) return; this.looked = Date.now(); if (town.guest) { this.renew(town, town.lib.pretend()); return; }
    this.looking = true; void this.trying(() => this.lodging.look(FRESH)).then(() => { this.looking = false; if (this.town === town) this.compare(town); });
  }
  /** Changes in the page only what is not as the server says. */
  private compare(town: Town) {
    const { state } = this.lodging, { isLived, pretend } = town.lib; town.page.told(); if (!state) return; const lives = isLived(state); if (lives !== town.lives || (lives && (state.city !== town.city.city || state.seat !== town.city.seat))) { void this.arrive(this.opening, this.mine, town); return; }
    this.renew(town, lives ? state : pretend(state.now));
  }
  private renew(town: Town, city: Lived) { town.city = city; town.world.renew((seat) => town.lib.homeOf(city, town.self, seat)); }
  private endCity() { if (!this.town) return; this.town.page.end(); this.town.world.dispose(); this.town = null; }

  private show(store: PlotStore) { if (this.world && this.of === store) return; this.drop(); this.of = store; const o = this.owner; this.worn = JSON.stringify(o); this.world = new this.lib!.PlotWorld(store.plot!, o, this.frame(), this.house.view()!.shadows); this.world.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.world.sky = this.light && LIGHT[this.light]; }
  private leave() {
    this.opening++; this.endCity(); this.endRange(); this.endSiege(); this.page?.end(); this.page = null; if (this.of !== this.mine) this.drop(); else this.behind = !!this.world; this.house.menu();
    // The menu has to be there to know what it leaves free.
    if (this.behind && this.world) { this.world.room = this.frame(); this.world.look(this.lib!.arrival(this.of!.plot!.house, this.world.room)); }
  }
  /** The menu has come back to its place, which may not be the one that it had when this was framed. */
  fit() { if (!this.behind || this.inside || !this.world || !this.of?.plot) return; this.world.frame = this.world.room = this.frame(); this.world.look(this.lib!.arrival(this.of.plot.house, this.world.room), true); }
  private drop() { this.world?.dispose(); this.world = null; this.of = null; this.behind = false; this.house.stage.classList.remove('at-home'); }
  /** A match starts: everything goes. */
  close() { this.opening++; this.endCity(); this.endRange(); this.endSiege(); this.page?.end(); this.page = null; this.drop(); this.fading = 0; this.house.stage.classList.remove('changing'); }

  /** What the menu leaves free: next to it or, on a phone that stands, above it. */
  private frame(): Frame {
    const { stage } = this.house, { clientWidth: width, clientHeight: height } = stage, of = (q: string) => stage.querySelector(q)?.getBoundingClientRect(), menu = of('.menu .start'), nav = of('.menu nav'), top = nav?.height ? nav.bottom : 40; if (!menu?.width) return { width, height, x: 0, y: top, w: width, h: height - top - 20 };
    return menu.right < width * 0.7 ? { width, height, x: menu.right, y: top, w: width - menu.right - 10, h: height - top - 16 } : { width, height, x: 0, y: top, w: width, h: Math.max(90, menu.top - top) };
  }
  /** Draws a frame of it. False when it is the turn of the island. */
  draw(now: number, dt: number): boolean {
    const view = this.house.view();
    if (!view || this.range) return false;
    if (this.town) {
      const { page, world } = this.town; this.watch(); const building = view.build(); page.animate(dt);
      const busy = world.busy; if (busy) world.prepare(BUILDING);
      view.adapt('city', now, building || busy); world.draw(view.renderer, now, dt, view.shadows); return true;
    }
    if (this.siege) {
      const building = view.build(); this.siege.animate(dt); view.adapt('plot', now, building); this.world!.draw(view.renderer, now, dt, view.shadows); this.siege.paint(); return true;
    }
    if (this.page) {
      const building = view.build(); this.page.animate(dt);
      view.adapt('plot', now, building); this.world!.draw(view.renderer, now, dt, view.shadows); return true;
    }
    if (!this.behind) {
      // The island goes first: it has to be ready for the match, and the page is quicker that way.
      if (!this.mine.plot || !this.house.profile() || !view.ready || !view.map) return false;
      if (!this.lib) { if (!this.fetching && now >= this.retryAt) void this.fetch().catch(() => {}); return false; }
      this.show(this.mine); if (!this.world!.prepare(BUILDING)) return false;
      if (this.fading === 0 && this.seen) { this.fading = now; this.house.stage.classList.add('changing'); } if (this.seen && now - this.fading < FADE) return false; this.behind = true; this.fading = 0; this.house.stage.classList.remove('changing'); this.house.stage.classList.add('at-home');
    }
    const { clientWidth: w, clientHeight: height } = this.house.stage, f = this.world!.frame; if (f.width !== w || f.height !== height) { this.world!.frame = this.world!.room = this.frame(); this.world!.look(this.lib!.arrival(this.of!.plot!.house, this.world!.room), true); }
    this.seen = false; view.adapt('plot', now, view.build()); this.world!.draw(view.renderer, now, dt, view.shadows); return true;
  }
  /** Whether the island is what they have been looking at. After a match, one goes straight home. */
  private seen = true;
}
