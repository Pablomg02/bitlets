import { test } from 'node:test';
import assert from 'node:assert/strict';
import { key, memory, type Box } from './page.ts';
import { DEFAULT_LOOK, VERSION, noStock } from '@bitlets/shared';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';
import type { Install } from '../src/install/index.ts';
import type { Profile, ServerInfo } from '../src/net/api.ts';
import type { Studio } from '../src/render/studio.ts';
/* What a build writes is not here, so it is an alpha. At the end, all of it is run again as if it were 1.0.0. */
const { Menu } = await import('../src/ui/menu.ts'), { Dialog } = await import('../src/ui/dialog.ts'), { tellNews } = await import('../src/ui/news.ts'), { loadSettings } = await import('../src/settings.ts'), { setLanguage, fill } = await import('../src/i18n/index.ts'), ALPHA = !VERSION.startsWith('1.');

const INFO = { name: 'Bitlets', signup: true, privateRooms: true, friends: true, suggestions: false, source: 'https://github.com/someone/isle', guide: '', players: 0, operator: '', inactiveDays: 730, keptDays: 60, minimumAge: 14 } as ServerInfo;
const person = (o: Partial<Profile> = {}): Profile => ({ name: 'Ada', tokens: 0, look: { ...DEFAULT_LOOK }, rank: 3, created: 7, weapons: [], collection: [], bought: [], totals: {}, challenges: [], stored: [], storedAbilities: [], storedArmor: [], supplies: noStock(), armory: 0, twoFactor: false, backupLeft: 0, twoFactorEnds: null, notice: null, recovery: false, previousRecoveryUntil: null, nameChange: null, nameRemoved: null, progressReset: null, inRanking: true, league: null, ...o });
async function open(who: Profile | null, info: Partial<ServerInfo> = {}) {
  const asked: string[] = [], told: (() => void)[] = []; globalThis.fetch = (async (path: string, o?: { method?: string }) => { asked.push(`${o?.method ?? 'GET'} ${path}`); if (path === '/api/me/reset/notice') who!.progressReset = null; const answer: unknown = path === '/api/config' ? { ...INFO, ...info } : path === '/api/me' ? structuredClone(who) : []; return { ok: true, json: async () => answer }; }) as unknown as typeof fetch;
  const menu = new Menu(loadSettings(), { ready: false } as unknown as Studio, { install: { possible: false, offered: false } as unknown as Install, play() {}, createRoom() {}, enter() {}, invite() {}, alone() {}, changed() {}, plot() {}, city() {}, news: (done) => { told.push(done); }, plotLine: () => ({ text: 'x', ready: 0, ahead: null }), uncovered() {}, promoted() {} }), root = menu.root as unknown as Box, settle = () => new Promise((r) => setTimeout(r, 5));
  menu.show(); await settle(); return { menu, asked, told, settle, root, news: () => root.querySelectorAll('.news p').map((p) => p.textContent), version: () => root.querySelector('.version')!, away: async (item: string) => { root.querySelector(`[data-item="${item}"]`)!.press(); await settle(); } };
}

test('the version is in the menu, and tells what has changed in the language of the game', async () => {
  memory.clear(); for (const [l, x] of [['en', en], ['es', es]] as const) {
    setLanguage(l); const page = await open(null), button = page.version(), dialog = new Dialog(), root = dialog.root as unknown as Box; assert.deepEqual([button.tag, button.textContent], ['button', fill(ALPHA ? x.alpha : x.version, { version: VERSION })]);
    button.press(); assert.equal(page.told.length, 1); page.menu.render(); let back = 0; page.version().focus = () => { back++; }; page.told[0]!(); assert.equal(back, 1, 'to the button that there is now'); page.menu.working(true); assert.ok(page.version().disabled, 'it would stay on top of the match'); page.menu.working(false); let away = 0; for (const leave of [() => root.querySelector('button.main')!.press(), () => key('Escape')]) {
      tellNews(dialog, () => away++); assert.ok(dialog.open); assert.deepEqual(root.querySelectorAll('h3').map((e) => e.textContent), Object.keys(x.news).map((version) => fill(x.version, { version }))); assert.deepEqual(root.querySelectorAll('li').map((e) => e.textContent), Object.values(x.news).flat()); leave(); assert.ok(!dialog.open);
    }
    assert.equal(away, 2); key('Escape'); assert.equal(away, 2, 'it is already away');
  }
  assert.equal(es.alpha, 'Alfa {version}');
});

test('both languages tell the same of each version, from the newest', () => {
  const versions = Object.keys(en.news), order = versions.map((v) => { assert.match(v, /^\d+\.\d+$/, 'without the third number, which is for what players do not notice'); const [x, y] = v.split('.').map(Number); return x! * 1000 + y!; });
  assert.deepEqual(Object.keys(es.news), versions); assert.deepEqual(order, [...new Set(order)].sort((a, b) => b - a)); for (const v of versions as (keyof typeof en.news)[]) { assert.ok(en.news[v].length, v); assert.equal(es.news[v].length, en.news[v].length, v); }
});

test('creating an account says that progress may go, only while it is an alpha', async () => {
  memory.clear(); for (const [l, x, said] of [['en', en, 'We are in alpha: your progress may go back to zero.'], ['es', es, 'Estamos en alfa: tu progreso puede volver a cero.']] as const) { setLanguage(l); assert.equal(x.account.alpha, said); const page = await open(null); page.menu.keep(); assert.equal(page.root.querySelector('.sheet')!.text.includes(said), ALPHA); page.menu.open(null); }
});

test('what the host says is text in the language of each one, until they put that text away', async () => {
  const odd = { en: 'Sunday <b>10:00</b> & "later" {version} 🛠', es: 'El domingo <img src=x onerror=alert(1)> ñ \u202e' }; for (const who of [null, person()]) {
    memory.clear(); setLanguage('en'); let page = await open(who, { notice: odd }); assert.deepEqual(page.news(), [odd.en], 'as it was written'); assert.ok(!page.root.querySelector('.news b')); setLanguage('es'); page.menu.render(); assert.deepEqual(page.news(), [odd.es]);
    await page.away('notice'); assert.deepEqual(page.news(), []); page = await open(who, { notice: odd }); assert.deepEqual(page.news(), [], 'nor the next time'); setLanguage('en'); page.menu.render(); assert.deepEqual(page.news(), [], 'nor in the other language'); assert.deepEqual((await open(who, { notice: { ...odd, en: 'Another' } })).news(), ['Another']); assert.deepEqual((await open(who)).news(), [], 'without one there is nothing');
  }
});

test('that everybody has gone back to zero is read once, on top of what the host says', async () => {
  memory.clear(); setLanguage('es'); const p = person({ progressReset: 5 }), page = await open(p, { notice: { en: 'a', es: 'b' } }); assert.deepEqual(page.news(), [es.wasReset, 'b']); await page.away('reset'); assert.deepEqual(page.news(), ['b']); assert.ok(page.asked.includes('DELETE /api/me/reset/notice')); page.menu.show(); await page.settle(); assert.deepEqual(page.news(), ['b']); assert.deepEqual((await open(null)).news(), [], 'a guest has lost nothing');
});

if (ALPHA) test('all the same at 1.0.0', async () => {
  const { spawnSync } = await import('node:child_process'), { NODE_TEST_CONTEXT: _, ...env } = process.env, r = spawnSync(process.execPath, ['--import', 'tsx', '--import', 'data:text/javascript,globalThis.__VERSION__="1.0.0"', '--test-reporter=tap', import.meta.filename], { encoding: 'utf8', env }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /# pass 5/);
});
