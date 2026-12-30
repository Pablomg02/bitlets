import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { HOST } from '../src/developers/parts.ts';
import { SETTINGS } from '../src/developers/index.ts';
import { pages } from '../src/pages.ts';
import { LANGUAGES, REPOSITORY, folder } from '../src/site.ts';

/** The developer guide talks about files, commands and settings. These compare it with the repository. */
const root = join(import.meta.dirname, '../../..'), read = (file: string) => readFileSync(join(root, file), 'utf8');
/** All the pages of each language in one text, as a reader sees the characters. */
const guides = LANGUAGES.map((l) => [l, pages().filter((p) => p.path.startsWith(folder(l, 'developers'))).map((p) => p.html).join('\n').replace(/&gt;/g, '>').replace(/&amp;/g, '&')] as const);
/** Each check is made in both languages, so that one cannot hide a mistake in the other. */
const each = (name: string, check: (html: string) => void) => { for (const [l, html] of guides) test(`${name} (${l})`, () => check(html)); };

each('every link to the repository leads to a file, a folder or a heading that exists', (html) => {
  const links = [...html.matchAll(new RegExp(`${REPOSITORY}/(blob|tree)/main/([^"#]+)(?:#([^"]+))?"`, 'g'))]; assert.ok(links.length > 25, String(links.length));
  for (const [, kind, path, heading] of links) {
    assert.ok(existsSync(join(root, path!)), path); assert.equal(statSync(join(root, path!)).isDirectory(), kind === 'tree', path);
    if (heading) assert.ok(read(path!).split('\n').some((l) => /^#+ /.test(l) && l.replace(/^#+ /, '').toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-') === heading), `${path}#${heading}`);
  }
});

each('the commands exist', (html) => {
  const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> }, hosting = read('docs/self-hosting.md');
  for (const [, name] of html.matchAll(/npm run ([\w-]+)/g)) assert.ok(scripts[name!], name); assert.ok(scripts.start && scripts.test);
  const podman = [...html.matchAll(/^(?:<pre[^>]*><code>)?(podman [^\n<]*)/gm)].map(([, c]) => c!.replace(/>.*/, '>').trim()); assert.equal(podman.length, 3); for (const c of podman) assert.ok(hosting.includes(c), c);
  assert.ok(hosting.includes(`Podman ${HOST.podman} or newer`) && hosting.includes(`${HOST.memory} GB of memory and ${HOST.disk} GB of free disk`));
  const [, page] = /localhost:5173\/([\w-]+\.html)/.exec(html)!; assert.ok(existsSync(join(root, 'packages/client', page!)), page);
});

each('settings are called what the server calls them', (html) => {
  const config = read('packages/server/src/config.ts'), list = read('docs/architecture.md');
  for (const [name, field] of Object.entries(SETTINGS)) { assert.match(config, new RegExp(`${field}: [^,]*env\\.${name}\\b`), name); assert.ok(list.includes(`| \`${name}\` |`), name); }
  for (const [, name] of html.matchAll(/<code>([A-Z]+_[A-Z_]+)<\/code>/g)) assert.ok(config.includes(`env.${name}`), name);
  assert.ok(html.includes('<code>bitlets.env</code>') && existsSync(join(root, 'deploy/bitlets.env')));
});

each('files with data are called what the server calls them', (html) => {
  const source = join(root, 'packages/server/src'), server = readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(source, f), 'utf8')).join('\n');
  const real = [...server.matchAll(/(?:join|openFile)\(.+?, '([\w.]+\.(?:sqlite|key))'\)/g)].map(([, f]) => f!), told = [...html.matchAll(/<th scope="row"><code>([\w.]+\.\w+)<\/code>/g)].map(([, f]) => f!);
  assert.deepEqual([...new Set(told)].sort(), [...new Set(real)].sort());
});

each('the example of the shotgun starts from the code as it is', (html) => {
  const content = read('packages/shared/src/content.ts'), [, price] = /<code>(price: \d+)<\/code>/.exec(html)!, [, version] = /<code>(BALANCE_VERSION = \d+)<\/code>/.exec(html)!;
  assert.match(content, new RegExp(`shotgun: \\{.*${price} \\}`)); assert.ok(content.includes(`export const ${version};`));
});
