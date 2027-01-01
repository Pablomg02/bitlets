import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUGS, BUG_FLAG, FROZEN, Lens, MAX_HP, Sim, SnapshotReader, SnapshotWriter, WEAPONS, WIELD, foundOf, girthOf, ringAt, type Bit, type Bug, type BugSpec, type NoticeCode, type TokenFlow } from '../src/index.ts';

const DT = 1 / 60, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); sim.step(DT); } };
const BIG = ['ransomware', 'overflow'] as const, WEAPON = { ransomware: 'freezer', overflow: 'laser' } as const, AT = { x: 7000, y: 6300 };
/** One of them on open ground of the middle ring, and somebody `away` to the east. */
function meet(type: (typeof BIG)[number], away: number, seed = 3, tokens = 0) {
  const notices: NoticeCode[] = [], flow: Partial<Record<TokenFlow, number>> = {}, sim = new Sim({ seed, events: { notice: (_b, c) => { notices.push(c); }, flow: (k, n) => { flow[k] = (flow[k] ?? 0) + n; } } }), bug = sim.bugs.find((b) => b.type === type)!; sim.bugs = [bug]; sim.boxes = []; sim.mega = null; sim.vehicles = [];
  Object.assign(bug, { ...AT, homeX: AT.x, homeY: AT.y, goalX: AT.x, goalY: AT.y, a: 0 });
  const put = (x: number, y = 0, n = 0) => { const b = sim.spawn({ name: 'b', tokens: n }); Object.assign(b, { x: AT.x + x, y: AT.y + y, shield: 0 }); return b; };
  return { sim, bug, put, notices, flow, me: put(away, 0, tokens) };
}
const facing = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.y - a.y, b.x - a.x), gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const go = (b: Bit, a: number | null) => { b.mx = a === null ? 0 : Math.cos(a); b.my = a === null ? 0 : Math.sin(a); };
const rowOf = (sim: Sim, bug: Bug, me: Bit) => { const { fx } = sim, row = new Lens(sim).snapshot(me, me, 1, 0, new Set(), false).bugs.find((r) => r[0] === bug.id)!; sim.fx = fx; return row; };

test('there is one of each, in the middle of the island and away from the machines, and it comes back somewhere else', () => {
  for (let seed = 1; seed <= 5; seed++) { const sim = new Sim({ seed }), me = sim.spawn({ name: 'me' }); for (const type of BIG) {
    const all = sim.bugs.filter((b) => b.type === type), [bug] = all as [Bug]; assert.equal(all.length, 1);
    const fits = () => { assert.equal(ringAt(bug.x, bug.y), 'middle'); assert.ok(sim.world.machines.every((m) => gap(m, bug) >= 800)); assert.ok(sim.world.free(bug.x, bug.y, 60)); assert.equal(bug.gun!.weapon.id, WEAPON[type]); }; fits();
    const { x, y } = bug; sim.hurt(bug, 9999, me); assert.equal(bug.respawn, BUGS[type].back); bug.respawn = 0.001; run(sim, 0.2); assert.ok(!bug.gone); fits(); assert.ok(gap(bug, { x, y }) > 100);
  } }
});

test('its weapon goes to whoever takes it, and from there to who deletes that one. Nothing of what it leaves has an owner', () => {
  for (const type of BIG) {
    const { sim, bug, me, put } = meet(type, 60), other = put(300), made = bug.gun!.weapon; sim.hurt(bug, 9999, me); assert.ok(sim.loot.every((l) => !l.only));
    const guns = sim.loot.filter((l) => l.kind === 'weapon'); assert.equal(guns.length, 1); const [first] = guns; assert.ok(first?.kind === 'weapon'); assert.equal(first.weapon.id, WEAPON[type]); assert.equal(first.weapon.skin, made.skin);
    for (const kind of ['ability', 'ammo', 'patch', 'armor']) assert.equal(sim.loot.filter((l) => l.kind === kind).length, 1, `${type} ${kind}`); assert.ok(sim.loot.some((l) => l.kind === 'ammo' && l.ammo === 'energy'));
    sim.take(other, first); assert.equal(foundOf(other)!.id, WEAPON[type]); sim.hurt(other, 9999, me); const second = sim.loot.find((l) => l.kind === 'weapon')!; sim.take(me, second); assert.equal(foundOf(me)!.id, WEAPON[type]);
  }
});

test('nothing it does hurts before it has been seen and heard for a while', () => {
  for (const type of BIG) for (const away of [90, 220, 340]) for (let seed = 1; seed <= 4; seed++) {
    const { sim, bug, me } = meet(type, away, seed, 300), { line, draw } = WIELD[WEAPON[type]]!; let shown = 0, lined = 0, heard = -9, red = -9, left = 0, hits = 0, blows = 0;
    run(sim, 20, () => {
      const row = rowOf(sim, bug, me), { fx } = sim; sim.fx = [];
      for (const { e } of fx) {
        if (e.k === 'reload' && e.o === bug.id) heard = sim.time; if (e.k === 'warn') { red = sim.time; left = e.left; assert.ok(left >= 0.6 && Math.abs(e.r - bug.r - BUGS[type].blow.reach) <= 1); }
        if (e.k === 'shot' || e.k === 'ray') { hits++; assert.ok(shown >= draw - 0.05 && lined >= line! - 0.05 && sim.time - heard >= line! - 0.05, `${type} at ${away}: ${shown} ${lined}`); }
        if (e.k === 'ring' && e.wide) { blows++; assert.ok(Math.abs(sim.time - red - left) < 0.05); }
      }
      assert.ok(me.hp === MAX_HP || hits + blows > 0); me.hp = MAX_HP; me.tokens = 300; shown = bug.drawn ? shown + DT : 0;
      // The line goes when it starts to shoot, and lasts for the whole burst.
      if (row[7] & BUG_FLAG.aiming) lined += DT; else if (!bug.burst) lined = 0;
    });
    assert.ok(hits > 5, `${type} shoots at ${away}`); if (away === 90) assert.ok(blows > 0);
  }
});

test('between two who take turns to shoot at it, it still gets to answer', () => {
  for (const type of BIG) { const { sim, bug, me, put } = meet(type, 220), other = put(-220); let i = 0, shots = 0; run(sim, 12, () => { me.hp = other.hp = MAX_HP; if (i++ % 6 === 0) sim.hurt(bug, 0.01, i % 12 < 6 ? me : other); for (const { e } of sim.fx) if (e.k === 'shot' || e.k === 'ray') shots++; sim.fx = []; }); assert.ok(shots > 12, `${type}: ${shots}`); }
});

test('it loses whoever hides at once', () => {
  for (const type of BIG) for (let seed = 1; seed <= 6; seed++) { const { sim, me } = meet(type, 200, seed); run(sim, 1.5 + seed * 0.3, () => { me.hp = MAX_HP; }); sim.fx = []; me.cloak = 2; run(sim, 1.5); assert.ok(sim.fx.every(({ e }) => e.k !== 'shot' && e.k !== 'ray'), type); }
});

test('The Ransomware freezes, comes and keeps half of the tokens, for whoever deletes it', () => {
  const { sim, bug, me, put, notices, flow } = meet('ransomware', 200, 3, 301); run(sim, 9, () => { me.hp = MAX_HP; if (bug.pile) go(me, 0); });
  assert.equal(bug.pile, 150); assert.equal(me.tokens, 151); assert.ok(notices.includes('frozen') && notices.includes('ransomed')); assert.equal(rowOf(sim, bug, me)[11], 150, 'everybody sees it');
  // Not even who comes later and only gives the last blow is left without it.
  const other = put(-300); sim.loot = []; sim.hurt(bug, 9999, other); const fell = sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0); assert.equal(fell, BUGS.ransomware.tokens + 150); assert.equal(flow.bug, BUGS.ransomware.tokens, 'what it took is not made again');
  assert.ok(sim.loot.every((l) => l.kind !== 'token' || !l.only));
  // If the match ends first, they go with it.
  const last = meet('ransomware', 200, 3, 400); last.bug.pile = 90; last.sim.empty(); assert.equal(last.flow.removed, 490);
  // Somebody with nothing has nothing to fear from its slide.
  const poor = meet('ransomware', 200); let slid = false; run(poor.sim, 10, () => { poor.me.hp = MAX_HP; slid ||= poor.bug.rush > 0; }); assert.ok(poor.notices.includes('frozen') && !slid);
});

test('its blow hits what was red and nothing else, whatever happens to it meanwhile', () => {
  for (const type of BIG) for (let seed = 1; seed <= 8; seed++) for (const slides of type === 'ransomware' ? [true, false] : [false]) {
    const { sim, bug, me, put } = meet(type, slides ? 240 : 95, seed, 300), spot = (a: number, d: number) => { const b = put(0); Object.assign(b, { x: circle!.x + Math.cos(a) * d, y: circle!.y + Math.sin(a) * d }); return b; }; let circle: { x: number; y: number; r: number } | null = null, around: Bit[] = [];
    if (slides) Object.assign(me, { frozen: FROZEN.seconds, frost: 1.2 }); Object.assign(bug, { target: me, chase: 9, drawn: true, aimedAt: me });
    for (let i = 0; i < 900 && !(circle && bug.windup <= 0); i++) {
      me.hp = MAX_HP; sim.fx = []; sim.step(DT); if (circle) { sim.hurt(bug, 6, me); bug.kx = 200; continue; }
      const e = sim.fx.map((f) => f.e).find((f) => f.k === 'warn'); if (e?.k !== 'warn') continue;
      circle = e; me.x += 900; around = [0.3, 1.9, 3.4, 5].flatMap((a) => [spot(a, e.r + 3), spot(a, e.r - 3)]);
    }
    assert.ok(circle); assert.deepEqual(around.map((b) => b.hp < MAX_HP), around.map((_b, i) => i % 2 === 1), `${type} ${seed} ${slides}`);
  }
});

test('it only takes tokens from whoever it has come for, once frozen', () => {
  for (let seed = 1; seed <= 6; seed++) {
    // Hugging it costs health, but no tokens.
    const { sim, bug, me, notices } = meet('ransomware', 90, seed, 300); let blows = 0; run(sim, 12, () => { me.hp = MAX_HP; me.frozen = me.chills = 0; for (const { e } of sim.fx) if (e.k === 'ring' && e.wide) blows++; sim.fx = []; Object.assign(me, { x: bug.x + 90, y: bug.y }); }); assert.ok(blows > 0); assert.equal(bug.pile, 0); assert.ok(!notices.includes('ransomed'));
    // Nor does somebody who only was next to the one that it had come for.
    const two = meet('ransomware', 200, seed, 300), near = two.put(170, 30, 300); Object.assign(two.bug, { target: two.me, chase: 9, drawn: true, aimedAt: two.me }); two.me.frozen = FROZEN.seconds; run(two.sim, 2.5, () => { two.me.hp = near.hp = MAX_HP; near.chills = 0; }); assert.equal(two.bug.pile, 150); assert.deepEqual([two.me.tokens, near.tokens], [150, 300]);
  }
});

test('from far enough there is time to walk away from its slide', () => {
  const caught = (away: number) => { let n = 0; for (let seed = 1; seed <= 6; seed++) { const { sim, bug, me } = meet('ransomware', away, seed, 300); Object.assign(bug, { target: me, chase: 9, drawn: true, aimedAt: me }); me.frozen = FROZEN.seconds; me.frost = 1.2; run(sim, 2, () => { me.hp = MAX_HP; go(me, 0); }); n += +(bug.pile > 0); } return n; };
  assert.equal(caught(180), 6); assert.equal(caught(340), 0);
});

test('The Overflow gets bigger, hotter and quicker as it loses health', () => {
  const { overflow } = BUGS; assert.equal(girthOf('overflow', 1), overflow.radius); assert.equal(girthOf('overflow', 0), overflow.grows.radius); assert.equal(girthOf('ransomware', 0.2), BUGS.ransomware.radius);
  const burns = (hp: number) => { const { sim, bug, me } = meet('overflow', 220); delete bug.gun!.weapon.trait; let hurt = 0, first = 0; run(sim, 20, () => { bug.hp = overflow.hp * hp; hurt += MAX_HP - me.hp; first ||= MAX_HP - me.hp; me.hp = MAX_HP; }); assert.ok(Math.abs(bug.r - girthOf('overflow', hp)) < 0.01); return { hurt, first }; };
  const full = burns(1), low = burns(0.1); assert.equal(full.first, WEAPONS.laser.damage); assert.ok(low.first > full.first * 1.5 && low.first < WEAPONS.laser.heat.most, 'never more than in our hands'); assert.ok(low.hurt > full.hurt * 1.4, `${full.hurt} ${low.hurt}`);
});

test('whoever reads its line walks away from the ray, and whoever stays does not', () => {
  // It reacts a third of a second late, and goes to the side of the line where it already is.
  const suffers = (quick: boolean) => { let hurt = 0; for (let seed = 1; seed <= 5; seed++) { const { sim, bug, me } = meet('overflow', 220, seed); let seen = 0, way = 1, red = 0; run(sim, 25, () => {
    hurt += MAX_HP - me.hp; me.hp = MAX_HP; if (!quick) return; const at = facing(bug, me), off = Math.atan2(Math.sin(at - bug.a), Math.cos(at - bug.a)), on = bug.line > 0 || bug.burst > 0; red = bug.windup > 0 ? red + DT : 0;
    if (on && seen < 0.33 && seen + DT >= 0.33) way = off >= 0 ? 1 : -1; seen = on ? seen + DT : 0; go(me, red > 0.33 ? at : at + (Math.PI / 2) * way + (gap(me, bug) > 260 ? 0.5 * way : 0)); }); } return hurt / 5; };
  assert.ok(suffers(true) < 25, String(suffers(true))); assert.ok(suffers(false) > 400);
});

test('its ray stops at the first thing it touches, and does nothing to other bugs', () => {
  const { sim, bug, me } = meet('overflow', 260), leak = new Sim({ seed: 3 }).bugs.find((b) => b.type === 'leak')!; Object.assign(leak, { id: sim.id(), x: AT.x + 130, y: AT.y, homeX: AT.x + 130, homeY: AT.y, wait: 99 }); sim.bugs.push(leak); let hurt = 0;
  run(sim, 6, () => { hurt += MAX_HP - me.hp; me.hp = MAX_HP; Object.assign(leak, { x: (bug.x + me.x) / 2, y: (bug.y + me.y) / 2, target: null, wait: 9 }); }); assert.equal(leak.hp, BUGS.leak.hp); assert.ok(hurt > 30);
  for (const { e } of sim.fx) if (e.k === 'ray') assert.ok(Math.hypot(e.x2 - bug.x, e.y2 - bug.y) < gap(bug, me) + 1);
  // Reloading is the moment to go for it: it does not even mind who is next to it.
  const near = meet('overflow', 90); let red = 0; run(near.sim, 40, () => { near.me.hp = MAX_HP; if (near.bug.gun!.reload > 0 && near.bug.windup > 0) red++; }); assert.equal(red, 0);
});

test('bots only go for one alone if they are very good, and more easily with somebody else already at it', () => {
  const spec: BugSpec = BUGS.ransomware; assert.ok(spec.count?.middle === 1);
  const goes = (level: 'easy' | 'normal' | 'hard', company: number) => { let n = 0; for (let seed = 1; seed <= 6; seed++) { const { sim, bug, put } = meet('ransomware', 2000, seed); const bot = sim.spawn({ name: 'bot', bot: level, weapon: { id: 'rifle', skin: 'stock' }, armor: { id: 'medium', points: 50 } }); Object.assign(bot, { x: AT.x + 380, y: AT.y, shield: 0 }); bug.wait = 99; const others = Array.from({ length: company }, (_, i) => put(-200, i * 60)); run(sim, 1.2, () => { bug.target = null; for (const o of others) o.quarrel = { with: bug, at: sim.time }; }); n += +(bot.brain!.target === bug); } return n; };
  assert.equal(goes('easy', 0) + goes('normal', 0), 0); assert.ok(goes('normal', 2) >= 4, String(goes('normal', 2)));
});

test('a bot that sees a weapon that nobody sells either goes for it or goes on hunting', () => {
  let fetched = 0, hunts = 0; for (const level of ['easy', 'normal', 'hard'] as const) for (let away = 100; away <= 600; away += 25) {
    const sim = new Sim({ seed: 4 }), prey = sim.bugs.find((b) => b.type === 'daemon')!; sim.bugs = [prey]; sim.boxes = []; sim.mega = null; const bot = sim.spawn({ name: 'bot', bot: level, weapon: { id: 'rifle', skin: 'stock' } }); Object.assign(bot, { ...AT, shield: 0 });
    Object.assign(prey, { x: AT.x, y: AT.y + 250, homeX: AT.x, homeY: AT.y + 250, wait: 99 }); const gun = sim.drop(AT.x + away, AT.y, { kind: 'weapon', weapon: { id: 'laser', skin: 'stock' } }); run(sim, 0.9, () => { Object.assign(bot, AT); prey.target = null; });
    const goes = bot.brain!.detour?.[0] === gun.x; fetched += +goes; hunts += +(bot.brain!.target === prey); assert.ok(goes || bot.brain!.target === prey, `${level} at ${away}`);
  } assert.ok(fetched > 20 && hunts > 10, `${fetched} ${hunts}`);
});

test('friends share what falls, and what happens to one of them does not happen to the other', () => {
  for (const type of BIG) {
    const { sim, bug, me, put, notices } = meet(type, 200, 3, 300), friend = put(170, 40, 300), other = put(-600, 0, 0); me.crew = friend.crew = 7;
    if (type === 'ransomware') {
      Object.assign(bug, { target: me, chase: 9, drawn: true, aimedAt: me }); me.frozen = FROZEN.seconds; run(sim, 2, () => { me.hp = friend.hp = MAX_HP; friend.chills = 0; });
      assert.deepEqual([me.tokens, friend.tokens, bug.pile], [150, 300, 150]); assert.equal(friend.frozen <= 0, true); assert.equal(notices.filter((c) => c === 'ransomed').length, 1);
    }
    // Whoever picks the tokens up shares them, also those that it had taken, and not with who is not a friend.
    const [mine, theirs] = [me.tokens, friend.tokens]; sim.loot = []; sim.hurt(bug, 9999, me); sim.bugs = []; const all = sim.loot.reduce((n, l) => n + (l.kind === 'token' ? l.value : 0), 0); assert.equal(all, BUGS[type].tokens + (type === 'ransomware' ? 150 : 0));
    for (const b of [me, friend]) { b.x = AT.x; b.y = AT.y + (b === me ? -100 : 100); } for (const l of sim.loot) if (l.kind === 'token') Object.assign(l, { x: me.x, y: me.y, toX: me.x, toY: me.y, age: 1 }); const gun = sim.loot.find((l) => l.kind === 'weapon')!; run(sim, 0.1);
    assert.deepEqual([me.tokens - mine, friend.tokens - theirs, other.tokens], [all / 2, all / 2, 0]);
    // The weapon is for whoever takes it, and does nothing to a friend.
    sim.take(friend, gun); assert.equal(foundOf(friend)!.id, WEAPON[type]); Object.assign(friend, { a: -Math.PI / 2, firing: true }); run(sim, 3, () => { Object.assign(me, { x: friend.x, y: friend.y - 200 }); }); assert.deepEqual([me.hp, me.frozen <= 0, me.frost <= 0], [MAX_HP, true, true]);
    Object.assign(other, { x: friend.x, y: friend.y - 200 }); me.x += 600; friend.weapon.loaded = 15; friend.reload = friend.fireWait = 0; run(sim, 0.5); assert.ok(other.hp < MAX_HP, 'it does shoot');
  }
});

test('how long the ground is red gets to whoever plays', () => {
  const { sim, me } = meet('overflow', 400); for (const left of [0.28, 0.65, 0.9, 1.2]) sim.emit(me.x, me.y, { k: 'warn', x: 10, y: 20, r: 117, c: '#ff6a5a', left });
  assert.deepEqual(new SnapshotReader().read(new SnapshotWriter().write(new Lens(sim).snapshot(me, me, 1, 0, new Set(), false))).fx.flatMap((e) => (e.k === 'warn' ? [e.left] : [])), [0.28, 0.65, 0.9, 1.2]);
});

test('whoever goes out of its sight right next to it is not struck without a warning', () => {
  for (const type of BIG) for (let seed = 1; seed <= 12; seed++) for (const how of ['cloak', 'gone'] as const) {
    const { sim, bug, me, put } = meet(type, 65, seed, 300), other = put(80, 20, 300); other.cloak = 99; let red = 0; run(sim, 1 + seed * 0.21, () => { me.hp = other.hp = MAX_HP; for (const { e } of sim.fx) if (e.k === 'warn') red = sim.time + e.left; sim.fx = []; });
    if (how === 'cloak') me.cloak = 9; else me.gone = true; bug.wait = 9; run(sim, 3, () => { for (const { e } of sim.fx) { if (e.k === 'warn') red = sim.time + e.left; if (e.k === 'ring' && e.wide && e.r > 100) assert.ok(Math.abs(sim.time - red) < 0.05, `${type} ${seed} ${how}`); } sim.fx = []; me.respawn = 9; });
  }
});
