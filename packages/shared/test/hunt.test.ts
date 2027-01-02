import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BIG_MENDS, BUGS, HUNT, MAX_HP, MEGA, Sim, UPGRADES, UPGRADE_BACK, refundOf, type Bit, type BugId, type BugSpec, type NoticeCode } from '../src/index.ts';

const DT = 1 / 60, AT = { x: 5220, y: 7000 }, run = (sim: Sim, seconds: number, each?: () => void) => { for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(); sim.step(DT); } };
/** Somebody with so many tokens, and bold bots with a rifle at those distances. */
function chase(tokens: number, away: number[], more: Partial<Bit> = {}) {
  const told: Bit[] = [], sim = new Sim({ seed: 3, bugs: false, events: { notice: (b: Bit, c: NoticeCode) => { if (c === 'hunted') told.push(b); } } }); sim.vehicles = []; sim.boxes = []; sim.mega = null; const me = sim.spawn({ name: 'me' }); Object.assign(me, { ...AT, tokens, shield: 0, ...more });
  const bots = away.map((d, i) => { const b = sim.spawn({ name: `b${i}`, bot: 'hard', weapon: { id: 'rifle', skin: 'stock' } }); Object.assign(b, { x: AT.x + d, y: AT.y, shield: 0 }); b.brain!.temper = 0.6; return b; }); return { sim, me, bots, told, after: () => bots.map((b) => b.brain!.prey === me) };
}
/** One of the big bugs on open ground, and somebody at that distance. */
function meet(type: BugId, away: number) {
  const sim = new Sim({ seed: 3 }), bug = sim.bugs.find((b) => b.type === type)!; sim.bugs = [bug]; sim.boxes = []; sim.vehicles = []; sim.mega = null; Object.assign(bug, { ...AT, homeX: AT.x, homeY: AT.y, goalX: AT.x, goalY: AT.y, a: 0, far: 0 }); const me = sim.spawn({ name: 'me' }); Object.assign(me, { x: AT.x + away, y: AT.y, shield: 0 }); return { sim, bug, me };
}

test('whoever leads with a lot has somebody after them, the closest, and is told once', () => {
  const { sim, me, told, after } = chase(HUNT.from, [2400, 1800, HUNT.far + 400]); run(sim, 1.1); assert.deepEqual([after(), told], [[false, true, false], [me]]); run(sim, 5); assert.equal(told.length, 1);
  assert.deepEqual((() => { const c = chase(HUNT.more, [2400, 1800]); run(c.sim, 1.1); return c.after(); })(), [true, true], 'one more from there on');
  for (const c of [chase(HUNT.from - 1, [1800]), chase(HUNT.from, [1800], { cloak: 9 })]) { run(c.sim, 1.1); assert.deepEqual([c.after(), c.told], [[false], []]); }
});

test('only the ones that are bold, armed and well go, and they give up when there is nothing left to go for', () => {
  const tries: [string, (b: Bit) => void][] = [['shy', (b) => { b.brain!.temper = HUNT.temper - 0.1; }], ['hurt', (b) => { b.hp = HUNT.hp - 1; }], ['rich', (b) => { b.tokens = HUNT.from / 2; }], ['unarmed', (b) => { b.weapon = b.base; b.found = null; }]];
  for (const [why, change] of tries) { const c = chase(HUNT.from, [1800]); change(c.bots[0]!); run(c.sim, 1.1, () => change(c.bots[0]!)); assert.deepEqual(c.after(), [false], why); }
  const c = chase(HUNT.from, [2400]); run(c.sim, 1.1); assert.deepEqual(c.after(), [true]); c.me.tokens = 50; run(c.sim, 1.1); assert.deepEqual(c.after(), [false]);
});

test('a pact, a white flag, no bullets or too much time call it off, and the minute of peace begins then', () => {
  const ends: [string, (c: ReturnType<typeof chase>, b: Bit) => void][] = [['pact', ({ me }, b) => { b.boss = me; }], ['flag', ({ sim, me }, b) => { b.brain!.manners.calm.set(me.life, sim.time + 30); }], ['bullets', (_c, b) => { b.weapon.loaded = b.base.loaded = 0; for (const k of Object.keys(b.ammo)) b.ammo[k as 'rifle'] = 0; }], ['time', (_c, b) => { b.brain!.hunting = HUNT.gives; }]];
  for (const [why, end] of ends) {
    const c = chase(HUNT.from, [2400]), [b] = c.bots as [Bit]; run(c.sim, 1.1); assert.deepEqual(c.after(), [true], why); run(c.sim, 5); end(c, b); run(c.sim, 1.1, () => { if (why === 'bullets') for (const k of Object.keys(b.ammo)) b.ammo[k as 'rifle'] = 0; }); assert.deepEqual(c.after(), [false], why); assert.ok(b.brain!.target !== c.me, why);
    const since = c.sim.time - c.sim.hunted.get(c.me)!; assert.ok(since < 2.2, `${why} ${since}`);
  }
});

test('whoever uploads a lot is seen from close by, without being the first', () => {
  const near = (up: boolean) => { const c = chase(HUNT.from, [HUNT.beam - 200]), first = c.sim.spawn({ name: 'first' }); Object.assign(first, { x: 1500, y: 1500, tokens: 3000, shield: 0 }); if (up) c.sim.toggleUpload(c.me); run(c.sim, 1.1); return c.after()[0]; }; assert.deepEqual([near(false), near(true)], [false, true]);
});

test('hurt from where they do not reach, the big ones throw something where it shows, and only then', () => {
  for (const type of ['firewall', 'ransomware', 'overflow'] as const) {
    const { throws } = BUGS[type] as BugSpec, { sim, bug, me } = meet(type, 470); bug.target = me; bug.chase = 9; run(sim, 0.1); assert.equal(sim.lobs.length, 0, `${type} is not hurt`); sim.hurt(bug, 5, me); sim.step(DT); assert.equal(sim.lobs.length, 1, type); const [q] = sim.lobs; assert.ok(Math.hypot(q!.x - me.x, q!.y - me.y) < 5, `${type} ${q!.x - me.x} ${q!.y - me.y}`); assert.ok(throws!.warning >= 0.8);
    me.hp = MAX_HP; run(sim, throws!.warning + 0.05); assert.equal(Math.round(me.hp), MAX_HP - throws!.damage, type);
    const other = meet(type, 470); other.sim.hurt(other.bug, 5, other.me); other.sim.step(DT); const at = other.me.y; run(other.sim, throws!.warning + 0.05, () => { other.me.my = 1; }); assert.ok(other.me.y > at + 120, `${type} ${other.me.y - at}`); assert.equal(other.me.hp, MAX_HP, 'whoever walks away is safe');
  }
  const near = meet('firewall', 150); near.sim.hurt(near.bug, 5, near.me); near.sim.step(DT); assert.equal(near.sim.lobs.length, 0, 'close by it has its blow');
  const dead = meet('firewall', 470); dead.sim.hurt(dead.bug, 5, dead.me); dead.sim.step(DT); dead.sim.hurt(dead.bug, 9999, dead.me); run(dead.sim, 1.2); assert.equal(dead.me.hp, MAX_HP, 'nothing falls once it is gone');
});

test('The Goose also charges at whoever keeps just out of its bite and hits it', () => {
  const back = (every: number, seconds = 8) => { const { sim, bug, me } = meet('goose', 100); let at = -1; bug.hp = 9999; run(sim, seconds, () => { Object.assign(me, { x: bug.x + 100, y: bug.y }); if (every && Math.round(sim.time / DT) % (every * 60) === 0) sim.hurt(bug, 1, me); if (bug.line > 0 && at < 0) at = sim.time; }); return at; };
  const { patience } = BUGS.goose.charges; assert.ok(Math.abs(back(1) - patience) < 1.2, `${back(1)}`); assert.equal(back(0), -1, 'whoever only runs away is not charged at'); assert.ok(back(3.5, 15) > 0, 'nor is it free to hit it slowly');
});
test('a bite is enough for The Goose, and nobody gets the charge that was for somebody else', () => {
  const { sim, bug, me } = meet('goose', 50); bug.hp = 9999; let most = 0; run(sim, 12, () => { Object.assign(me, { x: bug.x + 50, y: bug.y, hp: MAX_HP }); if (Math.round(sim.time / DT) % 60 === 0) sim.hurt(bug, 1, me); most = Math.max(most, bug.hungry); assert.equal(bug.line, 0); }); assert.ok(most < BUGS.goose.charges.patience);
  const two = meet('goose', 300); two.bug.wait = 0.45; two.sim.hurt(two.bug, 5, two.me); two.sim.step(DT); assert.ok(two.bug.line > 0); two.sim.hurt(two.me, 9999, two.bug); const other = two.sim.spawn({ name: 'other' }); Object.assign(other, { x: two.bug.x - 200, y: two.bug.y, shield: 0 }); let fast = 0; run(two.sim, 3, () => { fast = Math.max(fast, Math.hypot(two.bug.vx, two.bug.vy)); }); assert.equal(two.bug.target, other); assert.ok(fast <= BUGS.goose.speed + 1, `${fast}`);
});
test('The Goose stops, and then runs in a straight line to where somebody was', () => {
  const end = (aside: boolean) => { const { sim, bug, me } = meet('goose', 470); sim.hurt(bug, 5, me); sim.step(DT); assert.ok(bug.line > 0); let most = 0, hp = MAX_HP; run(sim, 1.6, () => { me.my = aside ? 1 : 0; most = Math.max(most, Math.hypot(bug.vx, bug.vy)); hp = Math.min(hp, me.hp); }); assert.ok(most > BUGS.goose.speed * 1.5); return hp; }; assert.equal(end(false), MAX_HP - BUGS.goose.damage); assert.equal(end(true), MAX_HP);
});

test('left alone The Firewall and The Goose mend, and not while somebody is at it', () => {
  for (const type of ['firewall', 'goose', 'ransomware'] as const) { const { sim, bug, me } = meet(type, 470); sim.hurt(bug, 400, me); const hp = bug.hp; me.x = 1500; me.y = 1500; run(sim, BIG_MENDS.after - 1); assert.equal(bug.hp, hp); run(sim, 12); if (type === 'ransomware') assert.equal(bug.hp, hp); else assert.ok(bug.hp > hp + 50 && bug.hp <= BUGS[type].hp, type); }
});

test('uploading gives back half of what the steps of both weapons cost, whoever paid for them', () => {
  const sim = new Sim({ seed: 1, bugs: false }), me = sim.spawn({ name: 'me', weapon: { id: 'rifle', skin: 'stock' } }); assert.equal(refundOf(me), 0); me.weapon.mk = 5; assert.equal(refundOf(me), UPGRADES.reduce((n, u) => n + u.price, 0) * UPGRADE_BACK); me.weapon.mk = 3; me.base.mk = 2; assert.equal(refundOf(me), (100 + 250 + 100) * UPGRADE_BACK);
});

test('what The Ransomware takes from two who go together is charged as it will be credited', () => {
  const sim = new Sim({ seed: 1, bugs: false }), a = sim.spawn({ name: 'a', crew: 1 }), b = sim.spawn({ name: 'b', crew: 1 }); Object.assign(b, { x: a.x, y: a.y }); assert.equal(sim.partners(a).length, 2); b.x += 5000; assert.equal(sim.partners(a).length, 1); assert.ok(MEGA.stays);
});
