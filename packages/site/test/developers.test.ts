import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { HOST } from '../src/developers/parts.ts';
import { SETTINGS } from '../src/developers/index.ts';
import { pages } from '../src/pages.ts';
import { REPOSITORY } from '../src/site.ts';

/** The developer guide talks about files, commands and settings. These compare it with the repository. */
const root = join(import.meta.dirname, '../../..'), read = (file: string) => readFileSync(join(root, file), 'utf8');
const own = pages().filter((p) => /(^|\/)developers/.test(p.path)), html = own.map((p) => p.html).join('\n').replace(/&amp;/g, '&');

test('every link to the repository leads to a file, a folder or a heading that exists', () => {
  const links = [...html.matchAll(new RegExp(`${REPOSITORY}/(blob|tree)/main/([^"#]+)(?:#([^"]+))?"`, 'g'))]; assert.ok(links.length > 40);
  for (const [, kind, path, heading] of links) {
    assert.ok(existsSync(join(root, path!)), path); assert.equal(statSync(join(root, path!)).isDirectory(), kind === 'tree', path);
    if (heading) assert.ok(read(path!).split('\n').some((l) => /^#+ /.test(l) && l.replace(/^#+ /, '').toLowerCase().replace(/[^a-z0-9 -]/g, '').replace(/ /g, '-') === heading), `${path}#${heading}`);
  }
});

test('the commands exist', () => {
  const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> }; for (const [, name] of html.matchAll(/npm run ([\w-]+)/g)) assert.ok(scripts[name!], name); assert.ok(scripts.start && scripts.test);
  const hosting = read('docs/self-hosting.md'); for (const command of ['podman build -t localhost/bitlets .', 'podman run --rm -p 127.0.0.1:8080:8080 localhost/bitlets', 'podman exec bitlets node backup.ts >']) { assert.ok(html.replace(/&gt;/g, '>').includes(command), command); assert.ok(hosting.includes(command), command); }
  assert.ok(hosting.includes(`Podman ${HOST.podman} or newer`) && hosting.includes(`${HOST.memory} GB of memory and ${HOST.disk} GB of free disk`)); assert.ok(existsSync(join(root, 'packages/client/sound-test.html')));
});

test('settings are called what the server calls them', () => {
  const config = read('packages/server/src/config.ts'), list = read('docs/architecture.md');
  for (const [name, field] of Object.entries(SETTINGS)) { assert.match(config, new RegExp(`${field}: [^,]*env\\.${name}\\b`), name); assert.ok(list.includes(`| \`${name}\` |`), name); }
});

test('files with data and the example of the shotgun are as in the code', () => {
  const folder = join(root, 'packages/server/src'), server = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(join(folder, f), 'utf8')).join('\n');
  for (const file of ['bitlets.sqlite', 'telemetry.sqlite', 'secret.key']) assert.ok(server.includes(file), file);
  const content = read('packages/shared/src/content.ts'), [, price] = /<code>(price: \d+)<\/code>/.exec(html)!, [, version] = /<code>(BALANCE_VERSION = \d+)<\/code>/.exec(html)!;
  assert.match(content, new RegExp(`shotgun: \\{.*${price} \\}`)); assert.ok(content.includes(`export const ${version};`));
});
