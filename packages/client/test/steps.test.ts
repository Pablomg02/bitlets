import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { key, memory, type Box } from './page.ts';
import { ALL_OPEN, ARMORY, BEFORE, CHALLENGES, DEFAULT_LOOK, ELIMINATION, MAX_ENTRY, OPENS, STEPS, noStock, noSupplies, suppliesPrice, type ServerMessage, type Supplies } from '@bitlets/shared';
import { en } from '../src/i18n/en.ts';
import type { Profile, ServerInfo } from '../src/net/api.ts';
import type { Install } from '../src/install/index.ts';
import type { Studio } from '../src/render/studio.ts';
const { Menu } = await import('../src/ui/menu.ts'), { loadSettings } = await import('../src/settings.ts'), { closest, livesAway } = await import('../src/ui/closest.ts'), { setLanguage, fill } = await import('../src/i18n/index.ts');
setLanguage('en');

const INFO = { name: 'Bitlets', signup: true, privateRooms: true, friends: true, suggestions: true, source: '', guide: 'https://example.org', players: 0, operator: '' } as ServerInfo;
const person = (o: Partial<Profile> = {}): Profile => ({ name: 'Ada', tokens: 0, look: { ...DEFAULT_LOOK }, rank: 3, created: 7, weapons: [], collection: ['pistol:stock', 'knife:stock'], bought: [], totals: {}, challenges: [], stored: [], storedAbilities: [], storedArmor: [], supplies: noStock(), armory: 0, twoFactor: false, backupLeft: 0, twoFactorEnds: null, notice: null, recovery: false, previousRecoveryUntil: null, nameChange: null, nameRemoved: null, progressReset: null, inRanking: true, league: null, ...o });
/** The window of modes asks who is there for as long as it is open, so they are all closed at the end. */
const menus: { hide(): void }[] = []; after(() => { for (const m of menus) m.hide(); });
/** The real menu, with a server that says this. */
async function open(who: Profile | null, info: Partial<ServerInfo> = {}, said: unknown[] = [], phone = false) {
  let profile = who; const asked: string[] = [], went: string[] = []; globalThis.fetch = (async (path: string) => { asked.push(path); const answer: unknown = path === '/api/config' ? { ...INFO, ...info } : path === '/api/me' ? structuredClone(profile) : path === '/api/modes' ? { king: { people: 4 }, elimination: { people: 0, waiting: 2, seconds: 9 } } : []; return { ok: path !== '/api/me/league', json: async () => answer }; }) as unknown as typeof fetch;
  const settings = loadSettings(), install = { possible: phone, get offered() { return phone && !settings.installTold; }, label: en.install.how, told: () => { settings.installTold = true; }, open: () => { went.push('install'); } } as unknown as Install, menu = new Menu(settings, { ready: false } as unknown as Studio, { install, play: () => void went.push('play'), createRoom: () => void went.push('create'), enter: (code) => { went.push(`enter ${code}`); menu.depart(null, 'king'); }, invite() {}, alone() {}, changed() {}, plot: () => void went.push('plot'), city: () => void went.push('city'), news() {}, plotLine: () => ({ text: 'x', ready: 0, ahead: null }), uncovered() {}, promoted: (r, done) => { said.push(r); done(false); } }), root = menu.root as unknown as Box;
  const all = (q: string) => root.querySelectorAll(q).filter((b) => { for (let p: Box | null = b; p; p = p.parentElement) if (p.hidden) return false; return true; }), page = { menu, settings, serve: (p: Profile) => { profile = p; }, asked, went, all, tabs: () => all('nav button').filter((b) => b.dataset.item?.startsWith('tab ')).map((b) => b.dataset.item!.slice(4)), count: () => all('button:not(.version), input, a').length, intro: () => all('.intro')[0]?.dataset.item?.slice(6) ?? null, left: () => all('.start')[0]!.text, get: (item: string) => all(`[data-item="${item}"]`)[0] ?? null, back: async () => { menu.show(); await new Promise((r) => setTimeout(r, 5)); } };
  menus.push(menu); await page.back(); return page;
}
const TABS = { armory: 'inventory', league: 'ranking', shop: 'shop' } as const;

test('the menu of a new account has five ways to go, and each upload adds something that says what it is, once', async () => {
  memory.clear(); const p = person(), page = await open(p); assert.deepEqual(page.tabs(), ['bit', 'options', 'account']); assert.equal(page.count(), 6, 'with playing, the plot and a friend'); assert.equal(page.intro(), null); assert.ok(page.left().includes(fill(en.steps.first, { what: en.steps.names.armory }))); assert.ok(!page.left().includes('#3'));
  for (const step of STEPS) {
    const i = OPENS[step] - 1; p.totals = { uploads: i + 1, matches: 9 }; if (i) p.league = { league: 0, last: null }; await page.back(); assert.equal(page.intro(), step); const tab = TABS[step as keyof typeof TABS]; if (tab) assert.ok(page.tabs().includes(tab), step); assert.equal(!!page.get('city'), i >= 2, 'the city'); assert.equal(!!page.get('challenges'), i >= 1, 'the challenges'); assert.equal(page.left().includes('#3'), i >= 1, 'their place');
    assert.equal(page.left().includes(en.steps.next.split('{')[0]!), i + 1 < ALL_OPEN);
    page.get(`intro ${step}`)!.press(); if (step === 'city') assert.deepEqual(page.went, ['city']); else assert.equal(page.menu.sheet, tab ?? 'inventory'); if (page.menu.sheet) page.menu.open(null); else page.menu.render(); assert.equal(page.intro(), null, 'said once'); await page.back(); if (OPENS[STEPS[STEPS.indexOf(step) + 1]!] !== OPENS[step]) assert.equal(page.intro(), null);
  }
  assert.deepEqual(page.tabs(), ['bit', 'shop', 'inventory', 'ranking', 'options', 'account']); const again = await open(p); assert.equal(again.intro(), null, 'nor after loading the page');
});

test('several uploads in a row open everything that they have to, and it is introduced one at a time', async () => {
  memory.clear(); const p = person({ totals: { uploads: 3 }, league: { league: 0, last: null } }), page = await open(p); assert.equal(page.intro(), 'armory'); assert.ok(page.get('city')); page.menu.open('inventory'); page.menu.open(null); assert.equal(page.intro(), null, 'the next one waits for the next time'); await page.back(); assert.equal(page.intro(), 'league');
  // Whoever goes to play has read it.
  page.menu.taken(false, null); await page.back(); assert.equal(page.intro(), 'challenges'); page.menu.taken(false, null); await page.back(); assert.equal(page.intro(), 'city'); page.get('city')!.press(); await page.back(); assert.equal(page.intro(), null);
});

test('whoever had an account before sees all of it, as it was, and nothing is introduced', async () => {
  memory.clear(); const page = await open(person({ totals: { opened: 99 } })); assert.deepEqual(page.tabs(), ['bit', 'shop', 'inventory', 'ranking', 'options', 'account']); assert.ok(page.get('city')); assert.equal(page.intro(), null); for (const text of [en.suggest.title, '#3']) assert.ok(page.left().includes(text), text); assert.equal(page.get('suggest')!.parentElement, page.all('.version')[0]!.parentElement, 'next to the version, not among the ways to play'); assert.ok(!page.left().includes(en.steps.next.split('{')[0]!));
});

test('a guest opens the same with their uploads, and takes it along to an account', async () => {
  memory.clear(); const page = await open(null), end = (o: object = {}) => page.menu.received({ t: 'end', how: 'uploaded', saved: false, balance: null, summary: { tokens: 9 }, ...o } as unknown as Extract<ServerMessage, { t: 'end' }>); assert.deepEqual(page.tabs(), ['bit', 'options', 'account']); assert.ok(page.left().includes(en.steps.first.split('{')[0]!));
  page.menu.taken(true, null); end(); assert.equal(page.settings.uploads, 0, 'a private match'); page.menu.taken(false, null); end({ how: 'deleted' }); assert.equal(page.settings.uploads, 0); end(); await page.back(); assert.equal(page.intro(), 'armory'); assert.ok(page.all('.intro')[0]!.text.includes(en.steps.guest.armory)); end(); await page.back(); assert.ok(page.tabs().includes('ranking'));
  const mine = await open(person({ totals: { uploads: 1, opened: 1 } })); assert.ok(mine.tabs().includes('ranking'), 'the server adds the one that it did not know of'); assert.ok(mine.left().includes(en.steps.names.city)); assert.equal(mine.settings.uploads, 0, 'they are of the account by now');
  // Somebody who had uploaded in this browser before there were steps.
  memory.set('bitlets', JSON.stringify({ home: true })); const old = await open(null); assert.equal(old.tabs().length, 6); assert.equal(old.intro(), null);
});

test('the introductions are for whoever is new, and not for whoever signs in', async () => {
  memory.clear(); const page = await open(null), { forms } = page.menu as unknown as { forms: { entered(e: object, next: string): void } }, enter = (totals: Profile['totals'], next: string) => { page.menu.session.profile = null; forms.entered({ profile: person({ totals }) }, next); return page.settings.met; };
  assert.deepEqual(enter({ uploads: 3 }, 'home'), ['armory', 'league', 'challenges', 'city'], 'they know them from another browser'); page.settings.uploads = 1; assert.deepEqual(enter({ uploads: 1 }, 'created'), ['armory'], 'somebody else, who had uploaded once as a guest');
});

test('the demo has everything from the start', async () => { memory.clear(); const page = await open(null, { everything: true, signup: false }); assert.deepEqual(page.tabs(), ['bit', 'shop', 'inventory', 'ranking', 'options', 'account']); assert.ok(page.get('city')); assert.equal(page.intro(), null); assert.ok(!page.left().includes(en.steps.next.split('{')[0]!)); });

type End = Extract<ServerMessage, { t: 'end' }>;
const ending = (o: object = {}) => ({ t: 'end', how: 'uploaded', saved: true, balance: 9, summary: { tokens: 9 }, ...o }) as unknown as End;
test('whoever plays one match after another still meets what has opened, and the end of each says it', async () => {
  memory.clear(); const p = person(), page = await open(p); page.menu.taken(false, null); page.menu.hide();
  for (const [i, step] of (['armory', 'league', 'city'] as const).entries()) { p.totals = { uploads: i + 1 }; page.menu.received(ending({ opens: step })); assert.equal(page.menu.opened, fill(en.steps.opened, { what: step === 'league' ? `${en.steps.names.league} and ${en.steps.names.challenges}` : en.steps.names[step] })); page.menu.refresh(structuredClone(p)); page.menu.render(); page.menu.taken(false, null); }
  assert.deepEqual(page.settings.met, []); page.menu.received(ending({ how: 'deleted' })); assert.equal(page.menu.opened, ''); for (const step of STEPS.slice(0, 4)) { await page.back(); assert.equal(page.intro(), step); page.menu.taken(false, null); page.menu.hide(); } assert.equal(page.settings.met.length, 4);
  // What is under a sheet has not been read.
  p.totals = { uploads: 4 }; await page.back(); page.menu.open('bit'); page.menu.taken(false, null); await page.back(); if (page.menu.sheet) page.menu.open(null); assert.equal(page.intro(), 'shop');
  memory.clear(); const guest = await open(null); guest.menu.taken(false, null); guest.menu.received(ending({ saved: false, claim: 'k' })); assert.ok(guest.menu.opened.includes(en.steps.names.armory)); guest.menu.received(ending({ saved: false, claim: 'k' })); assert.deepEqual([guest.menu.opened, guest.settings.uploads], ['', 1], 'the same end twice');
});

test('a session that ends does not close the menu, and another account in the same browser starts from its own beginning', async () => {
  memory.clear(); const ada = person({ totals: { uploads: 5 } }), six = ['bit', 'shop', 'inventory', 'ranking', 'options', 'account']; await open(ada); const out = await open(null); assert.deepEqual(out.tabs(), six); assert.ok(out.get('city')); assert.equal(loadSettings().uploads, 0);
  const bob = await open(person({ name: 'Bob', created: 9 })); assert.deepEqual(bob.tabs(), ['bit', 'options', 'account']); assert.deepEqual((await open(ada)).tabs(), six); assert.deepEqual((await open(null)).tabs(), six);
  // A guest goes on from there, and what they say when they sign up is only what they have uploaded since.
  memory.clear(); await open(person({ totals: { uploads: 2 } })); const on = await open(null); assert.ok(on.left().includes(en.steps.names.city)); on.menu.taken(false, null); on.menu.received(ending({ saved: false, claim: 'q' })); await on.back(); assert.ok(on.get('city')); assert.deepEqual([on.settings.far, on.settings.uploads], [2, 1]);
});

const pressPlay = (page: Awaited<ReturnType<typeof open>>) => page.all('.play')[0]!.press(), sheet = (page: Awaited<ReturnType<typeof open>>) => page.all('.sheet')[0]!, SLOW = 400, wait = () => new Promise((r) => setTimeout(r, SLOW));
/** Play, a way of playing and the window to choose what to take. */
const getReady = async (page: Awaited<ReturnType<typeof open>>, mode: 'king' | 'elimination' = 'king') => { pressPlay(page); await wait(); page.get(`mode ${mode}`)!.press(); };
test('whoever has nothing to choose goes straight in, and the rest choose in one window', async () => {
  memory.clear(); const first = await open(person()); pressPlay(first); assert.deepEqual([first.went, first.menu.sheet], [['play'], null]);
  const page = await open(person({ totals: { uploads: ALL_OPEN }, tokens: 300 })); for (const text of [en.twoAbilities, en.prepare.base, en.bring]) assert.ok(!page.left().includes(text), text); pressPlay(page); assert.deepEqual([page.went, page.menu.sheet], [[], 'modes']); page.get('mode king')!.press(); assert.equal(page.menu.sheet, 'modes', 'the second click of a double click'); await wait(); page.get('mode king')!.press(); assert.deepEqual([page.went, page.menu.sheet], [[], 'prepare']);
  const text = sheet(page).text; for (const part of [en.twoAbilities, en.prepare.base, en.bring, en.prepare.safe, en.prepare.risky, en.prepare.empty, en.prepare.nothing, fill(en.prepare.help, { max: MAX_ENTRY })]) assert.ok(text.includes(part), part);
  page.get('go')!.press(); assert.deepEqual(page.went, [], 'the second click of a double click'); await wait(); page.get('go')!.press(); assert.deepEqual(page.went, ['play']); key('Escape'); assert.equal(page.menu.sheet, 'modes', 'one step back'); key('Escape'); assert.equal(page.menu.sheet, null);
  // What was introduced next to Play has been read by whoever plays.
  memory.clear(); const news = await open(person({ totals: { uploads: 1 } })); assert.equal(news.intro(), 'armory'); pressPlay(news); assert.deepEqual(news.settings.met, ['armory']);
});

test('the challenges have their place from the start, closed until they open, and then it has the closest one', async () => {
  memory.clear(); const place = (p: { all: (q: string) => Box[] }) => p.all('.to-dares')[0]!, page = await open(person({ totals: { uploads: 1 } })); assert.ok(place(page).text.includes(en.steps.closed)); assert.equal(page.get('challenges'), null, 'there is nothing to press'); assert.ok(page.left().includes(fill(en.steps.next, { what: `${en.steps.names.league} and ${en.steps.names.challenges}` })));
  // One leak short is closer than anything that has not been begun.
  const goal = CHALLENGES['shape:mushroom'].goal, mine = await open(person({ totals: { uploads: 2, bug_leak: goal - 1 } })); assert.ok(place(mine).text.includes(fill(en.challenge['shape:mushroom'], { n: goal }))); assert.ok(!place(mine).text.includes(en.steps.closed)); assert.equal(place(mine).querySelectorAll('.meter').length, 1);
  mine.get('challenges')!.press(); assert.equal(mine.menu.sheet, 'inventory'); assert.ok(mine.all('.sheet')[0]!.text.includes(en.inventory.week)); mine.get('challenges')!.press(); assert.equal(mine.menu.sheet, 'inventory', 'pressing it again does not close it'); mine.get('tab inventory')!.press(); mine.get('tab inventory')!.press(); assert.ok(!mine.all('.sheet')[0]!.text.includes(en.inventory.week), 'the bar goes to the armoury');
  // A guest sees them, without a count that nobody keeps.
  memory.clear(); const guest = await open(null, { everything: true }); assert.ok(guest.get('challenges')); assert.equal(place(guest).querySelectorAll('.meter').length, 0);
});

test('whoever creates an account is told once what can be turned on, and goes back to what they were at', async () => {
  memory.clear(); const page = await open(null), { forms } = page.menu as unknown as { forms: { entered(e: object, next: string, said?: string): void } }, sheet = () => page.all('.sheet')[0]!, press = (label: string) => sheet().querySelectorAll('button').find((b) => b.text === label)!.press(), x = en.account;
  page.menu.open('account'); forms.entered({ profile: person() }, 'created'); page.menu.render(); assert.ok(sheet().text.includes(fill(x.createdCode, { account: en.tabAccount })) && sheet().text.includes(x.createdTwo)); press(x.waitDone); assert.equal(page.menu.sheet, null);
  page.menu.open('account'); assert.ok(!sheet().text.includes(x.createdTwo), 'only once'); assert.ok(sheet().text.includes(x.recoveryNone)); press(x.recoveryGet); assert.ok(sheet().text.includes(x.recoveryFirst) && !sheet().text.includes(x.renewStays), 'there is no other to talk about');
  // The answer may come when they have closed it: then it waits, with what it had to say.
  page.menu.open(null); forms.entered({ profile: person() }, 'created', 'too late'); page.menu.render(); page.menu.open('account'); assert.ok(sheet().text.includes(x.createdTwo) && sheet().text.includes('too late')); page.menu.open(null); page.menu.open('account'); assert.ok(!sheet().text.includes(x.createdTwo));
  const create = () => { forms.entered({ profile: person() }, 'created'); page.menu.render(); press(x.waitDone); }; page.menu.keep(true); create(); assert.deepEqual([page.went, page.menu.sheet], [['plot'], null]); page.menu.open('account'); (page.menu as unknown as { returning: boolean }).returning = true; create(); assert.equal(page.menu.sheet, 'suggest');
  const old = await open(person({ recovery: true })); old.menu.open('account'); const said = old.all('.sheet')[0]!.text; assert.ok(said.includes(x.recoveryUse) && said.includes(x.renew) && !said.includes(x.recoveryNone));
});

test('what is not open yet cannot be reached from elsewhere', async () => {
  memory.clear(); const page = await open(person()); assert.equal(page.menu.first.has('city'), false); page.menu.toArmory(); assert.equal(page.menu.sheet, null); assert.ok(page.left().includes(en.steps.names.armory)); page.menu.open('bit'); const sheet = page.all('.sheet')[0]!; assert.equal(sheet.querySelectorAll('.closed, .ware').length, 0, 'no wall of locks'); assert.ok(!sheet.text.includes(en.effects) && !sheet.text.includes(en.paint));
});

const armed = (o: Partial<Profile> = {}) => person({ tokens: 900, totals: { opened: 99 }, stored: [{ id: 11, weapon: 'rifle', skin: 'stock', until: 0 }], storedArmor: [{ id: 12, armor: 'light', points: 25 }], supplies: { ...noStock(), patches: { ...noStock().patches, patch: 2 } }, ...o });
test('the window says what can be lost, what it is worth and what does not fit', async () => {
  memory.clear(); const page = await open(armed({ stored: [{ id: 11, weapon: 'rifle', skin: 'stock', until: 0 }, { id: 13, weapon: 'raygun', skin: 'stock', until: 0 }, { id: 14, weapon: 'shotgun', skin: 'mint', until: Date.now() + 1e8 }], storedArmor: [{ id: 12, armor: 'heavy', points: 75 }] })), x = en.prepare; await getReady(page); const foot = () => page.all('.way-out')[0]!.text, side = (c: string) => page.all(`.${c}`)[0]!, full = (n: number) => fill(x.full, { n, max: MAX_ENTRY });
  assert.ok(side('risky').querySelector('[data-item="gun 11"]')!.text.includes('180')); assert.ok(side('safe').querySelector('[data-item="gun 14"]')); assert.ok(!side('risky').querySelector('[data-item="gun 14"]')); assert.ok(foot().includes(full(0)) && foot().includes(x.nothing));
  // The basic weapon goes along with the other one.
  page.get('gun 11')!.press(); page.get('base knife stock')!.press(); assert.deepEqual([page.menu.stored?.id, page.menu.basic.weapon], [11, 'knife']); assert.ok(foot().includes(full(180)) && foot().includes(fill(x.stake, { n: 180 })));
  page.get('wear 12')!.press(); assert.ok(foot().includes(full(380))); assert.ok(page.get('gun 13')!.text.includes(en.armory.over), 'even in the place of the rifle'); page.get('gun 13')!.press(); assert.deepEqual([page.menu.stored?.id, page.menu.armor?.id], [11, 12], 'nothing is taken out to make room'); assert.ok(foot().includes(fill(x.tooMuch, { max: MAX_ENTRY })));
  // What is protected takes room and cannot be lost.
  page.get('gun 14')!.press(); assert.ok(foot().includes(full(290)) && foot().includes(fill(x.stake, { n: 200 }))); page.get('one patch')!.press(); page.get('one patch')!.press(); assert.deepEqual(page.menu.supplies.patches, ['patch', 'patch']); page.get('less patch')!.press(); assert.deepEqual(page.menu.supplies.patches, ['patch']);
});

test('the tokens make room for a thing, say so and do not go up again by themselves', async () => {
  memory.clear(); const page = await open(armed()), x = en.prepare; await getReady(page); const foot = () => page.all('.way-out')[0]!.text; page.all('.sheet .choice button').at(-1)!.press(); assert.equal(page.menu.entry, 500); page.get('gun 11')!.press(); assert.equal(page.menu.entry, 250); assert.ok(foot().includes(fill(x.fewer, { n: 250 })) && foot().includes(fill(x.full, { n: 430, max: MAX_ENTRY })));
  page.get('gun 11')!.press(); assert.equal(page.menu.entry, 250); assert.ok(!foot().includes(fill(x.fewer, { n: 250 })));
});

test('a private match lends a copy, and closing the window goes back to where one was', async () => {
  memory.clear(); const page = await open(armed()), went: string[] = [], foot = () => page.all('.way-out')[0]!.text; page.menu.session.room = 'ABCD'; page.menu.depart(() => void went.push('back'), 'king'); page.get('gun 11')!.press(); assert.ok(sheet(page).text.includes(en.inventory.gearCopy) && !sheet(page).text.includes(en.prepare.risky)); assert.ok(foot().includes(en.prepare.nothing));
  // Nor is the match lost by going to the armoury, and once on the way there is no going back.
  page.get('armory')!.press(); assert.equal(page.menu.sheet, 'inventory'); page.menu.open(null); assert.ok(page.left().includes('ABCD')); pressPlay(page); page.menu.working(true); page.all('.sheet .close')[0]!.press(); assert.deepEqual([went, page.menu.sheet], [[], 'prepare']); page.menu.working(false); page.all('.sheet .close')[0]!.press(); assert.deepEqual([went, page.menu.sheet], [['back'], null]);
  // It did not get in: what the window said is no longer so.
  pressPlay(page); page.menu.session.room = null; page.menu.show('gone'); assert.equal(page.menu.sheet, null); await getReady(page); assert.ok(sheet(page).text.includes(en.prepare.risky) && foot().includes(fill(en.prepare.stake, { n: 180 }))); page.all('.sheet .close')[0]!.press(); assert.deepEqual(went, ['back']);
});

test('the tokens that something in the armoury had lowered do not go up when it is taken out', async () => {
  memory.clear(); const page = await open(armed()); page.menu.setEntry(500); page.menu.toArmory(); page.get('take 11')!.press(); page.menu.open(null); await getReady(page); assert.equal(page.menu.entry, 250); page.get('gun 11')!.press(); assert.equal(page.menu.entry, 250);
});

test('bullets are worth what would go of them, and a consumable takes none of them out', async () => {
  memory.clear(); const full = armed({ storedArmor: [{ id: 12, armor: 'heavy', points: 75 }], supplies: { patches: { ...noStock().patches, patch: 3 }, ammo: { ...noStock().ammo, rifle: 480, sniper: 16 } } }), page = await open(full); await getReady(page); const worth = () => suppliesPrice({ patches: [], ammo: page.menu.supplies.ammo }), says = page.get('bullets rifle')!.text; page.get('bullets rifle')!.press(); assert.ok(says.includes(String(worth())) && worth() > 0, says);
  for (const item of ['gun 11', 'wear 12', 'bullets sniper']) page.get(item)!.press(); const before = page.menu.supplies.ammo; for (let i = 0; i < 3; i++) page.get('one patch')!.press(); assert.deepEqual(page.menu.supplies.ammo, before); assert.ok(page.all('.way-out')[0]!.text.includes(fill(en.prepare.tooMuch, { max: MAX_ENTRY })));
});

test('what is not paid for is said before going, with the way to pay for it', async () => {
  memory.clear(); const page = await open(armed()); page.menu.toArmory(); page.get('sale medium')!.press(); await getReady(page); assert.ok(sheet(page).text.includes(en.armory.unpaid)); page.get('armory')!.press(); assert.equal(page.menu.sheet, 'inventory'); assert.ok(page.get('sale medium')!.attributes['aria-pressed'] === 'true');
});

test('what no longer fits once the trait counts stays at home, and it says so', async () => {
  memory.clear(); const laser = (trait?: 'long') => armed({ stored: [{ id: 11, weapon: 'laser', skin: 'stock', until: 0, ...(trait ? { trait } : {}) }] }), first = await open(laser()); first.menu.toArmory(); for (const item of ['take 11', 'take 12']) first.get(item)!.press(); assert.deepEqual([first.menu.stored?.id, first.menu.armor?.id], [11, 12], '465 of 500');
  // The workbench of the plot has put one on it meanwhile, in this page or in another one.
  first.serve(laser('long')); await first.back(); assert.deepEqual([first.menu.stored?.id, first.menu.armor], [11, null]); const again = await open(laser('long')); assert.deepEqual([again.menu.stored?.id, again.menu.armor], [11, null]); const plain = await open(laser()); assert.equal(plain.menu.stored?.id, 11);
  memory.clear(); const last = await open(laser()); last.menu.toArmory(); for (const item of ['take 11', 'take 12']) last.get(item)!.press(); const next = await open(laser('long')); assert.ok(next.left().includes(fill(en.prepare.leftHome, { what: en.armor.light, max: MAX_ENTRY })), next.left());
});

test('what was chosen stays chosen when the page is loaded again, and the tokens do not', async () => {
  memory.clear(); const first = await open(armed()); first.menu.toArmory(); for (const item of ['take 11', 'take 12', 'one patch', 'one patch']) first.get(item)!.press(); first.menu.setEntry(100); assert.equal(first.menu.entry, 100);
  const again = await open(armed()), goes = (m: InstanceType<typeof Menu>): [string | undefined, string | undefined, Supplies['patches']] => [m.stored?.weapon, m.armor?.armor, m.supplies.patches]; assert.deepEqual(goes(again.menu), ['rifle', 'light', ['patch', 'patch']]); assert.equal(again.menu.entry, 0); assert.ok(!again.left().includes(en.inventory.gone));
  // What is no longer at home does not go, and it says so.
  const less = await open(armed({ stored: [], supplies: { ...noStock(), patches: { ...noStock().patches, patch: 1 } } })); assert.deepEqual(goes(less.menu), [undefined, 'light', ['patch']]); assert.ok(less.left().includes(en.inventory.gone)); const fewer = await open(armed({ stored: [], supplies: noStock() })); assert.deepEqual(goes(fewer.menu), [undefined, 'light', []]); assert.ok(fewer.left().includes(en.inventory.less));
  // It goes once, and it is not for whoever comes next.
  fewer.menu.taken(false, { weapon: null, armor: 'light', ...noSupplies() }); assert.equal((await open(armed())).menu.armor, null); const other = await open(armed()); other.menu.toArmory(); other.get('take 11')!.press(); assert.equal((await open(armed({ created: 8 }))).menu.stored, null); await open(null); assert.equal(loadSettings().going, null);
});

test('something that was protected when it was chosen does not go by itself when it can be lost', async () => {
  memory.clear(); const guard = (until: number) => armed({ stored: [{ id: 11, weapon: 'rifle', skin: 'mint', until }] }), first = await open(guard(Date.now() + 5000)); first.menu.toArmory(); first.all('.thing').find((b) => b.dataset.item?.startsWith('thing') && b.text.includes(en.weapon.rifle))!.press(); assert.equal(first.menu.stored?.id, 11);
  const again = await open(guard(Date.now() - 5)); assert.equal(again.menu.stored, null); assert.ok(again.left().includes(en.inventory.ended));
});

test('a broken memory chooses nothing', () => { for (const going of [1, 'x', {}, { of: 'a' }, { of: 7, weapon: 'x', supplies: 3, safe: 'no' }]) { memory.set('bitlets', JSON.stringify({ going, entry: 500, uploads: 1e9, met: ['x', 'shop'] })); const s = loadSettings(); assert.equal(s.entry, 0); assert.ok(s.uploads <= BEFORE); assert.equal(s.far, 0); assert.deepEqual(s.met, ['shop']); if (s.going) assert.deepEqual(s.going, { of: 7, weapon: null, ability: null, armor: null, safe: [], supplies: noSupplies(), worth: 0 }); } });

test('the armoury says one limit, marks what does not fit and explains itself where one has pressed', async () => {
  memory.clear(); const page = await open(armed({ stored: [], storedArmor: [], tokens: 2000 })); page.menu.toArmory(); page.get('sale rifle')!.press(); const bar = () => page.all('.outfit')[0]!.text; assert.ok(bar().includes(fill(en.armory.bought, { n: 180, max: ARMORY.most }))); assert.ok(!bar().includes(String(MAX_ENTRY)));
  assert.ok(page.get('sale medium')!.text.includes(en.armory.over)); assert.ok(!page.get('sale light')!.text.includes(en.armory.over)); page.get('sale medium')!.press(); const why = fill(en.armory.most, { max: ARMORY.most, n: 270 }); assert.ok(bar().includes(why)); assert.ok(page.get('sale medium')!.text.includes(why)); assert.ok(!page.left().includes(why), 'not in the other column'); assert.equal(page.get('sale medium')!.attributes['aria-pressed'], 'false');
  page.get('sale light')!.press(); assert.ok(!bar().includes(why)); assert.ok(bar().includes(fill(en.armory.bought, { n: 225, max: ARMORY.most })));
  // With nothing bought, the limit is the other one.
  memory.clear(); const own = await open(armed()); own.menu.toArmory(); own.get('take 11')!.press(); assert.ok(own.all('.outfit')[0]!.text.includes(fill(en.armory.worth, { n: 180, max: MAX_ENTRY })));
});

test('hiding the menu stops the weekly table even while its panel stays on the page', async (t) => {
  memory.clear(); const page = await open(person({ totals: { opened: 99 } })), asks = () => page.asked.filter((a) => a === '/api/me/league').length;
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  for (let visit = 1; visit <= 3; visit++) {
    page.menu.root.hidden = false; page.menu.open('ranking'); await new Promise((done) => setImmediate(done)); assert.equal(asks(), visit);
    const body = page.menu.root.querySelector('.league')!; assert.ok(body.firstElementChild);
    page.menu.hide(); assert.equal(body.firstElementChild, null);
    t.mock.timers.tick(180_000); assert.equal(asks(), visit);
  }
});

test('going up is told once, and the rest of the ways a week ends stay where they were', async () => {
  const last = { week: 1, league: 1, place: 2, points: 50, played: true }, told = async (moved: -1 | 0 | 1) => { memory.clear(); const said: unknown[] = [], page = await open(person({ totals: { opened: 99 }, league: { league: 1, last: { ...last, moved } } }), {}, said); await page.menu.load(); return { n: said.length, asked: page.asked.filter((a) => a === '/api/me/league').length, line: page.all('.last-week').length }; };
  const up = await told(1); assert.ok(up.n >= 1 && up.asked === up.n); assert.equal(up.line, 0); assert.deepEqual(await told(0), { n: 0, asked: 0, line: 1 }); assert.equal((await told(-1)).line, 1);
  // Somebody who is on their way to a match is not stopped: it waits for the next time.
  memory.clear(); const said: unknown[] = [], page = await open(person({ totals: { opened: 99 } }), {}, said), late = person({ totals: { opened: 99 }, league: { league: 1, last: { ...last, moved: 1 } } }); page.serve(late); page.menu.working(true); await page.menu.load(); assert.equal(said.length, 0); await page.back(); assert.equal(said.length, 1);
});

test('Escape puts the card of a new league away, and nothing else', async () => {
  const { Dialog } = await import('../src/ui/dialog.ts'), dialog = new Dialog(), said: boolean[] = []; key('Escape'); dialog.promoted({ week: 1, league: 0, place: 2, points: 5, played: true, moved: 1 }, (look) => said.push(look)); assert.ok(dialog.open); key('Enter'); assert.ok(dialog.open); key('Escape'); assert.deepEqual([dialog.open, said], [false, [false]]); key('Escape'); dialog.message('a', 'b', 'c'); assert.ok(dialog.open && dialog.leavable); key('Escape'); assert.ok(!dialog.open); assert.equal(said.length, 1);
});

test('the closest goal is the one that takes the fewest lives', () => {
  const g = (near: number, name: string) => ({ near, draw: () => name as never }); assert.deepEqual(closest([g(0.2, 'house'), g(0.9, 'league'), g(0.9, 'errand')]).map((q) => q.draw()), ['league', 'errand', 'house']); assert.equal(livesAway(0, 0, 50), 1); assert.equal(livesAway(80, 80, 50), 0.5); assert.equal(livesAway(50, 0, 50), 0.5); assert.ok(livesAway(2000, 5, 50) < livesAway(110, 5, 50));
});

test('the end of a match says what goes to the next one, and whether it is chosen', async () => {
  const { Dialog } = await import('../src/ui/dialog.ts'), dialog = new Dialog(), root = dialog.root as unknown as Box, on = { laser: false, same: true };
  const show = (cost = 0) => dialog.ended({ t: 'end', how: 'uploaded', saved: true, balance: 90, summary: { seconds: 60, kills: 2, bugs: 4, tokens: 80, lost: 0, brought: 0, discovered: [] }, weapon: { id: 'laser', skin: 'stock' } } as never, { studio: {}, look: DEFAULT_LOOK, isPrivate: false, guest: false, entry: () => ({ value: 0, options: [], pick() {} }), saved: () => 90, fresh: null, packing: () => ({ all: noSupplies(), on: false }), pack() {}, offers: () => [{ on: on.laser, pick: (v: boolean) => { on.laser = v; on.same = false; return ''; }, weapon: 'laser', skin: 'stock' }], outfit: () => ({ outfit: { weapon: 'shotgun', armor: null, ...noSupplies() }, cost, why: '', never: '', on: on.same, press: async () => '' }), wore: false, earlier: null, done: () => null, wear() {}, worn: () => DEFAULT_LOOK, toppled: null, opened: '', ahead: () => null, toPlot() {}, again() {}, menu() {}, keep() {} } as never);
  const things = () => root.querySelectorAll('.thing'), says = (b: Box, ...words: string[]) => words.forEach((w) => assert.ok(b.text.includes(w), `${w} in ${b.text}`));
  show(); says(root, en.takeWhich, en.takeRisk, en.sameTitle); says(things()[0]!, en.weapon.laser, en.takeAgain); says(things()[1]!, en.weapon.shotgun, en.sameGoes, en.sameLeave);
  // Choosing one weapon leaves the other, and both say so.
  things()[0]!.press(); says(things()[0]!, en.goesAgain); says(things()[1]!, en.sameTake); assert.ok(!things()[1]!.text.includes(en.sameLeave)); show(90); says(things()[1]!, fill(en.sameFor, { n: 90 }));
});

test('the end of a match has one goal and the rest behind one press, and what does not happen every day has room', async () => {
  const { Dialog } = await import('../src/ui/dialog.ts'), dialog = new Dialog(), root = dialog.root as unknown as Box, seen = (q: string) => root.querySelectorAll(q).filter((b) => { for (let p: Box | null = b; p; p = p.parentElement) if (p.hidden) return false; return true; });
  const show = (m: object, o: object = {}) => dialog.ended({ t: 'end', how: 'uploaded', saved: true, balance: 90, summary: { seconds: 60, kills: 2, bugs: 4, tokens: 80, lost: 0, brought: 0, discovered: [] }, ...m } as never, { studio: {}, look: DEFAULT_LOOK, isPrivate: false, guest: false, entry: () => ({ value: 0, options: [{ value: 0, label: 'None', disabled: false }, { value: 100, label: '100', disabled: false }], pick() {} }), saved: () => 90, fresh: null, packing: () => ({ all: noSupplies(), on: false }), pack() {}, offers: () => [], outfit: () => null, wore: false, earlier: null, done: () => null, wear() {}, worn: () => DEFAULT_LOOK, toppled: null, opened: '', ahead: () => ({ text: 'the house', have: 90, total: 900, can: false }), toPlot() {}, again() {}, menu() {}, keep() {}, ...o } as never);
  const end = { league: { league: 0, points: 80, place: 6, ahead: { name: 'Vim', points: 20 } }, errand: { id: 'boxes', value: 0 }, next: { id: 'shape:mushroom', value: 2 } }; delete (end as { errand?: object }).errand; show(end);
  const told = () => seen('.told')[0]!.text, goals = () => seen('.next, .moved-on').length; assert.equal(goals(), 1); assert.ok(told().includes(fill(en.league.ahead, { n: 20, name: 'Vim' }))); assert.ok(!told().includes('the house') && !told().includes(en.survived) && !told().includes(en.bring)); assert.equal(seen('button').length, 3, 'more, again and the menu');
  seen('.fold')[0]!.press(); assert.equal(goals(), 3); assert.ok(told().includes('the house') && told().includes(en.survived) && told().includes(en.bring)); seen('.fold')[0]!.press(); assert.equal(goals(), 1);
  // What can already be bought goes before anything else, and nobody is told of a league that has not opened.
  show({ next: end.next }, { ahead: () => ({ text: 'buy it', have: 90, total: 80, can: true }) }); assert.ok(told().includes('buy it')); assert.ok(!told().includes(en.league.goal)); show({ how: 'deleted', balance: null, by: { bit: 'Zip' } }, { toppled: 'Yaml', ahead: () => null }); assert.ok(told().includes(fill(en.toppled, { name: 'Yaml' }))); assert.equal(goals(), 0);
  // With another version coming in there is nowhere to go but the menu, or to sign up.
  show({ cut: 1 }, { updating: true }); assert.ok(told().includes(en.updating.over) && told().includes(en.updating.overText) && !told().includes(en.cutText)); assert.ok(!seen('button').some((b) => b.text === en.playAgain)); show({}, { updating: true }); assert.ok(told().includes(en.error.updating)); assert.ok(!seen('button').some((b) => b.text === en.playAgain));
  show({ how: 'deleted', balance: null }, { updating: true }); assert.ok(told().includes(en.error.updating)); assert.deepEqual(seen('.ways button').map((b) => b.text).at(-1), en.toMenu); assert.ok(!seen('button').some((b) => b.text === en.again)); show({ cut: 1, claim: 'x', saved: false, balance: null }, { updating: true, saved: () => null }); assert.deepEqual(seen('.ways .main').map((b) => b.text), [en.keepThem]);
  // All that waits for a guest goes under one title. With an account the pets go somewhere else than the rest.
  const titles = (what: string) => seen('h3').filter((b) => b.text === what).length, got = { pets: ['leak'], supplies: { ...noSupplies(), patches: ['patch'] } }; show({ claim: 'x', saved: false, balance: null, ...got }); assert.deepEqual([titles(en.weaponWaits), titles(en.petHome), seen('.caught').length], [1, 0, 1]); show(got); assert.deepEqual([titles(en.weaponKept), titles(en.petHome), seen('.caught').length], [1, 1, 1]);
  // The trophy is at home, so there is a way there. Without an account there is not.
  const buttons = () => seen('button').length, before = (show({}), buttons()); show({ trophy: 1 }); assert.ok(told().includes(en.plot.feats.waits)); assert.equal(buttons(), before + 1); show({ trophy: 1, saved: false, claim: 'x' }, { guest: true }); assert.ok(told().includes(en.plot.feats.guest));
  // What has gone up is told at once, and what one can wear goes on with a press. How far the next level is goes with the rest.
  let look = { ...DEFAULT_LOOK }; const worn = { worn: () => look, wear: (id: string) => { assert.equal(id, 'hat:pirate'); look = { ...look, hat: 'pirate' }; }, done: () => ({ kills: 30, kills_pistol: 4 }) };
  show({ unlocked: ['hat:pirate', 'weapon:katana'], stand: 1, levels: { account: 4, weapons: [{ id: 'pistol', level: 4, marked: true }], challenges: [{ id: 'hat:chef', level: 2 }] }, summary: { seconds: 60, kills: 2, bugs: 4, tokens: 80, lost: 0, brought: 0, bestWeapon: 'pistol', discovered: [] } }, worn);
  for (const w of [fill(en.levels.account, { n: 4 }), fill(en.levels.weapon, { n: 4, total: 10 }), en.levels.marked, fill(en.levels.step, { n: 2, total: 4 }), en.plot.what.armstand]) assert.ok(told().includes(w), w);
  const on = seen('.won figure button'); assert.equal(on.length, 1, 'a weapon is not worn'); assert.equal(on[0]!.text, en.shop.wear); on[0]!.press(); assert.equal(look.hat, 'pirate'); assert.equal(on[0]!.text, en.shop.worn); assert.ok(on[0]!.disabled);
  assert.equal(seen('.level-of').length, 0); seen('.fold')[0]!.press(); assert.equal(seen('.level-of').length, 2); seen('.fold')[0]!.press();
  show({ unlocked: ['hat:pirate'], saved: false }, { ...worn, guest: true }); assert.equal(seen('.won figure button').length, 0, 'a guest has nothing to put on'); show({ how: 'deleted', by: { bit: 'Zip', weapon: 'rifle', mastery: 7 } }); assert.ok(told().includes(fill(en.levels.theirs, { n: 7 })));
  // With the first upload of the day in the same life, both are there, and the tokens count in the total.
  show({ daily: 50, levels: { account: 4 } }, worn); for (const w of [fill(en.levels.account, { n: 4 }), fill(en.dailyGot, { n: 50 })]) assert.ok(told().includes(w), w);
  show({}, { opened: 'New here' }); assert.ok(told().includes('New here')); show({ best: 1 }); assert.equal(seen('h2')[0]!.text, en.newBest); assert.ok(seen('.great').length >= 2);
});

test('the window of modes says who is there, and has the way into a match of one\'s own', async () => {
  memory.clear(); const page = await open(person({ totals: { uploads: ALL_OPEN } })); pressPlay(page); await wait(); const text = sheet(page).text, x = en.modes;
  for (const part of [x.king.name, x.elimination.name, fill(x.playing, { n: 4 }), fill(x.someWait, { n: 2, s: 9 }), en.createRoom]) assert.ok(text.includes(part), part);
  const field = page.get('code')! as Box & { value: string }; assert.equal(page.get('enter')!.disabled, true); field.value = 'ab-c d2'; field.fire('input'); assert.deepEqual([field.value, page.get('enter')!.disabled], ['ABCD2', false]); page.all('.own-ways form')[0]!.fire('submit'); assert.deepEqual(page.went, ['enter ABCD2']);
  const more = await open(person({ totals: { uploads: ALL_OPEN } }), { privateRooms: false }); pressPlay(more); assert.equal(more.get('code'), null, 'a server without private matches'); assert.equal(more.get('create'), null);
});

test('an elimination takes less, no tokens, and what does not fit stays at home and is said', async () => {
  memory.clear(); const page = await open(armed({ stored: [{ id: 13, weapon: 'raygun', skin: 'stock', until: 0 }, { id: 11, weapon: 'rifle', skin: 'stock', until: 0 }] })); page.menu.setEntry(500); page.menu.toArmory(); page.get('take 13')!.press(); page.menu.open(null); await getReady(page, 'elimination'); const foot = page.all('.way-out')[0]!.text, { most } = ELIMINATION;
  assert.ok(foot.includes(fill(en.prepare.leftHome, { what: en.weapon.raygun, max: most })), foot); assert.ok(sheet(page).text.includes(fill(en.prepare.helpOnce, { max: most })) && sheet(page).text.includes(en.prepare.riskyOnce)); assert.ok(!sheet(page).text.includes(en.bring), 'no tokens');
  page.get('gun 11')!.press(); assert.ok(page.all('.way-out')[0]!.text.includes(fill(en.prepare.full, { n: 180, max: most })));
  // The endless one still has the tokens that they had chosen.
  key('Escape'); await wait(); page.get('mode king')!.press(); assert.ok(page.menu.entry > 0);
});

test('looking at an elimination and going back leaves everything as it was for the endless one', async () => {
  memory.clear(); const page = await open(armed({ stored: [{ id: 13, weapon: 'raygun', skin: 'stock', until: 0 }] })); page.menu.toArmory(); page.get('take 13')!.press(); page.menu.open(null); await getReady(page, 'elimination'); assert.equal(page.menu.stored, null); key('Escape'); assert.deepEqual([page.menu.sheet, page.menu.mode, page.menu.stored?.id], ['modes', 'king', 13]);
  await wait(); page.get('mode elimination')!.press(); page.menu.open('inventory'); assert.deepEqual([page.menu.mode, page.menu.stored?.id], ['king', 13]);
});

test('a server with only the endless match does not ask', async () => { memory.clear(); const page = await open(null, { everything: true, signup: false, onlyKing: true }); pressPlay(page); assert.equal(page.menu.sheet, 'prepare'); });

test('the page says that somebody is choosing for as long as they are, and not for the other way of playing', async () => {
  // Those of the other tests are still open, and would ask here.
  for (const m of menus) m.hide(); memory.clear(); const page = await open(armed()), asks = () => page.asked.filter((p) => p === '/api/modes').length; await getReady(page, 'elimination'); let n = asks(); await new Promise((r) => setTimeout(r, 2200)); assert.ok(asks() > n, 'also while they choose what to take');
  page.menu.working(true); n = asks(); await new Promise((r) => setTimeout(r, 2200)); assert.equal(asks(), n, 'not on their way, or they would be taken for somebody else'); page.menu.working(false);
  page.menu.hide(); n = asks(); await new Promise((r) => setTimeout(r, 2200)); assert.equal(asks(), n); await page.back(); await getReady(page); n = asks(); await new Promise((r) => setTimeout(r, 2200)); assert.equal(asks(), n);
});

test('on a phone the menu says that the game can be installed until it is put away, and then it is among the options', async () => {
  const m = await open(person(), {}, [], true); assert.match(m.left(), new RegExp(en.install.hint.slice(0, 20))); m.get('install')!.onclick!({} as never); assert.deepEqual(m.went, ['install']);
  m.get('no-install')!.onclick!({} as never); assert.equal(m.get('install'), null); await m.back(); assert.equal(m.get('install'), null); m.get('tab options')!.onclick!({} as never); assert.ok(m.get('install'));
  const computer = await open(person()); assert.equal(computer.get('install'), null); computer.get('tab options')!.onclick!({} as never); assert.equal(computer.get('install'), null);
});
