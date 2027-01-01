import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VERSION, isAlpha, versionFrom } from '../src/version.ts';

test('a build has the version that it is given, and one for oneself says so', () => {
  assert.equal(VERSION, 'dev', 'without a build there is none'); assert.deepEqual([undefined, '', ' ', '0.1.0', ' 12.30.4 ', '1.0.0-rc.1'].map((v) => versionFrom(v)), ['dev', 'dev', 'dev', '0.1.0', '12.30.4', '1.0.0-rc.1']);
  for (const bad of ['v0.1.0', '0.1', 'latest', '1.0.0"', '<b>', '0.1.0 0.2.0']) assert.throws(() => versionFrom(bad), /Expected VERSION/, bad);
});

test('it is an alpha until 1.0.0', () => { assert.deepEqual(['dev', '0.0.1', '0.1.0', '0.99.3', '1.0.0', '1.0.0-rc.1', '10.0.0', '2.0.1'].map((v) => isAlpha(v)), [true, true, true, true, false, false, false, false]); });
