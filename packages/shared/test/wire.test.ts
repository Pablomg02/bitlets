import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ABILITY_IDS, Lens, PATCH_IDS, PET_IDS, Rng, Sim, SnapshotReader, SnapshotWriter, VIEW_RADIUS, WEAPON_IDS, WEAPON_SKINS, type Bit, type FxEvent, type Snapshot } from '../src/index.ts';

const byId = <T extends readonly unknown[]>(rows: T[]) => [...rows].sort((a, b) => (a[0] as number) - (b[0] as number));
/** Snapshots carry positions of effects in full: the format rounds them. Through JSON, so that 0 and -0 are the same. */
/** Twice, because rounding can take an angle just past half a turn. */
const angle = (v: number): number => Math.round(Math.atan2(Math.sin(v), Math.cos(v)) * 1000) / 1000;
const rounded = (e: FxEvent) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, k === 'a' ? angle(angle(v as number)) : typeof v === 'number' ? Math.round(v) : v]));
const plain = (s: Snapshot) => JSON.parse(JSON.stringify({ ...s, bits: byId(s.bits), bugs: byId(s.bugs), vehicles: byId(s.vehicles), loot: byId(s.loot), smokes: byId(s.smokes), boxes: byId(s.boxes), fx: s.fx.map(rounded) }));

/** People who do a bit of everything, seen through one connection each. */
function match(seed: number, seconds: number, each: (p: { bit: Bit; writer: SnapshotWriter; reader: SnapshotReader; known: Set<number> }, lens: Lens, n: number, rng: Rng) => void) {
  const sim = new Sim({ seed }), rng = new Rng(seed); sim.fillWithBots(30, true);
  const people = Array.from({ length: 6 }, (_, i) => ({ bit: sim.spawn({ name: `Zoë ${i} ☂`, tokens: i * 200 }), writer: new SnapshotWriter(), reader: new SnapshotReader(), known: new Set<number>() }));
  for (let n = 1; n <= seconds * 60; n++) {
    for (const { bit: b } of people) {
      if (b.gone) { if (rng.chance(0.02)) sim.place(b, 100); continue; }
      if (rng.chance(0.03)) { const a = rng.range(-9, 9); b.mx = Math.cos(a); b.my = Math.sin(a); b.a = rng.range(-30, 30); b.firing = rng.chance(0.6); }
      if (rng.chance(0.02)) sim.ability(b, rng.chance(0.5) ? 0 : 1);
      if (rng.chance(0.02)) sim.use(b);
      if (rng.chance(0.005)) { b.weapon = { id: rng.pick(WEAPON_IDS), skin: rng.pick(WEAPON_SKINS) }; b.abilities = [rng.pick(ABILITY_IDS), rng.pick(ABILITY_IDS)]; b.patches = Array.from({ length: Math.floor(rng.range(0, 4)) }, () => rng.pick(PATCH_IDS)); b.caught = Array.from({ length: Math.floor(rng.range(0, 4)) }, () => rng.pick(PET_IDS)); b.bombs = 1; }
      if (rng.chance(0.004)) sim.usePatch(b, 0);
      if (rng.chance(0.001)) sim.toggleUpload(b);
      if (rng.chance(0.002)) { const v = rng.pick(sim.vehicles); if (!v.driver) { b.x = v.x; b.y = v.y; } }
      if (rng.chance(0.001)) sim.hurt(b, 500, rng.pick(sim.bugs));
    }
    sim.step(1 / 60); if (n % 3) continue;
    const lens = new Lens(sim); for (const p of people) each(p, lens, n, rng);
  }
}

test('a snapshot reads back as it was written, whatever happens in the match and however many are skipped', () => {
  let bytes = 0, json = 0, count = 0; const seen = { ride: 0, dash: 0, upload: 0, gone: 0, patches: 0, use: new Set<string>(), fx: new Set<string>() };
  for (const seed of [1, 2, 3]) match(seed, 90, (p, lens, n, rng) => {
    // Now and then a connection is slow and gets nothing for a while.
    if (rng.chance(0.1)) return;
    const s = lens.snapshot(p.bit, p.bit, n, n - 5, p.known, n % 30 === 0), wire = p.writer.write(s), back = p.reader.read(wire);
    assert.deepEqual(plain(back), plain(s)); bytes += wire.length; json += JSON.stringify(s).length; count++;
    if (!s.me) seen.gone++; else { seen.ride += +(s.me.vehicle >= 0); seen.dash += +!!s.me.dash; seen.upload += +!!s.me.upload; seen.patches += +(s.me.patches.length > 1); if (s.me.use) seen.use.add(s.me.use.k); }
    for (const e of s.fx) seen.fx.add(e.k);
  });
  assert.ok(seen.ride && seen.dash && seen.upload && seen.gone && seen.patches && seen.use.size >= 4 && seen.fx.size >= 12, `the match covers what matters: ${JSON.stringify({ ...seen, use: [...seen.use], fx: [...seen.fx] })}`);
  assert.ok(bytes * 4 < json, `${Math.round(bytes / count)} bytes instead of ${Math.round(json / count)}`);
});

test('what does not change takes no room', () => {
  const sim = new Sim({ seed: 4, bugs: false }), me = sim.spawn({ name: 'me' }), writer = new SnapshotWriter(), known = new Set<number>(); Object.assign(me, { x: 2600, y: 4860, shield: 0 });
  for (let i = 0; i < 40; i++) sim.loot.push({ id: 5000 + i, x: 2500 + i, y: 4800, toX: 0, toY: 0, age: 0, group: 0, kind: 'token', value: 9 });
  const size = (n: number) => writer.write(new Lens(sim).snapshot(me, me, n, n, known, false)).length;
  assert.ok(size(3) > 200); assert.ok(size(6) <= 12, 'a quiet moment');
});

test('switching weapons sends only the traits, upgrades and introductions that apply', () => {
  const sim = new Sim({ seed: 2, bugs: false }), me = sim.spawn({ name: 'me' }), known = new Set<number>(), writer = new SnapshotWriter(), reader = new SnapshotReader();
  let n = 0;
  const check = (trait: boolean, mk: boolean, info = false) => {
    const sent = new Lens(sim).snapshot(me, me, ++n, 0, known, false), received = reader.read(writer.write(sent));
    for (const s of [sent, received]) {
      assert.equal(Object.hasOwn(s, 'info'), info);
      assert.equal(Object.hasOwn(s.me!, 'trait'), trait);
      assert.equal(Object.hasOwn(s.me!, 'mk'), mk);
    }
    assert.deepEqual(received.me, sent.me); assert.deepEqual(received.info, sent.info);
  };
  check(false, false, true);
  sim.hold(me, { id: 'rifle', skin: 'mint', trait: 'strong' }); check(true, false);
  me.weapon.mk = 2; check(true, true);
  sim.swap(me); check(false, false);
  me.weapon.mk = 3; check(false, true);
  sim.swap(me); check(true, true);
});

test('a shared view checks each player before giving them a row, and keeps the simulation in its own order', () => {
  const sim = new Sim({ seed: 2, bugs: false }), owner = sim.spawn({ name: 'driver', crew: 1 }), passenger = sim.spawn({ name: 'passenger', crew: 1 }), other = sim.spawn({ name: 'stranger' });
  const x = VIEW_RADIUS * 4, y = VIEW_RADIUS * 2, ride = sim.vehicles[0]!;
  for (const b of sim.bits) Object.assign(b, { x, y });
  passenger.cloak = 2; Object.assign(ride, { x, y, driver: owner, passenger }); sim.vehicles = [ride];
  const token = (id: number, x: number, y: number, only?: Bit) => ({ id, x, y, toX: x, toY: y, age: 0, group: 0, kind: 'token' as const, value: 1, only });
  sim.loot = [token(5, x + VIEW_RADIUS, y), token(4, x, y, owner), token(3, x - VIEW_RADIUS + 0.1, y + VIEW_RADIUS - 0.1), token(2, x, y - VIEW_RADIUS), token(1, x, y)];
  sim.bits.reverse();
  const lens = new Lens(sim), see = (b: Bit) => lens.snapshot(b, b, 3, 0, new Set(), true);
  for (const b of [other, owner, other, owner]) {
    const s = see(b), mine = b === owner;
    assert.deepEqual(s.loot.map(([id]) => id), mine ? [1, 3, 4] : [1, 3], 'test the exact positions before rounding');
    assert.equal(s.vehicles[0]![6], mine ? passenger.id : -1);
    assert.deepEqual(s.bits.map(([id]) => id), mine ? [owner.id, passenger.id, other.id] : [owner.id, other.id]);
    assert.deepEqual(s.top!.map(([id]) => id), [other.id, passenger.id, owner.id], 'ties keep their original order');
  }
  assert.deepEqual(sim.loot.map(({ id }) => id), [5, 4, 3, 2, 1]);
  assert.deepEqual(sim.bits, [other, passenger, owner]);
});

test('a busy view hints at the same drop as the live action, even across a tie or a different camera', () => {
  const sim = new Sim({ seed: 2, bugs: false }), me = sim.spawn({ name: 'me' }), other = sim.spawn({ name: 'other' });
  const x = VIEW_RADIUS * 4, y = VIEW_RADIUS * 2;
  for (const b of sim.bits) Object.assign(b, { x, y });
  for (let i = 0; i < 100; i++) sim.drop(x - VIEW_RADIUS - i, y, { kind: 'token', value: 1, bot: false });
  const first = sim.drop(x - 20, y, { kind: 'weapon', weapon: { id: 'rifle', skin: 'stock' } });
  const second = sim.drop(x + 20, y, { kind: 'ability', ability: 'dash' });
  const privateDrop = sim.drop(x, y, { kind: 'ability', ability: 'helper' }); privateDrop.only = other;
  const edge = sim.drop(x + VIEW_RADIUS - 0.1, y - VIEW_RADIUS + 0.1, { kind: 'token', value: 1, bot: false });
  const writer = new SnapshotWriter(), reader = new SnapshotReader(), known = new Set<number>();
  const check = () => {
    const lens = new Lens(sim);
    for (let i = 0; i < 12; i++) {
      const b = i % 2 ? me : other, at = i === 9 ? { x: x + VIEW_RADIUS * 2, y } : b;
      const s = lens.snapshot(b, at, i + 1, 0, known, false), received = reader.read(writer.write(s));
      const ids = at === b ? [first.id, second.id, ...(b === other ? [privateDrop.id] : []), edge.id] : [];
      assert.deepEqual(s.loot.map(([id]) => id), ids); assert.deepEqual(byId(received.loot), s.loot);
      assert.deepEqual(s.me!.use, sim.hint(b)); assert.deepEqual(received.me!.use, s.me!.use);
    }
  };
  assert.equal(sim.nearLoot(me), first); check();
  sim.loot.reverse(); assert.equal(sim.nearLoot(me), second); check();
  first.x = x - 19.9; assert.equal(sim.nearLoot(me), first); check();
  // Something newer than the last view must still win when the player presses the key.
  sim.drop(x, y, { kind: 'ability', ability: 'helper' }); sim.use(me); assert.equal(me.abilities[1], 'helper');
});

test('the same bytes when ids enter, move and leave between two updates', () => {
  const writer = new SnapshotWriter(), reader = new SnapshotReader();
  const token = (id: number): Snapshot['loot'][number] => [id, 0, id * 10, id * 2, 4, 0];
  let n = 0;
  const send = (loot: Snapshot['loot'], changes: number[]) => {
    const packet = writer.write({ t: 's', n: ++n, ack: 0, day: 0, me: null, bits: [], bugs: [], vehicles: [], loot, smokes: [], boxes: [], fx: [] });
    // One tick ahead, only the loot table, then the end of loot, smoke and effects.
    assert.deepEqual([...packet], [0, 1, 2, 0, 0, 0, ...changes, 0, 0, 0]);
    assert.deepEqual(byId(reader.read(packet).loot), loot);
  };
  send([token(2), token(4)], [4, 14, 40, 8, 8, 4, 14, 80, 16, 8]);
  const moved = token(2); moved[3]++;
  send([token(1), moved, token(3)], [2, 14, 20, 4, 8, 2, 4, 2, 2, 14, 60, 12, 8, 2, 0]);
  send([token(1), moved, token(3)], []);
  send([token(2), token(3), token(4)], [2, 0, 2, 4, 1, 4, 14, 80, 16, 8]);
  send([], [4, 0, 2, 0, 2, 0]);
  send([token(2)], [4, 14, 40, 8, 8]);
});

test('a shorter ranking does not lose the old rows of the places that will come back', () => {
  const writer = new SnapshotWriter(), reader = new SnapshotReader();
  let n = 0;
  for (const length of [1, 3, 2, 0, 3]) {
    const top = Array.from({ length }, (_, i): [number, string, number, number, number] => [i + 1, '', i, i + 2, n]);
    const strong = top.map(([id, , , x, y]): [number, number, number] => [id, x, y]);
    const s: Snapshot = { t: 's', n: ++n, ack: 0, day: 0, me: null, bits: [], bugs: [], vehicles: [], loot: [], smokes: [], boxes: [], fx: [], rank: 0, top, strong, friends: top };
    assert.deepEqual(reader.read(writer.write(s)), s);
  }
});

test('rows already handed out never change, and a new connection starts from nothing', () => {
  let first: Snapshot | null = null, copy = '';
  match(5, 10, (p, lens, n) => { const s = p.reader.read(p.writer.write(lens.snapshot(p.bit, p.bit, n, 0, p.known, false))); if (!first) { first = s; copy = JSON.stringify(s); } });
  assert.equal(JSON.stringify(first), copy);
  match(6, 4, (p, lens, n) => {
    if (n === 120) { p.writer = new SnapshotWriter(); p.reader = new SnapshotReader(); p.known = new Set(); }
    const s = lens.snapshot(p.bit, p.bit, n, 0, p.known, true); assert.deepEqual(plain(p.reader.read(p.writer.write(s))), plain(s));
  });
});

test('snapshots waiting to be sent are not overwritten by the next ones, however long they are', () => {
  const sent: { reader: SnapshotReader; wire: Uint8Array; s: unknown }[] = [];
  match(8, 40, (p, lens, n) => { const s = lens.snapshot(p.bit, p.bit, n, 0, p.known, true); sent.push({ reader: p.reader, wire: p.writer.write(s), s: plain(s) }); });
  const sim = new Sim({ seed: 4, bugs: false }), me = sim.spawn({ name: 'me' });
  for (let i = 0; i < 5000; i++) sim.loot.push({ id: 5000 + i * 70, x: me.x + (i % 90) * 9, y: me.y, toX: 0, toY: 0, age: 0, group: 0, kind: 'token', value: i });
  const s = new Lens(sim).snapshot(me, me, 3, 0, new Set(), true), wire = new SnapshotWriter().write(s); assert.ok(wire.length > 40_000); sent.push({ reader: new SnapshotReader(), wire, s: plain(s) });
  assert.ok(sent.reduce((n, m) => n + m.wire.length, 0) > 200_000); for (const m of sent) assert.deepEqual(plain(m.reader.read(m.wire)), m.s);
});

test('broken bytes fail at once instead of hanging', () => {
  const good: Uint8Array[] = [], rng = new Rng(9); match(7, 3, (p, lens, n) => { if (good.length < 200) good.push(p.writer.write(lens.snapshot(p.bit, p.bit, n, 0, p.known, true))); });
  let failed = 0; for (let i = 0; i < 4000; i++) {
    const bad = rng.pick(good).slice(0, Math.floor(rng.range(1, 400))); for (let k = 0; k < 4; k++) bad[Math.floor(rng.next() * bad.length)] = Math.floor(rng.next() * 256);
    try { new SnapshotReader().read(bad); } catch { failed++; }
  }
  assert.ok(failed > 1000); assert.throws(() => new SnapshotReader().read(new Uint8Array(0)), RangeError);
});
