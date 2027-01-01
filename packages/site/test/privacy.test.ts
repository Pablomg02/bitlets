import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TAKEN, pages, type Settings } from '../src/pages.ts';
import { PAGES, SAID, type Said } from '../src/privacy/index.ts';
import { GITHUB_PAGES, LANGUAGES, PLAY, folder } from '../src/site.ts';

const root = join(import.meta.dirname, '../../..'), read = (file: string) => readFileSync(join(root, file), 'utf8');
const notice = (l: (typeof LANGUAGES)[number], said: Settings = {}) => pages(false, said).find((p) => p.path === folder(l, 'privacy'))!.html;
const ALL: Said = { OPERATOR_NAME: 'Marina <Ejemplo>', OPERATOR_CONTACT: 'hello@example.com', HOSTING_PROVIDER: 'Example Hosting', SERVER_COUNTRY: 'DE', LOG_DAYS: '0' };

test('the notice names who runs the website, and says so when it does not know', () => {
  for (const l of LANGUAGES) {
    const html = notice(l, ALL); for (const part of ['<strong>Marina &lt;Ejemplo&gt;</strong>', 'href="mailto:hello@example.com"', 'Example Hosting', l === 'es' ? 'Alemania' : 'Germany']) assert.ok(html.includes(part), `${l}: ${part}`);
    const law = l === 'es' ? 'La ley le pide las dos cosas' : 'The law asks for both'; assert.ok(!html.includes(law)); assert.ok(notice(l).includes(law)); assert.ok(notice(l, { ...ALL, OPERATOR_CONTACT: '' }).includes(law));
    assert.match(notice(l, { ...ALL, SERVER_COUNTRY: 'US' }), /Espacio Económico Europeo|European Economic Area/); assert.doesNotMatch(html, /Espacio Económico Europeo|European Economic Area/);
  }
});

test('it only says that addresses are not written down when that is what the host has said', () => {
  for (const l of LANGUAGES) { const none = l === 'es' ? 'no la apunta' : 'does not write it down'; assert.ok(notice(l, ALL).includes(none)); for (const LOG_DAYS of ['', '30']) assert.ok(!notice(l, { ...ALL, LOG_DAYS }).includes(none), LOG_DAYS); assert.match(notice(l, { ...ALL, LOG_DAYS: '30' }), /<strong>30 (días|days)<\/strong>/); }
});

test('it says who else receives the data, and only names a company if there is one', () => {
  for (const l of LANGUAGES) { const company = l === 'es' ? 'Esa empresa trata' : 'That company handles'; assert.ok(notice(l, ALL).includes(company)); assert.ok(!notice(l, { ...ALL, HOSTING_PROVIDER: '' }).includes(company)); const mail = l === 'es' ? 'proveedor de correo' : 'email provider'; assert.ok(notice(l, ALL).includes(mail)); assert.ok(!notice(l, { ...ALL, OPERATOR_CONTACT: 'https://example.com' }).includes(mail)); }
});

test('a company in front of the server is named, and what it makes untrue is not said', () => {
  for (const l of LANGUAGES) {
    const main = (said: Settings) => /<div class="text" id="text">([^]*?)<\/article>/.exec(notice(l, said))![1]!, without = main(ALL), html = main({ ...ALL, NETWORK_PROVIDER: 'Cloudflare' }), cookies = l === 'es' ? '<strong>Cookies nuestras.</strong>' : '<strong>Cookies of our own.</strong>', nobody = l === 'es' ? 'Nadie más recibe' : 'Nobody else receives', we = l === 'es' ? 'Quien lleva la web no da los de tu visita a nadie más' : 'Whoever runs the website gives nothing of your visit to anybody else';
    for (const said of [cookies, we, '<code>__cf_bm</code>', 'cloudflare-customer-dpa']) { assert.ok(html.includes(said), said); assert.ok(!without.includes(said), said); } assert.ok(without.includes(nobody) && !html.includes(nobody)); assert.match(html, /otras empresas|other companies/); assert.doesNotMatch(without, /Cloudflare|__cf/i);
    const other = main({ ...ALL, NETWORK_PROVIDER: 'Otra <i>' }); assert.ok(other.includes('Otra &lt;i&gt;')); assert.doesNotMatch(other, /cloudflare|__cf/i);
    // What GitHub sees when there is a proxy in front of it is not what the page says.
    assert.throws(() => notice(l, { ...ALL, HOSTING_PROVIDER: PAGES, NETWORK_PROVIDER: 'Cloudflare' }), /cannot go with HOSTING_PROVIDER=GitHub Pages/); assert.ok(notice(l, { ...ALL, HOSTING_PROVIDER: PAGES, NETWORK_PROVIDER: ' ' }));
  }
});

test('on GitHub Pages it says that GitHub writes addresses down, and nothing about the settings of a server', () => {
  for (const l of LANGUAGES) {
    const said = { ...ALL, HOSTING_PROVIDER: PAGES }, html = notice(l, said); assert.ok(html.includes(GITHUB_PAGES) && html.includes('hello@example.com'));
    for (const other of [l === 'es' ? 'Alemania' : 'Germany', l === 'es' ? 'no la apunta' : 'does not write it down', l === 'es' ? 'decide sobre estos datos' : 'decides about this data']) assert.ok(!html.includes(other), other);
    assert.ok(!notice(l, ALL).includes(GITHUB_PAGES)); assert.ok(html.includes('legal/privacy')); assert.ok(!notice(l, { ...said, COMING_SOON: 'true' }).includes('legal/privacy'));
  }
});

test('every page links to it, and it links to the one of the game', () => {
  for (const { path, html } of pages()) assert.match(html, /<footer>.*href="[^"]*privacy\/"|<footer>.*href="\.\/" aria-current/s, path);
  for (const l of LANGUAGES) assert.ok(notice(l).includes(`href="${PLAY}legal/privacy?lang=${l}"`));
});

test('what it says is true: nothing is stored in the browser, asked of others or written down by the proxy', () => {
  const out = mkdtempSync(join(tmpdir(), 'bitlets-site-'));
  try {
    execFileSync(process.execPath, ['--import', 'tsx', join(import.meta.dirname, '../build.ts'), `--out=${out}`], { stdio: 'ignore' });
    const files = readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(html|js|css)$/.test(f)); assert.ok(files.some((f) => f.includes('live-')));
    for (const f of files) {
      const text = readFileSync(join(out, f), 'utf8');
      if (f.endsWith('.html')) { assert.doesNotMatch(text, /<(form|input|iframe)\b|\bsrc(set)?="https?:|<link rel="(stylesheet|preload|icon)" href="https?:/, f); continue; }
      assert.doesNotMatch(text, /localStorage|sessionStorage|indexedDB|cookieStore|document\.cookie|sendBeacon|serviceWorker|caches\.open|new WebSocket|XMLHttpRequest|@import|url\(["']?https?:/, f);
    }
  } finally { rmSync(out, { recursive: true, force: true }); }
  const site = read('packages/site/deploy/site.caddy'), proxy = read('deploy/Caddyfile');
  // The whole policy: it is what stops a page from asking anything of other hosts.
  assert.ok(site.includes(`"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"`)); assert.doesNotMatch(site, /^\s*log\b|set-cookie/im);
  assert.equal(proxy.match(/^\s*log\b/gm)?.length, 1, 'only the one at the top, which is about failures'); assert.match(proxy, /^\{[^]*?\n\tlog \{[^]*?\n\}/); assert.ok(proxy.includes('error regexp `->\\S*\\d` `->(hidden)`'));
  for (const field of ['request>remote_ip', 'request>client_ip', 'request>headers', 'remote_ip', 'remote_addr', 'user_agent']) assert.ok(proxy.includes(`\t${field} delete`), field);
});

test('the image takes the same settings as the game', () => {
  const image = read('packages/site/deploy/Containerfile'), game = read('deploy/bitlets.env');
  for (const name of TAKEN) assert.ok(image.includes(`ARG ${name}\n`), name); for (const name of [...SAID, 'DOMAIN']) assert.ok(game.includes(`\n${name}=`), name);
  assert.match(game, /^LOG_DAYS=0$/m);
});
