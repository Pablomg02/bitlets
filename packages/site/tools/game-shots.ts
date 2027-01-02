/**
 * Takes the screenshots of the real game used in the guide, in both languages. It starts its own server with a temporary database:
 *   VERSION=0.1.0 npm run build && CHROME=/path/to/chrome npx -p playwright-core -p tsx tsx packages/site/tools/game-shots.ts
 * The version is in the picture of the menu. PLAYWRIGHT can point to an existing copy of playwright-core.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STEPS, replay, type Bit } from '@bitlets/shared';
import { DIARIES } from '../../shared/src/diaries.ts';
import { readConfig } from '../../server/src/config.ts';
import { startServer } from '../../server/src/server.ts';

const here = import.meta.dirname, out = join(here, '../public/guide');
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--headless=new', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] });
const LOOK = { shape: 'pill', color: 0, eyes: 'dots', hat: 'astronaut' };
const HOUSE = { diary: 6, tokens: 9000 };
const COLLECTION = ['shotgun:stock', 'shotgun:mint', 'shotgun:glitch', 'rifle:stock', 'raygun:stock', 'raygun:firewall'];

/** Somewhere it is noon now: the sky behind the menu follows the clock. */
const off = 12 - new Date().getUTCHours(), NOON = `Etc/GMT${off > 0 ? '-' : '+'}${Math.abs(off)}`;

/** The window is wide enough for the bar to be in the middle. The pictures are drawn smaller. */
async function shoot(language: 'en' | 'es') {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-guide-')), server = await startServer(readConfig({ PORT: '0', DATA_DIR: dir }, join(here, '../../client/dist'))), base = `http://localhost:${server.port}`;
  const page = await browser.newPage({ viewport: { width: 1440, height: 855 }, locale: language, timezoneId: NOON }), errors: string[] = [];
  page.setDefaultTimeout(8000); page.on('pageerror', (e: Error) => errors.push(e.message));
  const save = async (name: string) => { const png = await page.screenshot(); const webp: string = await page.evaluate(async (src: string) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = 1280; c.height = 760; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', 0.86); }, `data:image/png;base64,${png.toString('base64')}`); writeFileSync(join(out, `${name}-${language}.webp`), Buffer.from(webp.split(',')[1]!, 'base64')); console.log(`${name}-${language}.webp`); };
  await page.addInitScript((s: string) => localStorage.setItem('bitlets', s), JSON.stringify({ name: 'Nova', look: LOOK, weapon: 'pistol', abilities: ['dash', 'shield'], entry: 0, camera: 'low', names: true, shake: false, language, /* The menu has introduced everything already. */ met: STEPS }));
  // A throwaway account in the temporary database, with a password nobody keeps.
  const account = await page.request.post(`${base}/api/signup`, { data: { name: 'Nova', password: crypto.randomUUID(), look: LOOK }, headers: { origin: base } });
  if (!account.ok()) throw new Error(await account.text());
  const db = (server.accounts as any).db, { id } = db.prepare('SELECT id FROM accounts WHERE name = ?').get('Nova');
  db.prepare('UPDATE accounts SET tokens = 1840 WHERE id = ?').run(id); for (const item of COLLECTION) db.prepare('INSERT OR IGNORE INTO collection VALUES (?, ?, ?)').run(id, item, Date.now());
  // Somebody who has been here for a while, so the whole menu is open.
  for (const [stat, n] of [['uploads', 14], ['matches', 31]] as const) db.prepare('INSERT INTO totals VALUES (?, ?, ?)').run(id, stat, n);
  // A house that has already grown a little, built by the rules.
  const plot = replay(DIARIES[HOUSE.diary]!, HOUSE.tokens); db.prepare('INSERT INTO plots (account, house, things, next, waiting, at, spent, since, paint) VALUES (?, ?, ?, ?, 0, ?, 0, ?, ?)').run(id, plot.house, JSON.stringify(plot.things), plot.next, Date.now(), Date.now(), JSON.stringify(plot.paint));
  // Something to choose from, on both sides of the window to prepare.
  for (const [kind, item, skin, until, amount] of [['weapon', 'rifle', 'stock', 0, 1], ['weapon', 'shotgun', 'mint', Date.now() + 5 * 864e5, 1], ['armor', 'medium', 'stock', 0, 50], ['ability', 'repair', 'stock', 0, 1], ['patch', 'patch', 'stock', 0, 3], ['patch', 'smoke', 'stock', 0, 1], ['ammo', 'rifle', 'stock', 0, 60]] as const) db.prepare('INSERT INTO stored (account, kind, item, skin, since, until, amount) VALUES (?, ?, ?, ?, 0, ?, ?)').run(id, kind, item, skin, until, amount);
  await page.goto(base); await page.waitForTimeout(6000); await save('menu');
  // How to play, what to take and in. The second click of a double click does not count as an answer, so it waits.
  const choose = async (mode: 'king' | 'elimination') => { await page.locator('.menu .play').click(); await page.waitForTimeout(900); await page.locator(`.mode.${mode}`).click(); await page.waitForTimeout(900); };
  await page.locator('.menu .play').click(); await page.mouse.move(5, 400); await page.waitForTimeout(900); await save('modes'); await page.keyboard.press('Escape');
  await choose('king'); for (const item of ['.risky [data-item^=gun]', '.risky [data-item^=wear]', '[data-item="one patch"]', '[data-item="one patch"]']) await page.locator(item).first().click(); await page.mouse.move(5, 400); await page.evaluate(() => { document.querySelector('.sheet .face')!.scrollTop = 0; }); await page.waitForTimeout(700); await save('prepare');
  // None of it goes to the match of the other pictures.
  for (const item of ['.risky [data-item^=gun]', '.risky [data-item^=wear]', '[data-item="less patch"]', '[data-item="less patch"]']) await page.locator(item).first().click(); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.locator('.menu .lands button').nth(1).click(); await page.locator('.city button[data-go=live]').click(); await page.waitForTimeout(3000);
  await page.locator('.city .main').click(); await page.locator('.city button[data-go=whole]').click(); await page.waitForTimeout(2500); await save('city');
  await page.keyboard.press('Escape'); await page.waitForTimeout(2500); if (!await page.locator('.menu .play').isVisible()) { await page.goto(base); await page.waitForTimeout(2500); }
  await page.locator('.menu nav button').nth(2).click(); await page.locator('.tabs button').nth(1).click(); await page.waitForTimeout(700); await save('collection');
  await page.keyboard.press('Escape'); await choose('king'); await page.locator('[data-item=go]').click(); await page.waitForTimeout(1200);
  const player = () => { for (const room of server.rooms.rooms.values()) for (const p of room.players) if (p.account === id) return { room, b: p.bit as Bit }; throw new Error('Not playing'); };
  const { room, b } = player(), sim = room.sim, machine = sim.world.machines.find((m) => m.kind === 'hardware' && m.x > 12000 && m.y > 7000)!;
  const stage = () => { sim.bugs = sim.bugs.filter((q) => Math.hypot(q.x - b.x, q.y - b.y) > 1200); for (const o of sim.bits) if (o !== b && Math.hypot(o.x - b.x, o.y - b.y) < 1200) { o.x += 3000; if (o.x > 15000) o.x = 1500; } };
  Object.assign(b, { x: machine.x - 40, y: machine.y + 210, a: 0.3, tokens: 340, hp: 72, shield: 0, patches: ['patch', 'frost', 'smoke'], armor: { id: 'medium', points: 32 } }); b.weapon = b.found = { id: 'shotgun', skin: 'stock' }; b.ammo.shotgun = 10; stage(); sim.loot = []; sim.day = 0.1;
  await page.mouse.move(920, 370); await page.waitForTimeout(6200);
  // Something to look at: two leaks, some tokens on the ground and another bit.
  const leaks = sim.bugs.filter((q) => q.type === 'leak' && !q.gone).slice(0, 2), other = sim.bits.find((o) => o.bot)!; stage(); sim.bugs = [...sim.bugs.filter((q) => !leaks.includes(q)), ...leaks];
  leaks.forEach((q, i) => Object.assign(q, { x: b.x + 190 + i * 70, y: b.y + 90 - i * 60, homeX: b.x + 200, homeY: b.y + 50, target: null, rest: 9, a: 2.6 })); Object.assign(other, { x: b.x - 330, y: b.y - 40, tokens: 120, hp: 80, shield: 9, armor: { id: 'light', points: 18 } });
  for (let i = 0; i < 6; i++) sim.loot.push({ id: sim.id(), kind: 'token', value: 12, x: b.x - 40 + (i % 3) * 30, y: b.y + 130 + i * 9, toX: b.x - 40 + (i % 3) * 30, toY: b.y + 130 + i * 9, age: 1, group: 0 });
  sim.day = 0.1; b.hp = 72; await page.waitForTimeout(260); await save('hud');
  Object.assign(b, { x: machine.x + 45, y: machine.y + 70 }); stage(); await page.waitForTimeout(900); await page.keyboard.press('f'); await page.waitForTimeout(500); await save('shop');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200); sim.toggleUpload(b); b.upload!.done = b.upload!.total - 0.3; await page.waitForTimeout(1500); await save('uploaded');
  // An elimination that has been going on for a while: it does not wait for anybody else, and the edge goes past where they are.
  await page.goto(base); await page.waitForTimeout(2500); await choose('elimination'); await page.locator('[data-item=go]').click(); await page.waitForTimeout(1200); server.rooms.lobbies.public.starts = Date.now(); await page.waitForTimeout(1500);
  const last = player(), { b: me } = last, game = last.room.sim, { round } = game; if (!round) throw new Error('Not an elimination');
  const settle = () => { Object.assign(me, { x: machine.x - 40, y: machine.y + 210, a: 0.3, tokens: 210, hp: 84, shield: 0 }); game.day = 0.1; game.bugs = game.bugs.filter((q) => Math.hypot(q.x - me.x, q.y - me.y) > 1200); for (const o of game.bits) if (o !== me && Math.hypot(o.x - me.x, o.y - me.y) < 1200) o.x = 3000; };
  Object.assign(me, { patches: ['patch', 'smoke'], armor: { id: 'light', points: 16 } }); me.life.won = 210; me.weapon = me.found = { id: 'shotgun', skin: 'stock' }; me.ammo.shotgun = 10; settle();
  // Some have fallen already. What the game says about that and about the patch goes away while it waits.
  for (const o of game.bits.filter((q) => q.bot).slice(0, 11)) game.wiped(o); await page.mouse.move(920, 370); await page.waitForTimeout(7000); settle();
  // The second circle closes from the left of the picture to the right, and somebody runs from it.
  const [runs, waits] = game.bits.filter((q) => q.bot && !q.gone); Object.assign(runs!, { x: me.x - 300, y: me.y + 110, a: 0, tokens: 90, hp: 46, shield: 0 }); Object.assign(waits!, { x: me.x + 330, y: me.y + 60, a: 3, tokens: 130, hp: 90, shield: 0 });
  Object.assign(round, { stage: 1, moving: true, left: 21, from: { x: me.x + 4630, y: me.y, r: 5000 }, to: { x: me.x + 3100, y: me.y + 200, r: 2900 } });
  await page.waitForTimeout(800); await save('elimination');
  if (errors.length) console.log('errors', errors); await page.close(); await server.close(); rmSync(dir, { recursive: true, force: true });
}
try { await Promise.all([shoot('en'), shoot('es')]); } finally { await browser.close(); }
