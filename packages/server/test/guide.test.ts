import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readConfig } from '../src/config.ts';
import { startServer } from '../src/server.ts';

const guide = (GUIDE_URL?: string) => readConfig({ GUIDE_URL }, '').guideUrl;

test('the address of the guide is the website, however the host writes it', () => {
  for (const said of ['https://example.com', ' https://example.com/ ', 'https://example.com/guide', 'https://example.com/es/guide/', 'https://example.com/?from=game#top']) assert.equal(guide(said), 'https://example.com', said);
  assert.equal(guide('http://localhost:8000/bitlets/guide/'), 'http://localhost:8000/bitlets'); for (const none of [undefined, '', ' ']) assert.equal(guide(none), '');
});

test('anything that is not a website is refused', () => { for (const bad of ['bitlets.io', 'javascript:alert(1)', 'data:text/html,hello', '/guide/']) assert.throws(() => guide(bad), /Expected a website/, bad); });

test('the server tells the menu, and nobody is sent anywhere unless the host says so', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bitlets-guide-'));
  try {
    for (const [GUIDE_URL, told] of [['https://example.com/', 'https://example.com'], ['', '']] as const) { const s = await startServer(readConfig({ PORT: '0', DATA_DIR: dir, GUIDE_URL }, dir)); try { assert.equal(((await (await fetch(`http://localhost:${s.port}/api/config`)).json()) as { guide: string }).guide, told); } finally { await s.close(); } }
  } finally { rmSync(dir, { recursive: true }); }
});
