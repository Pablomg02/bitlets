import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUGS, CHALLENGES, CHALLENGE_LEVELS, MARKED_AT, MASTERY, MASTERY_MOST, HAUL_POINTS, STAND_AT, UNLOCK_IDS, WEAPON_IDS, accountPoints, challengeLevel, climbed, goalOf, isDone, levelAt, levelOf, levelsOf, marksAt, marksOn, masteryOf, packMarks, pointsFor, progress, usedMost, wayOfAccount, wayOfWeapon,
  Lens, Sim, type Stats,
} from '../src/index.ts';

test('a weapon goes from nothing to its last level, and the first ones come quickly', () => {
  assert.equal(MASTERY_MOST, 10); MASTERY.forEach((p, i) => { assert.ok(p > (MASTERY[i - 1] ?? 0)); assert.equal(masteryOf('pistol', { kills_pistol: p }), i + 1); assert.equal(masteryOf('pistol', { kills_pistol: p - 1 }), i); });
  assert.equal(masteryOf('pistol', { kills_pistol: 1e6 }), MASTERY_MOST); assert.equal(masteryOf('pistol', { kills_rifle: 99 }), 0, 'each one has its own'); assert.ok(masteryOf('knife', { hauls_knife: 1 }) >= 2, 'one upload is enough to notice');
  assert.equal(masteryOf('rifle', { kills_rifle: MASTERY[5]! - HAUL_POINTS, hauls_rifle: 1 }), 6, 'uploading counts as well');
  assert.deepEqual(wayOfWeapon('rifle', { kills_rifle: 13 }), { have: 1, of: MASTERY[4]! - MASTERY[3]! }); assert.deepEqual(wayOfWeapon('rifle', {}), { have: 0, of: 1 }); assert.equal(wayOfWeapon('rifle', { kills_rifle: 1e6 }), null);
});

test('an upload counts for the weapon that was in the hands the longest', () => {
  const one = (seconds: number, kills = 0) => ({ seconds, kills, deaths: 0 }); assert.equal(usedMost({}), null); assert.equal(usedMost({ pistol: one(50), rifle: one(51) }), 'rifle'); assert.equal(usedMost({ pistol: one(50, 1), rifle: one(50, 2) }), 'rifle'); assert.equal(usedMost({ rifle: one(50), pistol: one(3, 9) }), 'rifle');
});

test('the level of an account never ends, and comes from what one does and not from the time nor from tokens', () => {
  assert.equal(levelOf({}), 1); for (let n = 1; n < 400; n++) { assert.equal(levelAt(pointsFor(n)), n); assert.equal(levelAt(pointsFor(n + 1) - 1), n); assert.ok(pointsFor(n + 1) - pointsFor(n) > (n > 1 ? pointsFor(n) - pointsFor(n - 1) : 0)); }
  assert.equal(accountPoints({ seconds: 1e6, metres: 1e6, tokens_uploaded: 1e6, best_upload: 1e6, deaths: 1e3, matches: 1e3, uploads: 1e3, opened: 99 }), 0);
  for (const k of ['kills', 'hauls', 'pacts', 'round_top', ...Object.keys(BUGS).map((b) => `bug_${b}`)]) assert.ok(accountPoints({ [k]: 1 }) > 0, k);
  assert.deepEqual(wayOfAccount({ kills: 2 }), { have: 0, of: pointsFor(3) - pointsFor(2) }); assert.equal(levelOf({ kills: 2 }), 2, 'two deletions in the first match');
});

test('each challenge has more levels, and whoever has what it gives has the first', () => {
  for (const id of UNLOCK_IDS) {
    const { stat, goal } = CHALLENGES[id]; assert.equal(goalOf(id), goal); for (let n = 2; n <= CHALLENGE_LEVELS; n++) assert.ok(goalOf(id, n) > goalOf(id, n - 1), id);
    for (let n = 1; n <= CHALLENGE_LEVELS; n++) { assert.equal(challengeLevel(id, { [stat]: goalOf(id, n) }), n); assert.equal(challengeLevel(id, { [stat]: goalOf(id, n) - 1 }), n - 1); }
    assert.equal(challengeLevel(id, {}, new Set([id])), 1, 'also after starting over'); assert.ok(isDone(id, { [stat]: goal })); assert.equal(progress(id, { [stat]: 1e9 }, 3), goalOf(id, 3));
  }
});

test('a life says what has gone up with it and nothing else', () => {
  assert.equal(climbed({ kills: 40, kills_pistol: 40 }, { kills: 40, kills_pistol: 40, seconds: 99 }), null);
  assert.deepEqual(climbed({}, { kills: 3, hauls: 1, kills_knife: 3, hauls_shotgun: 1 }), { account: levelOf({ kills: 3, hauls: 1 }), weapons: [{ id: 'knife', level: 2 }, { id: 'shotgun', level: 2 }] });
  // The first level of a challenge is told with what it gives.
  const kills = (kills: number): Stats => ({ kills }); assert.equal(climbed(kills(24), kills(25))?.challenges, undefined); assert.deepEqual(climbed(kills(99), kills(100))?.challenges, [{ id: 'hat:pirate', level: 2 }]); assert.deepEqual(climbed(kills(99), kills(5000))?.challenges, [{ id: 'hat:pirate', level: 4 }]);
});

test('the others get the level and the marks in a few bytes, and no numbers of whoever hides', () => {
  const stats = { kills: 300, kills_pistol: MASTERY[MARKED_AT[0] - 1]!, kills_shotgun: MASTERY[MASTERY_MOST - 1]!, kills_knife: 1 }, l = levelsOf(stats), marks = packMarks(l); assert.equal(l.account, levelOf(stats)); assert.equal(l.weapons.shotgun, MASTERY_MOST); assert.deepEqual(climbed({ kills_rifle: 1 }, { kills_rifle: 12 })?.weapons, [{ id: 'rifle', level: 4, marked: true }], 'also when it goes past the level of the mark'); assert.deepEqual(climbed({ kills_rifle: 12 }, { kills_rifle: 22 })?.weapons, [{ id: 'rifle', level: 5 }]);
  assert.deepEqual(WEAPON_IDS.filter((w) => marksOn(w, marks)), WEAPON_IDS.filter((w) => w === 'pistol' || w === 'shotgun')); assert.equal(marksOn('pistol', marks), 1); assert.equal(marksOn('shotgun', marks), MARKED_AT.length); assert.ok(marks.length <= WEAPON_IDS.length); assert.equal(packMarks(levelsOf({})), ''); assert.equal(marksOn('laser'), 0);
  assert.deepEqual([0, 2, 3, 6, 10].map(marksAt), [0, 0, 1, 2, 3]); assert.ok(STAND_AT <= MASTERY_MOST);
});

test('levels change nothing in a match, and say nothing of whoever cannot be seen', () => {
  const sim = new Sim({ seed: 5, bugs: false }), stats = { kills: 300, kills_pistol: 200 }, me = sim.spawn({ name: 'Ana' }), other = sim.spawn({ name: 'Leo', levels: levelsOf(stats) }); Object.assign(other, { x: me.x + 60, y: me.y, cloak: 5, shield: 0 });
  const look = (known: Set<number>) => new Lens(sim).snapshot(me, me, 1, 0, known, false), known = new Set<number>(); assert.ok(!look(known).info?.some((i) => i.id === other.id), 'cloaked');
  other.cloak = 0; const info = look(known).info?.find((i) => i.id === other.id); assert.equal(info?.lv, levelOf(stats)); assert.equal(marksOn('pistol', info?.marks), MARKED_AT.length); assert.ok(JSON.stringify({ lv: info!.lv, marks: info!.marks }).length < 40); assert.ok(!('lv' in new Lens(sim).snapshot(other, other, 1, 0, new Set(), false).info!.find((i) => i.id === me.id)!), 'nothing for whoever has none');
  // Whoever hides is like a guest for the others, and sees their own.
  other.levels = levelsOf(stats, true); const guest = sim.spawn({ name: 'Leo' }); Object.assign(guest, { x: me.x - 60, y: me.y }); const hidden = look(new Set()).info!, of = (id: number) => Object.keys(hidden.find((i) => i.id === id)!); assert.deepEqual(of(other.id), of(guest.id)); assert.equal(new Lens(sim).snapshot(other, other, 1, 0, new Set(), false).info!.find((i) => i.id === other.id)!.lv, levelOf(stats));
  // The same match with and without them.
  const run = (levels: boolean) => { const s = new Sim({ seed: 9 }); s.fillWithBots(6); if (levels) for (const b of s.bits) b.levels = levelsOf(stats); for (let i = 0; i < 600; i++) s.step(1 / 60); return s.bits.map((b) => [b.x, b.y, b.hp, b.tokens]); }; assert.deepEqual(run(true), run(false));
});
