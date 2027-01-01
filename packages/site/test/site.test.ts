import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { BOOKS, BRAND, STYLES, lost, pages } from '../src/pages.ts';
import { pictures } from '../src/landing/index.ts';
import { STOPS } from '../src/landing/stops.ts';
import { FONTS } from '../src/fonts.ts';
import { LANGUAGES, ORIGIN, PLAY, REPOSITORY, folder, placeFrom, relative, type Language } from '../src/site.ts';
import { PAGES } from '../src/privacy/index.ts';
import { guideIn, type ServerInfo } from '../../client/src/net/api.ts';

const FILES = new Set([...STYLES.map((name) => `assets/${name}`), 'assets/landing/page.js', 'assets/menu.js', ...FONTS.map(([, name]) => `assets/fonts/${name}`), ...BRAND.map((name) => `assets/brand/${name}`)]);
const all = pages(), known = new Set(all.map((p) => p.path));

test('every link and picture leads somewhere', () => {
  for (const { path, html } of all) for (const [, kind, url] of html.matchAll(/\b(href|src)="([^"]+)"/g)) {
    if (/^https:/.test(url!)) continue;
    if (url!.startsWith('#')) { assert.ok(html.includes(`id="${url!.slice(1)}"`), `${path}: ${url}`); continue; }
    const target = posix.join('/', path, url!).slice(1).replace(/\/$/, '');
    if (/^assets\/(guide|landing)\/.*webp$/.test(target)) assert.ok(existsSync(join(import.meta.dirname, '../public', target.replace('assets/', ''))), `${path}: ${target}`);
    else if (target.startsWith('assets/')) assert.ok(FILES.has(target), `${path}: ${target}`);
    else assert.ok(known.has(target), `${path}: ${kind} ${url}`);
  }
});

test('the game links to the guide where it is', () => { for (const l of LANGUAGES) { const path = new URL(guideIn({ guide: 'https://example.com' } as ServerInfo, l)!).pathname; assert.equal(path, `/${folder(l, 'guide')}/`); assert.ok(known.has(path.slice(1, -1))); } assert.equal(guideIn({ guide: '' } as ServerInfo, 'es'), null); assert.equal(guideIn(null, 'es'), null); });

test('no page has a script inside, because the security policy of the server would stop it', () => { for (const html of [...all.map((p) => p.html), lost()]) assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)|\son\w+="/); });

test('the page for wrong addresses works from anywhere', () => { for (const [, url] of lost().matchAll(/(?:href|src)="([^"]+)"/g)) { const target = url!.slice(1).replace(/\/$/, ''); assert.ok(url!.startsWith('/') && (known.has(target) || FILES.has(target)), url); } });

test('the build leaves every file the pages ask for', () => {
  const out = mkdtempSync(join(tmpdir(), 'bitlets-site-'));
  try {
    execFileSync(process.execPath, ['--import', 'tsx', join(import.meta.dirname, '../build.ts'), `--out=${out}`]);
    for (const file of [...FILES, '404.html', ...all.map((p) => join(p.path, 'index.html'))]) assert.ok(existsSync(join(out, file)), file);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('the stylesheet only asks for files the build copies', () => { for (const name of ['base.css', ...STYLES]) for (const [, url] of readFileSync(join(import.meta.dirname, '../src', name), 'utf8').matchAll(/url\(([^)]+)\)/g)) assert.ok(FILES.has(`assets/${url}`), url); });

test('the landing page has a picture for every stop, on wide and narrow screens', () => { for (const name of pictures) assert.ok(existsSync(join(import.meta.dirname, `../public/landing/${name}.webp`)), name); });

test('on a phone, every plate of the landing page fits between the menu and the pause button', () => {
  // Lines of text on a screen of 320x568, counting short: 28 letters fit in one, or 14 in a big title. The plate may take 60% of the height.
  const lines = (html: string, letters: number) => Math.ceil(html.replace(/<[^>]+>/g, '').replace(/&\w+;/g, '.').trim().length / letters), all = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}(?: [^>]*)?>(.*?)</${tag}>`, 'g'))].map(([, q]) => q!);
  for (const l of LANGUAGES) for (const env of [{}, { COMING_SOON: 'true' }]) {
    const html = pages(false, env).find((p) => p.path === folder(l))!.html, sections = html.split('<section ').slice(2).map((q) => q.split('</section>')[0]!); assert.equal(sections.length, STOPS.length - 1);
    for (const section of sections) {
      const id = /id="(\w+)"/.exec(section)![1], steps = section.split('<div class="step').slice(1); assert.equal(all(section, 'h2').length, 1, id); assert.ok(steps[0]!.includes('<h2'), `${l} ${id}: the title goes in the first plate`);
      for (const step of steps) {
        if (step.startsWith(' controls')) continue; // Not shown on touch screens.
        const buttons = all(step, 'a').length, text = step.replace(/<p class="go">.*?<\/p>/, ''), height = 48 + all(text, 'h2').reduce((n, q) => n + lines(q, 14) * 30 + 10, 0) + all(text, 'h3').length * 30 + all(text, 'p').reduce((n, q) => n + lines(q, 28) * 23 + 6, 0) + buttons * 66;
        assert.ok(all(text, 'p').length <= 2 && height <= 568 * 0.6, `${l} ${id}: ${height} px, so split this paragraph in two: ${all(text, 'p')[0]}`);
      }
    }
  }
});

test('both languages tell the same story', () => {
  const shape = (html: string) => ({ headings: html.match(/<h[23]/g)?.length, items: html.match(/<li/g)?.length, pictures: html.match(/<img/g)?.length, rows: html.match(/<tr/g)?.length, paragraphs: html.match(/<p/g)?.length });
  for (const page of ['', ...Object.values(BOOKS).flatMap((b) => b.groups.flatMap((g) => g.chapters).map((id) => (id === 'start' ? b.id : `${b.id}/${id}`)))]) { const [a, b] = LANGUAGES.map((l) => shape(all.find((p) => p.path === [l === 'en' ? '' : l, page].filter(Boolean).join('/'))!.html)); assert.deepEqual(a, b, page); }
});

test('no placeholder is left in the text, and every picture is described or marked as decoration', () => {
  for (const { path, html } of all) { assert.doesNotMatch(html, /undefined|NaN|\[object|\{\w+\}(?![;}])/, path); for (const [img] of html.matchAll(/<img[^>]*>/g)) assert.match(img, / alt="/, path); }
  for (const l of LANGUAGES) for (const b of Object.values(BOOKS)) for (const id of b.groups.flatMap((g) => g.chapters)) { const c = b.chapter(l, id); assert.ok(c.title && c.lead, `${l} ${b.id} ${id}`); }
});

test('relative links between folders', () => {
  assert.equal(relative('guide', 'guide/bugs'), 'bugs/'); assert.equal(relative('es/guide/bugs', 'guide/bugs'), '../../../guide/bugs/'); assert.equal(relative('guide', 'guide'), './'); assert.equal(relative('guide/bugs', ''), '../../');
});

test('the image that builds the website is the one of the game', () => {
  const from = (file: string) => /^FROM (\S+@sha256:\w+)/m.exec(readFileSync(new URL(`../../../${file}`, import.meta.url), 'utf8'))![1];
  assert.equal(from('packages/site/deploy/Containerfile'), from('Containerfile'));
});

const THEIRS = { SITE_DOMAIN: 'example.com', DOMAIN: 'play.example.com', SOURCE_URL: 'https://code.example.org/isle?a=1&b="2"', ROOM_SIZE: '24' };
test('the website of somebody else sends nobody to ours, and says where it comes from', () => {
  const theirs = pages(false, THEIRS), text = (list: typeof theirs, path: string) => list.find((p) => p.path === path)!.html, original = `<a href="${REPOSITORY}">Bitlets</a>`;
  for (const { path, html } of theirs) {
    // The developer guide is about the original project, and every page gives it credit.
    const ours = [...html.replace(original, '').matchAll(/(?:href|src|content)="(https?:[^"]*)"/g)].map(([, url]) => url!).filter((url) => /bitlets\.io|github\.com\/Pablomg02/i.test(url)); if (!/(^|\/)developers/.test(path)) { assert.deepEqual(ours, [], path); assert.doesNotMatch(html, />GitHub</, path); }
    assert.ok(!ours.some((url) => url.includes('bitlets.io')), path); assert.match(html, /<link rel="canonical" href="https:\/\/example\.com\//); assert.match(html, /class="play" href="https:\/\/play\.example\.com\/"/); assert.ok(html.includes('href="https://code.example.org/isle?a=1&amp;b=&quot;2&quot;"'), path);
    const footer = html.slice(html.indexOf('<footer>')); assert.ok(footer.includes(original), path); assert.match(footer, /href="https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\//, path);
  }
  for (const { path, html } of all) { const footer = html.slice(html.indexOf('<footer>')); assert.ok(!footer.includes(original), path); assert.match(footer, /creativecommons\.org/, path); }
  const says = (list: typeof theirs, l: Language, landing: string[], guide: string, privacy: string) => { for (const words of landing) assert.ok(text(list, folder(l)).includes(words), `${l}: ${words}`); assert.ok(text(list, folder(l, 'guide')).includes(guide), `${l}: ${guide}`); assert.ok(text(list, folder(l, 'privacy')).includes(privacy), `${l}: ${privacy}`); };
  says(theirs, 'en', ['create a private match here and', '>See the code<'], 'you fight 23 others', 'The code is on code.example.org,'); says(theirs, 'es', ['crea una partida privada aquí y', '>Ver el código<'], 'contra otros 23', 'El código está en code.example.org,');
  says(all, 'en', ['a private match on the official server', '>See the code on GitHub<'], 'you fight 39 others', 'The code is on GitHub,'); says(all, 'es', ['una partida privada en el servidor oficial', '>Ver el código en GitHub<'], 'contra otros 39', 'El código está en GitHub,');
});

test('the build takes the settings, and warns when the Play button goes to another server', () => {
  const out = mkdtempSync(join(tmpdir(), 'bitlets-site-')), run = (env: Record<string, string>) => spawnSync(process.execPath, ['--import', 'tsx', join(import.meta.dirname, '../build.ts'), `--out=${out}`], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' });
  try {
    const good = run(THEIRS); assert.equal(good.status, 0, good.stderr); assert.match(good.stdout, /for https:\/\/example\.com$/m); assert.doesNotMatch(good.stderr, /Play button/); assert.ok(readFileSync(join(out, 'es/index.html'), 'utf8').includes('href="https://play.example.com/"'));
    assert.match(run({ SITE_DOMAIN: 'example.com' }).stderr, /Play button goes to https:\/\/play\.bitlets\.io\//); const bad = run({ SITE_DOMAIN: 'example.com', DOMAIN: 'example.com' }); assert.notEqual(bad.status, 0); assert.match(bad.stderr, /need different domains/);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('on GitHub Pages, before the game opens, it is still the official one and sends nobody to a server', () => {
  // The settings of the workflow. What GitHub fills in is the address of this repository and its variables, if they have been set.
  const flow = readFileSync(join(import.meta.dirname, '../../../.github/workflows/pages.yml'), 'utf8');
  const given = (vars: Record<string, string>) => Object.fromEntries([...flow.matchAll(/^ {10}([A-Z_]+): (.+)$/gm)].map(([, k, v]) => { const [, name, otherwise] = /^\$\{\{ vars\.(\w+)(?: \|\| '(.*)')? \}\}$/.exec(v!) ?? []; return [k!, v!.includes('github.repository') ? REPOSITORY : name ? vars[name] || (otherwise ?? '') : v!]; }));
  const settings = given({});
  const soon = pages(false, settings), landing = { en: 'you will be able to create a private match', es: 'podrás crear una partida privada' };
  assert.equal(settings.HOSTING_PROVIDER, PAGES); assert.ok(placeFrom(settings).original); assert.equal(placeFrom({ ...settings, SUGGESTIONS: 'true' }).suggest, null);
  for (const { path, html } of soon) { assert.ok(!html.includes(PLAY) && !/>(Play|Jugar)<\/a>/.test(html) && !html.includes('demo/'), path); assert.match(html, /<span class="play soon">(Coming soon|Próximamente)<\/span>/, path); }
  for (const l of LANGUAGES) assert.ok(soon.find((p) => p.path === folder(l))!.html.includes(landing[l]));
  for (const { path, html } of all) assert.ok(!html.includes('soon"'), path);
  // Opening it is only a matter of variables.
  const open = placeFrom(given({ COMING_SOON: 'false', SUGGESTIONS: 'true' })); assert.equal(open.play, PLAY); assert.equal(open.suggest, `${PLAY}suggest`); assert.ok(open.original); assert.equal(placeFrom(given({ COMING_SOON: 'false', DOMAIN: 'play.example.com' })).play, 'https://play.example.com/');
});

test('the landing page asks for suggestions only when the server takes them', () => {
  const links = (list: typeof all) => list.flatMap(({ path, html }) => [...html.matchAll(/<a [^>]*href="([^"]*suggest)">([^<]*)/g)].map((m) => [path, m[1], m[2]]));
  assert.deepEqual(links(all), []); assert.deepEqual(links(pages(false, { ...THEIRS, SUGGESTIONS: 'false' })), []);
  assert.deepEqual(links(pages(false, { ...THEIRS, SUGGESTIONS: 'true' })), [['', 'https://play.example.com/suggest', 'Suggest improvements'], ['es', 'https://play.example.com/suggest', 'Proponer mejoras']]);
});

test('the landing page says that it is an alpha, until it is not, and where to help', () => {
  const at = (l: Language, more: object = {}) => /<p class="alpha">(.*?)<\/p>/.exec(pages(false, { VERSION: '0.1.0', ...more }).find((p) => p.path === folder(l))!.html)?.[1] ?? null, plain = (html: string | null) => html?.replace(/<[^>]+>/g, '');
  assert.equal(plain(at('es')), 'Bitlets está en alfa. Ya puedes jugar, pero todavía cambia mucho y puede que tengamos que poner a cero el progreso de todos. Mejor no te encariñes aún con tu casa. Si quieres ayudar, se agradecen ideas, fallos y código.');
  assert.equal(plain(at('en')), 'Bitlets is in alpha. You can play already, but it still changes a lot and we may have to set everyone’s progress back to zero. Better not to grow fond of your house yet. If you want to help, ideas, bugs and code are welcome.');
  assert.match(at('es')!, /<strong>Bitlets está en alfa\.<\/strong>.*<a href="\.\.\/es\/developers\/join\/">Si quieres ayudar|<a href="developers\/join\/">Si quieres ayudar/); for (const l of LANGUAGES) { assert.ok(!/Ya puedes jugar|You can play/.test(at(l, { COMING_SOON: 'true' })!)); assert.ok(at(l, { VERSION: '' })); assert.equal(at(l, { VERSION: '1.0.0' }), null); } assert.throws(() => at('en', { VERSION: 'v1' }), /Expected VERSION/);
});

test('with half of the settings, and with wrong ones', () => {
  assert.deepEqual(placeFrom({}), placeFrom({ SITE_DOMAIN: '', DOMAIN: ' ', SOURCE_URL: '', ROOM_SIZE: ' ' })); assert.equal(placeFrom({}).origin, ORIGIN); assert.ok(placeFrom({}).original && placeFrom({}).github);
  assert.ok(placeFrom({ SITE_DOMAIN: 'bitlets.io', DOMAIN: 'play.bitlets.io', SOURCE_URL: REPOSITORY }).original); for (const one of [{ SITE_DOMAIN: 'example.com' }, { DOMAIN: 'example.com' }, { SOURCE_URL: 'https://github.com/someone/isle' }]) assert.ok(!placeFrom(one).original);
  assert.equal(placeFrom({ DOMAIN: ' Play.Example.com:8443 ' }).play, 'https://play.example.com:8443/'); assert.equal(placeFrom({ SITE_DOMAIN: 'xn--and-6ma2c.example' }).origin, 'https://xn--and-6ma2c.example'); assert.equal(placeFrom({ SOURCE_URL: ' HTTPS://GitHub.com/someone/isle ' }).github, true);
  for (const bad of ['https://example.com', 'example.com/web', '"><script>', 'a b', '-example.com', 'example..com', 'example.com:99999', 'ñandú.example']) assert.throws(() => placeFrom({ SITE_DOMAIN: bad }), /Expected SITE_DOMAIN to be a domain/, bad);
  for (const bad of ['github.com/me/isle', 'git@github.com:me/isle.git', 'ftp://example.com', 'javascript:alert(1)', 'https://', 'https://a b.com']) assert.throws(() => placeFrom({ SOURCE_URL: bad }), /Expected SOURCE_URL to be an address/, bad);
  assert.equal(placeFrom({ COMING_SOON: 'false' }).play, PLAY); assert.throws(() => placeFrom({ COMING_SOON: 'yes' }), /Expected COMING_SOON/);
  for (const game of ['example.com', 'www.example.com', 'EXAMPLE.com']) assert.throws(() => placeFrom({ SITE_DOMAIN: 'example.com', DOMAIN: game }), /need different domains/, game);
});
