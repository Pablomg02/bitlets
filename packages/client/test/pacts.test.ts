import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lens, PACT, Sim, costOf, type WeaponId } from '@bitlets/shared';
import { Match } from '../src/net/match.ts';
import { needsVest, prospect, unwilling } from '../src/ui/pacts.ts';

const VEST = costOf('bomb', 'machine')!;
/** What somebody with so many tokens sees of those around, at the right of them. */
function look(others: { name: string; at: number; tokens?: number; weapon?: WeaponId; person?: boolean }[], tokens = 100) {
  const sim = new Sim({ seed: 3, bugs: false }), me = sim.spawn({ name: 'me' }); sim.vehicles = []; sim.boxes = []; Object.assign(me, { x: 1240, y: 3000, tokens });
  const all = others.map((o) => { const b = sim.spawn({ name: o.name, ...(o.person ? {} : { bot: 'normal' as const }) }); Object.assign(b, { x: me.x + o.at, y: me.y, tokens: o.tokens ?? 0 }); if (o.weapon) b.weapon = b.found = { id: o.weapon, skin: 'stock' }; return b; });
  const see = () => { const m = new Match(me.id, true), known = new Set<number>(); for (let n = 3; n < 60; n += 3) { m.receive(new Lens(sim).snapshot(me, me, n, 0, known, false), n / 60); m.update(n / 60, 1 / 20, 1); } return m; }; return { me, all, see };
}

test('before paying for a vest it says who is around and what they would answer once it is paid', () => {
  assert.equal(prospect(look([]).see(), VEST), 'Nobody is close right now'); assert.equal(prospect(look([{ name: 'Leo', at: 200 }]).see(), VEST), 'Leo is close and would say yes');
  // Somebody who would accept before whoever is closer and would not.
  assert.match(prospect(look([{ name: 'Rico', at: 100, tokens: 900 }, { name: 'Leo', at: 400 }]).see(), VEST), /^Leo .* yes$/); assert.match(prospect(look([{ name: 'Rico', at: 100, tokens: 900 }]).see(), VEST), /^Rico .* more tokens$/);
  assert.match(prospect(look([{ name: 'Gun', at: 100, weapon: 'rifle' }]).see(), VEST), /^Gun .* better armed$/); assert.match(prospect(look([{ name: 'Ana', at: 100, tokens: 900, person: true }]).see(), VEST), /^Ana .* themselves$/);
  // The price counts: afterwards they would be too far ahead.
  const near = look([{ name: 'Leo', at: 100, tokens: 100 + PACT.richer - 10 }]).see(); assert.match(prospect(near, VEST), /more tokens$/); assert.equal(unwilling(near, near.scene.bits.find((b) => b.name === 'Leo')!.id), '');
});

test('without a vest the key says what a pact takes, and nothing when it does something else', () => {
  assert.match(needsVest(look([{ name: 'Leo', at: 150 }]).see()), /^To make a pact with Leo you need a bomb vest/); assert.equal(needsVest(look([{ name: 'Leo', at: PACT.reach + 20 }]).see()), '');
  const { me, see } = look([{ name: 'Leo', at: 150 }]); me.bombs = 1; assert.equal(see().me!.use!.k, 'pact'); assert.equal(needsVest(see()), '');
});

test('an ally, and a boss whose team is full, are told that there is no vest for them', () => {
  const a = look([{ name: 'Leo', at: 100 }, { name: 'Boss', at: 200 }]); a.me.boss = a.all[1]!; a.me.vest = true; assert.equal(prospect(a.see(), VEST), 'You cannot: you are already on a team');
  const b = look([{ name: 'Leo', at: 100 }]); b.me.bombs = 4; assert.equal(prospect(b.see(), VEST), 'Your team is full'); b.me.bombs = 3; assert.match(prospect(b.see(), VEST), /^Leo/);
});

test('nobody who already has a team is free', () => {
  const { all: [boss, ally], see } = look([{ name: 'Boss', at: 80 }, { name: 'Ally', at: 120 }]); ally!.boss = boss!; ally!.vest = true; assert.equal(needsVest(see()), ''); assert.equal(prospect(see(), VEST), 'Nobody is close right now');
});
