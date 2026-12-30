import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CLAIM_MINUTES } from '@bitlets/shared';
import { en } from '../../client/src/i18n/en.ts';
import { es } from '../../client/src/i18n/es.ts';
import { readConfig } from '../src/config.ts';
import { LEGAL_LANGUAGES, LEGAL_PAGES, createLegal, languageOf, type LegalLanguage, type LegalPage } from '../src/legal/index.ts';
import { startServer, type RunningServer } from '../src/server.ts';
import { QuickPasswords } from './quick-passwords.ts';

const HOST = { SERVER_NAME: 'Isla de pruebas', OPERATOR_NAME: 'Marina Ejemplo', OPERATOR_CONTACT: 'hola@example.com', HOSTING_PROVIDER: 'Hosting de Ejemplo', SERVER_COUNTRY: 'de', BACKUP_DAYS: '14', LOG_DAYS: '7' };
const NOWHERE = join(import.meta.dirname, 'nowhere');
const read = (page: LegalPage, l: LegalLanguage, env: Record<string, string> = HOST) => createLegal(readConfig(env, NOWHERE))(`/legal/${page}`, new URLSearchParams({ lang: l }))!.body;
/** What people read, without the marks. */
const plain = (html: string) => /<main[^>]*>([\s\S]*)<\/main>/.exec(html)![1]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const every = (check: (page: LegalPage, l: LegalLanguage) => void) => { for (const p of LEGAL_PAGES) for (const l of LEGAL_LANGUAGES) check(p, l); };

test('without the browser saying otherwise, the language is the first one that we have', () => {
  assert.deepEqual(['es-ES,es;q=0.9,en;q=0.8', 'en-GB,en;q=0.9,es;q=0.8', 'fr-FR,fr;q=0.9,es;q=0.5,en;q=0.4', 'en;q=0.2, es-419;q=0.7', 'de', 'es;q=0', '*', ''].map((a) => languageOf(a)), ['es', 'en', 'es', 'es', 'en', 'en', 'en', 'en']);
});

test('the pages say what the settings say', () => {
  every((p, l) => { const text = plain(read(p, l)); if (p !== 'notice') assert.match(text, /Marina Ejemplo/); assert.match(text, /hola@example\.com/); assert.doesNotMatch(text, /undefined|null|NaN|\$\{|\{\w+\}/, `${p} ${l}`); });
  const privacy = plain(read('privacy', 'es')); for (const said of ['2 años', '14 días', '7 días', 'Alemania', 'Hosting de Ejemplo']) assert.ok(privacy.includes(said), said);
  assert.match(plain(read('privacy', 'en', { ...HOST, INACTIVE_ACCOUNT_DAYS: '365', TELEMETRY_DAYS: '90' })), /1 year without using it.*If we told you longer.*kept for 90 days/); assert.doesNotMatch(plain(read('privacy', 'en')), /told you longer/);
  assert.match(plain(read('terms', 'en', { ...HOST, MINIMUM_AGE: '16', ALLOW_SIGNUP: 'false' })), /at least 16,.*does not take new accounts/);
  const without = plain(read('privacy', 'es', { ...HOST, BACKUP_DAYS: '0', LOG_DAYS: '0' })); assert.match(without, /No hay: si el servidor se estropea/); assert.match(without, /Ninguno guarda tu dirección IP/);
  assert.match(plain(read('notice', 'es', { ...HOST, OPERATOR_DETAILS: 'NIF 00000000T' })), /Otros datos NIF 00000000T/); assert.doesNotMatch(plain(read('notice', 'es')), /Otros datos/);
  assert.match(plain(read('privacy', 'es', { ...HOST, SERVER_COUNTRY: 'US' })), /Estados Unidos.* fuera del Espacio Económico Europeo/); assert.doesNotMatch(plain(read('privacy', 'es')), /fuera del Espacio/);
  assert.match(plain(read('privacy', 'es', { ...HOST, SOURCE_URL: 'https://example.com/mine' })), /versión cambiada/); assert.doesNotMatch(plain(read('privacy', 'es')), /versión cambiada/);
});

test('what the host has not said is not made up', () => {
  const nothing = plain(read('privacy', 'es', {})); assert.match(nothing, /no ha dicho cómo se llama ni cómo escribirle/); assert.match(nothing, /no ha dicho cuánto tiempo/); assert.match(nothing, /no ha dicho en qué país está/); assert.match(nothing, /un tiempo que quien lleva el servidor no ha dicho/);
  assert.equal(plain(read('notice', 'en', {})).match(/have not said/g)?.length, 2); every((p, l) => assert.doesNotMatch(read(p, l, {}), /mailto:|If you write|Si escribes/));
  assert.match(plain(read('privacy', 'es', { OPERATOR_NAME: 'Marina Ejemplo' })), /no ha dicho cómo escribirle/); assert.match(plain(read('privacy', 'es', { OPERATOR_CONTACT: 'hola@example.com' })), /Su contacto es hola@example\.com/);
});

test('the law gets what it asks for: the right to object apart, the periods to answer and who else has the data', () => {
  const [a, b] = [read('privacy', 'en'), read('privacy', 'es')]; assert.match(a, /<\/h2>\n<p><b>You can object<\/b>/); assert.match(b, /<\/h2>\n<p><b>Puedes oponerte<\/b>/);
  assert.match(plain(a), /a month at most.*two more.*within the first.*three years at most/); assert.match(plain(b), /un mes como mucho.*dos más.*dentro del primero.*tres años como mucho/); assert.match(plain(a), /Your messages, because.*6\.1\.c/); assert.match(plain(b), /Tus mensajes, porque.*6\.1\.c/);
  for (const [l, company] of [['en', /That company handles the data/], ['es', /Esa empresa trata los datos/]] as const) { assert.match(read('privacy', l), company); assert.doesNotMatch(read('privacy', l, { ...HOST, HOSTING_PROVIDER: '' }), company); assert.doesNotMatch(read('privacy', l, {}), /6\.1\.c/); }
});

test('settings cannot put marks in a page, and wrong ones are refused', () => {
  every((p, l) => assert.doesNotMatch(read(p, l, { SERVER_NAME: '<script>', OPERATOR_NAME: '<img src=x>', OPERATOR_CONTACT: 'javascript:alert(1)', OPERATOR_DETAILS: '"><b>', HOSTING_PROVIDER: '<i>', SOURCE_URL: 'https://example.com/"onclick="x' }), /<script|<img|<i>|"><b>|href="javascript|"onclick/));
  for (const bad of [{ SERVER_COUNTRY: 'Spain' }, { BACKUP_DAYS: 'two weeks' }, { INACTIVE_ACCOUNT_DAYS: '800' }, { MINIMUM_AGE: '5' }]) assert.throws(() => readConfig(bad, ''), /Expected|has to be a whole number/);
});

test('both languages tell the same', () => {
  const shape = (html: string) => [...html.matchAll(/<(h1|h2|p|li|dt|dd|b|code)\b/g)].map((m) => m[1]).join(' '), figures = (html: string) => (plain(html).match(/\d[\d.,]*\d|\d/g) ?? []).map((n) => n.replace(/[.,]/g, '')).sort();
  for (const p of LEGAL_PAGES) for (const env of [HOST, {}]) { const [a, b] = [read(p, 'en', env), read(p, 'es', env)]; assert.equal(shape(b), shape(a), p); assert.deepEqual(figures(b), figures(a), p); }
});

test('privacy takes about three minutes', () => { for (const l of LEGAL_LANGUAGES) { const words = plain(read('privacy', l)).split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length; assert.ok(words < 730, `${words} words in ${l}`); } });

test('the rights are where the page says, with the names of the game', () => {
  for (const [l, x] of [['en', en], ['es', es]] as const) {
    const text = plain(read('privacy', l)).replace(/ ([,.])/g, '$1'), a = x.account;
    for (const way of [[x.tabAccount, a.data, a.download], [x.tabAccount, x.name, a.change], [x.tabAccount, a.progress, a.startOver], [x.tabAccount, a.remove, a.removeDo], [x.tabAccount, x.tabRanking, a.hideMe]]) assert.ok(text.includes(`${way.join(', ')}.`), way.join(', '));
    assert.ok(text.includes(x.tabBit));
  }
});

/* ---------- Against a running server ---------- */
let server: RunningServer, base = '', time = Date.now(); const dir = mkdtempSync(join(tmpdir(), 'bitlets-legal-'));
before(async () => { server = await startServer(readConfig({ ...HOST, PORT: '0', DATA_DIR: dir, SIGNUPS_PER_HOUR: '100' }, NOWHERE), { passwords: new QuickPasswords(), now: () => time }); base = `http://localhost:${server.port}`; });
after(async () => { await server.close(); rmSync(dir, { recursive: true }); });

test('they open without an account or JavaScript', async () => {
  for (const p of LEGAL_PAGES) {
    const r = await fetch(`${base}/legal/${p}`, { headers: { 'accept-language': 'es-ES,es;q=0.9' } }), html = await r.text();
    assert.equal(r.status, 200); assert.match(r.headers.get('content-type')!, /^text\/html/); assert.equal(r.headers.get('content-language'), 'es'); assert.equal(r.headers.get('set-cookie'), null); assert.ok(r.headers.get('content-security-policy'));
    assert.match(html, /<html lang="es">/); assert.doesNotMatch(html, /<script/); assert.match(html, new RegExp(`href="/legal/${p}\\?lang=en" lang="en"`));
    assert.equal(await (await fetch(`${base}/legal/${p}`, { method: 'HEAD' })).text(), ''); assert.match(await (await fetch(`${base}/legal/${p}/?lang=en`, { headers: { 'accept-language': 'es' } })).text(), /<html lang="en">/);
  }
  assert.equal((await fetch(`${base}/legal/other`)).status, 404); assert.equal((await fetch(`${base}/legalese`)).status, 404);
});

test('the periods on the page are the ones of the server', async () => {
  const send = async (method: string, path: string, body: object, cookie = '') => fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) });
  const DAY = 86_400_000, password = 'nubes-verdes-42', r = await send('POST', '/api/signup', { name: 'Zarapito', password, keep: true }), cookie = r.headers.get('set-cookie')!;
  assert.match(cookie, new RegExp(`^bitlets_session=.*Max-Age=${60 * 86_400}`)); const mine = cookie.split(';')[0]!;
  assert.equal((await send('PUT', '/api/me/name', { name: 'Correlimos', password }, mine)).status, 200); const { previousUntil } = (await (await send('POST', '/api/me/recovery', { password }, mine)).json()) as { previousUntil: number }; assert.equal(previousUntil - time, 7 * DAY);
  const data = (await (await fetch(`${base}/api/me/export`, { headers: { cookie: mine } })).json()) as { reserved_names: { until: number }[] }; assert.equal(data.reserved_names[0]!.until - time, 30 * DAY); assert.equal(CLAIM_MINUTES, 15);
  const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); for (let i = 0; i < 25; i++) db.prepare("INSERT INTO accounts (name, password, recovery, created, tokens, look, last_match) VALUES (?, '', '', 0, ?, '{}', 0)").run(`rich_${i}`, i + 1); db.close();
  assert.equal(((await (await fetch(`${base}/api/leaderboard`)).json()) as unknown[]).length, 20);
});

test('a server set up with the guide starts with nothing filled in', () => {
  const env = Object.fromEntries(readFileSync(join(import.meta.dirname, '../../../deploy/bitlets.env'), 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])), text = plain(read('privacy', 'en', env));
  assert.match(text, /has not said their name or how to write to them/); assert.match(text, /None of them keeps your IP address/);
});

test('the guide for hosts leaves out no table and no column', () => {
  const guide = readFileSync(join(import.meta.dirname, '../../../docs/privacy.md'), 'utf8'), inventory = guide.slice(guide.indexOf('## What the game stores'), guide.indexOf('## Your record of processing activities')), db = new DatabaseSync(join(dir, 'bitlets.sqlite'), { readOnly: true });
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]) {
    const row = inventory.split('\n').find((l) => l.startsWith(`| \`${name}\``)) ?? (name === 'sqlite_sequence' ? inventory : ''); assert.ok(row, `docs/privacy.md does not mention the table ${name}`); if (name === 'sqlite_sequence') continue;
    for (const c of db.prepare(`SELECT name FROM pragma_table_info('${name}')`).all() as { name: string }[]) assert.ok(c.name === 'account' || row.includes(`\`${c.name}\``), `docs/privacy.md does not mention ${name}.${c.name}`);
  }
  db.close();
});
