import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PACT, Sim, refuses, type NoticeCode, type WeaponId } from '../src/index.ts';

const meet = (bot: { tokens?: number; weapon?: WeaponId; found?: WeaponId }, boss: { tokens?: number; found?: WeaponId }) => {
  const said: NoticeCode[] = [], sim = new Sim({ seed: 3, bugs: false, events: { notice: (_b, c) => void said.push(c) } }), me = sim.spawn({ name: 'me' }), it = sim.spawn({ name: 'it', bot: 'normal' }); me.bombs = 1; me.tokens = boss.tokens ?? 0; it.tokens = bot.tokens ?? 0;
  if (boss.found) me.found = { id: boss.found, skin: 'stock' }; if (bot.weapon) it.weapon = it.found = { id: bot.weapon, skin: 'stock' }; if (bot.found) it.found = { id: bot.found, skin: 'stock' };
  sim.offerPact(me, it); return { said: said.at(-1), joined: it.boss === me, bombs: me.bombs };
};

test('a bot says why it turns down a pact, and the vest is kept', () => {
  assert.deepEqual(meet({}, {}), { said: 'pact_yes', joined: true, bombs: 0 });
  assert.deepEqual(meet({ tokens: PACT.richer + 1 }, {}), { said: 'pact_rich', joined: false, bombs: 1 }); assert.ok(meet({ tokens: PACT.richer + 1 }, { tokens: 1 }).joined);
  assert.deepEqual(meet({ weapon: 'rifle' }, {}), { said: 'pact_armed', joined: false, bombs: 1 }); assert.ok(meet({ weapon: 'rifle' }, { found: 'rifle' }).joined, 'what the boss has on its back counts');
});
test('it only depends on what can be seen', () => {
  assert.ok(meet({ found: 'rifle' }, {}).joined, 'nobody can know what it has on its back');
  assert.equal(refuses({ tokens: 200, weapons: ['rifle'] }, { tokens: 0, weapons: ['pistol'] }), 'rich'); assert.equal(refuses({ tokens: 0, weapons: ['pistol'] }, { tokens: 500, weapons: ['knife', 'rifle'] }), null);
});
