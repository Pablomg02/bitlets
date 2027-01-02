import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CLAIM_MINUTES } from '@bitlets/shared';
import { en } from '../../client/src/i18n/en.ts';
import { es } from '../../client/src/i18n/es.ts';
import { SUGGESTION } from '@bitlets/shared';
import { readConfig } from '../src/config.ts';
import { CLOUDFLARE, LEGAL_LANGUAGES, LEGAL_PAGES, createLegal, languageOf, type LegalLanguage, type LegalPage } from '../src/legal/index.ts';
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
  const without = plain(read('privacy', 'es', { ...HOST, BACKUP_DAYS: '0', LOG_DAYS: '0' })); assert.match(without, /No hay: si el servidor se estropea/); assert.doesNotMatch(without, /número de tu cuenta/); assert.match(privacy, /número de tu cuenta, sin tu nombre, se queda hasta que ninguna la tenga/); assert.match(without, /Ninguno guarda tu dirección IP/);
  assert.match(plain(read('notice', 'es', { ...HOST, OPERATOR_DETAILS: 'NIF 00000000T' })), /Otros datos NIF 00000000T/); assert.doesNotMatch(plain(read('notice', 'es')), /Otros datos/);
  assert.match(plain(read('privacy', 'es', { ...HOST, SERVER_COUNTRY: 'US' })), /Estados Unidos.* fuera del Espacio Económico Europeo/); assert.doesNotMatch(plain(read('privacy', 'es')), /fuera del Espacio/);
  assert.match(plain(read('privacy', 'es', { ...HOST, SOURCE_URL: 'https://example.com/mine' })), /versión cambiada/); assert.doesNotMatch(plain(read('privacy', 'es')), /versión cambiada/);
});

test('suggestions are only there when the server takes them, for as long as they are kept', () => {
  const says = { en: /suggestions|send us an idea/i, es: /sugerencias|mandas una idea/i }; assert.equal(SUGGESTION.days, 365, 'the page says a year');
  every((p, l) => { assert.doesNotMatch(plain(read(p, l)), says[l], `${p} ${l}`); const text = plain(read(p, l, { ...HOST, SUGGESTIONS: 'true' })); assert.equal(says[l].test(text), p !== 'notice', `${p} ${l}`); if (p === 'privacy') assert.match(text, l === 'es' ? /1 año , o hasta que borres tu cuenta/ : /1 year , or until you delete your account/); });
});

test('what the host has not said is not made up', () => {
  const nothing = plain(read('privacy', 'es', {})); assert.match(nothing, /no ha dicho cómo se llama ni cómo escribirle/); assert.match(nothing, /no ha dicho cuánto tiempo/); assert.match(nothing, /no ha dicho en qué país está/); assert.match(nothing, /un tiempo que quien lleva el servidor no ha dicho/);
  assert.equal(plain(read('notice', 'en', {})).match(/have not said/g)?.length, 2); every((p, l) => assert.doesNotMatch(read(p, l, {}), /mailto:|If you write|Si escribes/));
  assert.match(plain(read('privacy', 'es', { OPERATOR_NAME: 'Marina Ejemplo' })), /no ha dicho cómo escribirle/); assert.match(plain(read('privacy', 'es', { OPERATOR_CONTACT: 'hola@example.com' })), /Su contacto es hola@example\.com/);
});

test('the right to object stands apart, and says how', () => {
  const said = (l: LegalLanguage, env: Record<string, string>) => /<\/h2>\n<p>(<b>(?:You can object|Puedes oponerte)[^]*?)<\/p>/.exec(read('privacy', l, env))![1]!.replace(/<[^>]+>/g, '');
  assert.equal(said('en', HOST), 'You can object at any time to what we do for a legitimate interest, for reasons of your own situation. Write to hola@example.com.');
  assert.equal(said('es', HOST), 'Puedes oponerte en cualquier momento a lo que hacemos por un interés legítimo, por motivos de tu situación particular. Escribe a hola@example.com.');
  assert.match(said('en', {}), /Except for the ranking, that takes a contact/); assert.match(said('es', {}), /Salvo para la clasificación, hace falta un contacto/);
  assert.match(plain(read('privacy', 'en')), /Limit its use Write to hola@example\.com/); assert.match(plain(read('privacy', 'es')), /Limitar su uso Escribe a hola@example\.com/);
});

test('messages: why they are kept, for how long and who else has them', () => {
  const [a, b] = [plain(read('privacy', 'en')), plain(read('privacy', 'es'))];
  assert.match(a, /What you write to us about your data, because the law makes us answer and prove it \(6\.1\.c\)\..*and answering other messages\./); assert.match(b, /Lo que nos escribas sobre tus datos, porque la ley obliga a contestarlo y a demostrarlo \(6\.1\.c\)\..*y contestar a los demás mensajes\./);
  assert.match(a, /takes a month at most\. If it is complicated it can take two more, and we will tell you within the first\. Your message is kept for three years at most\./); assert.match(b, /tarda un mes como mucho\. Si es complicado puede tardar dos más, y te avisaremos dentro del primero\. Tu mensaje se guarda tres años como mucho\./);
  for (const [l, mail] of [['en', /company that handles our email/], ['es', /empresa que lleva nuestro correo/]] as const) { assert.match(read('privacy', l), mail); for (const OPERATOR_CONTACT of ['https://example.com/me', '']) assert.doesNotMatch(read('privacy', l, { ...HOST, OPERATOR_CONTACT }), mail); assert.doesNotMatch(read('privacy', l, {}), /6\.1\.c|other messages|demás mensajes/); }
});

test('who else has the data is only said when it is known', () => {
  for (const [l, company, nobody] of [['en', /That company handles the data only to run the machine\./, /Nobody else gets anything unless a law requires it\./], ['es', /Esa empresa trata los datos solo para que la máquina funcione\./, /Nadie más recibe nada, salvo que una ley obligue\./]] as const) {
    assert.match(read('privacy', l), company); assert.match(read('privacy', l), nobody); const own = read('privacy', l, { ...HOST, HOSTING_PROVIDER: '' }); assert.doesNotMatch(own, company); assert.match(own, nobody); assert.doesNotMatch(read('privacy', l, {}), nobody);
  }
});

test('while the game is an alpha the terms say that progress may go, and nothing else changes', () => {
  const at = (page: LegalPage, l: LegalLanguage, version: string) => plain(createLegal(readConfig(HOST, NOWHERE), undefined, version)(`/legal/${page}`, new URLSearchParams({ lang: l }))!.body);
  for (const [l, says] of [['en', ' While the game is in alpha, we may set everyone’s progress back to zero. We will say so first in the game.'], ['es', ' Mientras el juego esté en alfa, podemos poner a cero el progreso de todos. Avisaremos antes en el juego.']] as const) {
    for (const v of ['0.1.0', 'dev']) { const text = at('terms', l, v); assert.ok(text.includes(says), `${l} ${v}`); assert.equal(text.replace(says, '').replace(/\s+/g, ' '), at('terms', l, '1.0.0')); } for (const p of ['privacy', 'notice'] as const) assert.equal(at(p, l, '0.1.0'), at(p, l, '1.0.0'));
  }
});

test('the company in front of the server is named, and nothing that it makes untrue is said', () => {
  for (const [l, first, top, others, ours, here, cookie, nobody, we, opens] of [
    ['en', 'Your connection goes through Cloudflare, which can see all that you send and get, password included, and your IP address.', 'Everything goes through Cloudflare, which can see it.', /goes to no other/, 'None of ours keeps your IP address.', 'Here, only in memory', 'Cloudflare may add its own against attacks, such as __cf_bm', /Nobody else gets/, 'We give nothing to anybody else unless a law requires it.', 'If it opens the encryption, it can also see what you send'],
    ['es', 'Tu conexión pasa por Cloudflare, que puede ver todo lo que envías y recibes, contraseña incluida, y tu dirección IP.', 'Todo pasa por Cloudflare, que puede verlo.', /no llega a ningún otro/, 'Ninguno de los nuestros guarda tu dirección IP.', 'Aquí, solo en memoria', 'Cloudflare puede añadir las suyas contra los ataques, como __cf_bm', /Nadie más recibe/, 'Nosotros no damos nada a nadie más, salvo que una ley obligue.', 'Si abre el cifrado, también puede ver lo que envías'],
  ] as const) {
    const before = { ...HOST, LOG_DAYS: '0' }, without = plain(read('privacy', l, before)), html = read('privacy', l, { ...before, NETWORK_PROVIDER: 'Cloudflare' }), text = plain(html); for (const said of [first, top, ours, here, cookie, we]) { assert.ok(text.includes(said), said); assert.ok(!without.includes(said), said); }
    for (const untrue of [others, nobody]) { assert.match(without, untrue); assert.doesNotMatch(text, untrue); } assert.match(text, /otras empresas|other companies/); assert.match(text, /Estados Unidos|United States/); assert.match(text, /Marco de Privacidad de Datos|Data Privacy Framework/); for (const to of Object.values(CLOUDFLARE)) assert.ok(html.includes(`href="${to}"`)); assert.ok(!text.includes(opens)); assert.doesNotMatch(without, /Cloudflare|__cf/);
    // What is known of one company is not said of another, which may not even see what goes through it.
    const other = read('privacy', l, { ...before, NETWORK_PROVIDER: 'Red <b>& Co' }); assert.ok(other.includes('Red &lt;b&gt;&amp; Co') && plain(other).includes(opens) && plain(other).includes(we)); assert.doesNotMatch(other, /cloudflare|__cf_bm|Estados Unidos|United States|que puede verl?o|which can see/i);
  }
});

test('settings cannot put marks in a page, and wrong ones are refused', () => {
  every((p, l) => assert.doesNotMatch(read(p, l, { SERVER_NAME: '<script>', OPERATOR_NAME: '<img src=x>', OPERATOR_CONTACT: 'javascript:alert(1)', OPERATOR_DETAILS: '"><b>', HOSTING_PROVIDER: '<i>', NETWORK_PROVIDER: '<i>', SOURCE_URL: 'https://example.com/"onclick="x' }), /<script|<img|<i>|"><b>|href="javascript|"onclick/));
  for (const bad of [{ SERVER_COUNTRY: 'Spain' }, { BACKUP_DAYS: 'two weeks' }, { INACTIVE_ACCOUNT_DAYS: '800' }, { MINIMUM_AGE: '5' }]) assert.throws(() => readConfig(bad, ''), /Expected|has to be a whole number/);
});

test('both languages tell the same', () => {
  const shape = (html: string) => [...html.matchAll(/<(h1|h2|p|li|dt|dd|b|code)\b/g)].map((m) => m[1]).join(' '), figures = (html: string) => (plain(html).match(/\d[\d.,]*\d|\d/g) ?? []).map((n) => n.replace(/[.,]/g, '')).sort();
  for (const p of LEGAL_PAGES) for (const env of [HOST, {} as Record<string, string>, { ...HOST, NETWORK_PROVIDER: 'Cloudflare' }, { NETWORK_PROVIDER: 'Otra' }]) { const [a, b] = [read(p, 'en', env), read(p, 'es', env)]; assert.equal(shape(b), shape(a), p); assert.deepEqual(figures(b), figures(a), p); }
});

test('privacy takes less than four minutes, or four and a half with a company in front', () => { for (const l of LEGAL_LANGUAGES) for (const [NETWORK_PROVIDER, most] of [['', 895], ['Cloudflare', 1000]] as const) { const words = plain(read('privacy', l, { ...HOST, NETWORK_PROVIDER })).split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length; assert.ok(words < most, `${words} words in ${l}`); } });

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
  assert.equal((await send('PUT', '/api/me/name', { name: 'Correlimos', password }, mine)).status, 200); await send('POST', '/api/me/recovery', { password }, mine); const { previousUntil } = (await (await send('POST', '/api/me/recovery', { password }, mine)).json()) as { previousUntil: number }; assert.equal(previousUntil - time, 7 * DAY);
  const data = (await (await fetch(`${base}/api/me/export`, { headers: { cookie: mine } })).json()) as { reserved_names: { until: number }[] }; assert.equal(data.reserved_names[0]!.until - time, 30 * DAY); assert.equal(CLAIM_MINUTES, 15);
  const db = new DatabaseSync(join(dir, 'bitlets.sqlite')); for (let i = 0; i < 25; i++) db.prepare("INSERT INTO accounts (name, password, recovery, created, tokens, look) VALUES (?, '', '', 0, ?, '{}')").run(`rich_${i}`, i + 1); db.close();
  assert.equal(((await (await fetch(`${base}/api/leaderboard`)).json()) as unknown[]).length, 20);
});

test('a server set up with the guide starts with nothing filled in', () => {
  const env = Object.fromEntries(readFileSync(join(import.meta.dirname, '../../../deploy/bitlets.env'), 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])), text = plain(read('privacy', 'en', env));
  assert.match(text, /has not said their name or how to write to them/); assert.match(text, /None of them keeps your IP address/); assert.match(text, /What you delete stays in them for 14 days/);
});

test('the guide for hosts leaves out no table and no column', () => {
  const guide = readFileSync(join(import.meta.dirname, '../../../docs/privacy.md'), 'utf8'), inventory = guide.slice(guide.indexOf('## What the game stores'), guide.indexOf('## Your record of processing activities')), db = new DatabaseSync(join(dir, 'bitlets.sqlite'), { readOnly: true });
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]) {
    const row = inventory.split('\n').find((l) => l.startsWith(`| \`${name}\``)) ?? (name === 'sqlite_sequence' ? inventory : ''); assert.ok(row, `docs/privacy.md does not mention the table ${name}`); if (name === 'sqlite_sequence') continue;
    for (const c of db.prepare(`SELECT name FROM pragma_table_info('${name}')`).all() as { name: string }[]) assert.ok(c.name === 'account' || row.includes(`\`${c.name}\``), `docs/privacy.md does not mention ${name}.${c.name}`);
  }
  db.close();
});
