import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VERSION, changesIn, isAlpha, versionFrom } from '../src/version.ts';

test('a build has the version that it is given, and one for oneself says so', () => {
  assert.equal(VERSION, 'dev', 'without a build there is none'); assert.deepEqual([undefined, '', ' ', '0.1.0', ' 12.30.4 ', '1.0.0-rc.1'].map((v) => versionFrom(v)), ['dev', 'dev', 'dev', '0.1.0', '12.30.4', '1.0.0-rc.1']);
  for (const bad of ['v0.1.0', '0.1', 'latest', '1.0.0"', '<b>', '0.1.0 0.2.0']) assert.throws(() => versionFrom(bad), /Expected VERSION/, bad);
});

test('it is an alpha until 1.0.0', () => { assert.deepEqual(['dev', '0.0.1', '0.1.0', '0.99.3', '1.0.0', '1.0.0-rc.1', '10.0.0', '2.0.1'].map((v) => isAlpha(v)), [true, true, true, true, false, false, false, false]); });

test('the changes are in the releases of a repository on GitHub, and elsewhere there is only the code', () => {
  const ours = 'https://github.com/someone/isle/releases';
  for (const at of ['https://github.com/someone/isle', 'https://github.com/someone/isle/', 'https://github.com/someone/isle.git', 'https://github.com/someone/isle/tree/mine', 'https://github.com/someone/isle?tab=readme#top']) assert.equal(changesIn(at), ours, at);
  assert.equal(changesIn('https://github.com/someone/my.isle'), 'https://github.com/someone/my.isle/releases'); for (const at of ['https://example.com/code', 'https://github.com/someone', 'https://github.com.example.org/a/b', 'https://example.org/github.com/a/b', 'https://github.com/orgs/someone/repositories', 'https://github.com/someone/..', 'https://github.com/someone/.git', 'https://github.com/a b/c', 'https://someone@github.com/a/b', 'https://github.com/topics/game']) assert.equal(changesIn(at), at);
});
