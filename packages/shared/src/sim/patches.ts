import { AMMO, BUGS, MAX_HP, PATCHES, PATCH_IDS, type BugId, type PatchId } from '../content.ts';
import { addBullets } from '../gun.ts';
import type { Rng } from '../math.ts';
import { FROST_SECONDS } from '../protocol.ts';
import { alarm } from './bots.ts';
import { useJar } from './jar.ts';
import { breakPeace } from './peace.ts';
import type { Sim } from './sim.ts';
import type { Bit, Frost } from './types.ts';
import { classFor } from './weapons.ts';

type Point = { x: number; y: number };
/** Once it has given itself away, how long it takes for the smoke to hide it again. */
const EXPOSED_SECONDS = 1;
const COLOR: Record<Exclude<PatchId, 'frost' | 'smoke' | 'jar'>, string> = { patch: '#ff7f8a', overclock: '#ffcf5a', encrypt: '#b7a6f5', reboot: '#7fdcf2', bullets: '#8fc46a' };

/** Uses the consumable in one of its places. `at` is where to throw it, for the ones that are thrown: without it, as far as it goes in front. One that would do nothing is kept. */
export function usePatch(sim: Sim, b: Bit, i: number, at?: Point) {
  const p = b.patches[i]; if (!p || b.gone) return;
  if (p === 'bullets') {
    const kind = classFor(b), room = kind && AMMO[kind].max - b.ammo[kind];
    if (!kind || !room) { sim.events.notice(b, kind ? 'bullets_full' : 'bullets_none'); return; }
    addBullets(b, kind, room);
  }
  // With nobody inside, it is not spent either.
  if (p === 'jar') { if (useJar(sim, b)) b.patches.splice(b.patches.indexOf('jar'), 1); return; }
  b.patches.splice(i, 1);
  // The one that was given goes first.
  if (p === 'patch' && b.given.patches > 0) b.given.patches--;
  if (p === 'patch') b.hp = Math.min(MAX_HP, b.hp + PATCHES.patch.heal);
  if (p === 'overclock') b.overclock = PATCHES.overclock.seconds;
  if (p === 'encrypt') b.encrypt = PATCHES.encrypt.seconds;
  if (p === 'reboot') b.cooldowns = [0, 0];
  if (p === 'frost') { throwFrost(sim, b, at); return; }
  if (p === 'smoke') { sim.smokes.push({ id: sim.id(), x: b.x, y: b.y, left: PATCHES.smoke.seconds }); sim.emit(b.x, b.y, { k: 'puff', x: b.x, y: b.y }); return; }
  sim.halo(b, 40, COLOR[p]);
}

/* ---------- The frost grenade ---------- */
function throwFrost(sim: Sim, b: Bit, at?: Point) {
  const { reach, radius } = PATCHES.frost, a = at && (at.x !== b.x || at.y !== b.y) ? Math.atan2(at.y - b.y, at.x - b.x) : b.a, d = at ? Math.min(reach, Math.hypot(at.x - b.x, at.y - b.y)) : reach;
  // Like a bullet, it does not go through walls.
  const len = sim.world.cast(b.x, b.y, a, d), x = b.x + Math.cos(a) * len, y = b.y + Math.sin(a) * len;
  // Everybody sees where it comes from.
  giveAway(b); sim.frosts.push({ x, y, left: FROST_SECONDS, by: b, friends: sim.bits.filter((o) => sim.sameTeam(o, b)) });
  sim.emit(x, y, { k: 'frost', x: b.x, y: b.y, x2: x, y2: y, r: radius, o: b.id });
}
/** It slows down everybody around, bugs included, except the team of whoever threw it. A shield stops it, as it stops everything else. */
function freeze(sim: Sim, { x, y, by, friends }: Frost) {
  const { radius, seconds } = PATCHES.frost;
  for (const o of sim.bitsNear(x, y, radius)) if (o !== by && !friends.includes(o) && !sim.sameTeam(o, by) && o.shield <= 0) { o.frost = seconds; by.truce = 0; breakPeace(sim, by, o); alarm(sim, o, by); }
  for (const m of sim.bugsNear(x, y, radius)) if (!sim.friendly(m, by) && !friends.includes(m.owner!)) m.frost = seconds;
}

/* ---------- Smoke ---------- */
export const inSmoke = (sim: Sim, p: Point) => sim.smokes.some((s) => Math.hypot(p.x - s.x, p.y - s.y) < PATCHES.smoke.radius);
/** Nobody outside its team can see it: not people, nor bots, nor bugs. */
export const isHidden = (b: Bit) => b.cloak > 0 || b.fogged;
/** Shooting or throwing something tells everybody where it is, whatever was hiding it. */
export function giveAway(b: Bit) { b.cloak = 0; if (b.fogged || b.exposed > 0) { b.fogged = false; b.exposed = EXPOSED_SECONDS; } }

/** After everybody has moved. */
export function stepPatches(sim: Sim, dt: number) {
  if (sim.frosts.length) sim.frosts = sim.frosts.filter((f) => { if ((f.left -= dt) > 0) return true; freeze(sim, f); return false; });
  if (sim.smokes.length) sim.smokes = sim.smokes.filter((s) => (s.left -= dt) > 0);
  // Nobody can hide behind spinning katanas.
  for (const b of sim.bits) { b.exposed = Math.max(0, b.exposed - dt); b.fogged = sim.smokes.length > 0 && !b.gone && b.exposed <= 0 && b.blades <= 0 && inSmoke(sim, b); }
}

/* ---------- From bugs ---------- */
/** Whether it has not deleted any in this life. */
export const isFirstBug = (by: Bit) => !(Object.keys(BUGS) as BugId[]).some((k) => by.life.bugs[k]);
/** What a bug drops, if anything. The first one that somebody deletes each time they start always has a Patch, so that everybody finds out that they exist. */
export function patchOf(rng: Rng, spec: { patch: number }, by: Bit | null): PatchId | null {
  if (by && isFirstBug(by)) return 'patch';
  return rng.chance(spec.patch) ? rng.pick(PATCH_IDS) : null;
}
