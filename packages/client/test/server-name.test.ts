import assert from 'node:assert/strict';
import test from 'node:test';
import { ownName, type ServerInfo } from '../src/net/api.ts';

test('the menu names the server only when it has a name of its own', () => {
  const info = (name: string) => ({ name }) as ServerInfo;
  assert.equal(ownName(info('Casa de Ana')), 'Casa de Ana'); assert.equal(ownName(info('Bitlets')), null); assert.equal(ownName(null), null, 'before the server answers');
});
