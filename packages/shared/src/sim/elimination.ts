/** A match in which whoever is deleted is out: the edge that closes, the places, and how it ends. Every number is in ELIMINATION, in modes.ts. */
import { ELIMINATION, PRIZED } from '../modes.ts';
import { Rng, TAU } from '../math.ts';
import { SQUARE, WORLD_H, WORLD_W } from '../world.ts';
import { wonOf } from './brought.ts';
import { stopOpening } from './boxes.ts';
import { cancelOrder } from './shop.ts';
import type { Sim } from './sim.ts';
import type { Bit } from './types.ts';

interface Ring { x: number; y: number; r: number }
export interface Round {
  /** How many started, and the one that is left at the end. */
  of: number; winner: Bit | null;
  /** Seconds that the winner still has on the island. Once it has left, the match is `over`. */
  victory: number; over: boolean;
  /** The edge now, and the circles between which it goes. */
  now: Ring; from: Ring; to: Ring;
  /** Which of ELIMINATION.edge, whether it is closing, and seconds until that changes. */
  stage: number; moving: boolean; left: number;
  rng: Rng;
}
type Spot = { x: number; y: number };

const WHOLE: Ring = { x: WORLD_W / 2, y: WORLD_H / 2, r: Math.ceil(Math.hypot(WORLD_W, WORLD_H) / 2) };
/** Once it is this small, nobody looks for a way of not fighting any more. */
const LAST_STAGE = ELIMINATION.edge.length - 2;
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
/** How far outside a circle a place is. Inside it is negative. */
const outOf = (c: Ring, p: Spot) => gap(c, p) - c.r;

/** The circle where the edge stops next: inside this one, and never around the sea or a wall. The first one is always around the middle, or the walk would be unfair for whoever landed on the other side. */
function next(sim: Sim, rng: Rng, from: Ring, stage: number): Ring {
  const { r } = ELIMINATION.edge[stage]!; if (stage === 0) return around(rng, WHOLE, 700, r);
  for (let i = 0; i < 200; i++) {
    const c = around(rng, from, (from.r - r) * 0.8, r);
    if (sim.world.free(c.x, c.y, 60) && !sim.world.inPond(c.x, c.y) && gap(c, SQUARE) < 4200) return c;
  }
  return { ...from, r };
}
const around = (rng: Rng, c: Ring, most: number, r: number): Ring => { const a = rng.range(0, TAU), d = most * Math.sqrt(rng.next()); return { x: Math.round(c.x + Math.cos(a) * d), y: Math.round(c.y + Math.sin(a) * d), r }; };

/** It draws from a generator of its own, with the seed of the room: where it closes moves nothing else in a match. */
export function newRound(sim: Sim, seed: number): Round {
  const rng = new Rng(seed ^ 0x6c1d); return { of: 0, winner: null, victory: 0, over: false, now: { ...WHOLE }, from: { ...WHOLE }, to: next(sim, rng, WHOLE, 0), stage: 0, moving: false, left: ELIMINATION.edge[0].rests, rng };
}
export const isOutside = (round: Round, p: Spot) => outOf(round.now, p) > 0;
export const uploadsLeft = (sim: Sim) => Math.max(0, ELIMINATION.uploads - sim.time);
export const aliveIn = (sim: Sim) => sim.bits.filter((b) => !b.gone);

function closeIn(sim: Sim, round: Round, dt: number) {
  const { edge } = ELIMINATION, last = edge.length - 1; if (round.stage > last) return;
  round.left -= dt;
  if (round.left <= 0) {
    if (!round.moving) { round.moving = true; round.left += edge[round.stage]!.moves; }
    else { round.now = { ...round.to }; round.from = { ...round.to }; round.moving = false; round.stage++; if (round.stage > last) { round.left = 0; return; } round.left += edge[round.stage]!.rests; round.to = next(sim, round.rng, round.from, round.stage); }
  }
  if (round.moving) { const k = 1 - round.left / edge[round.stage]!.moves, { from, to } = round; round.now = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, r: from.r + (to.r - from.r) * k }; }
}

/** Being outside hurts everybody the same: no armour, shield nor vest helps. Whoever is more hurt falls first, so there is always one left. */
function wipe(sim: Sim, round: Round, dt: number) {
  const { hurts } = ELIMINATION.edge[Math.min(round.stage, ELIMINATION.edge.length - 1)]!, out = sim.bits.filter((b) => !b.gone && isOutside(round, b)).sort((a, b) => a.hp - b.hp);
  for (const b of out) {
    if (round.winner) return;
    b.hp -= hurts * dt; b.calm = 0; b.repair = 0; cancelOrder(sim, b, 'order_hit'); stopOpening(sim, b, 'open_hit'); if (b.upload) { b.upload = null; sim.events.notice(b, 'upload_edge'); }
    if (b.hp <= 0) sim.wiped(b);
  }
}

export function stepRound(sim: Sim, round: Round, dt: number) {
  if (round.over) return;
  if (round.winner) { round.winner.shield = 1; if ((round.victory -= dt) <= 0) leave(sim, round); return; }
  closeIn(sim, round, dt); wipe(sim, round, dt);
  // What is outside has been wiped. None of it comes back.
  const { x, y, r } = round.now;
  for (const m of sim.bugs) {
    if (m.owner || (m.gone && m.respawn === Infinity)) continue;
    const dx = x - (m.gone ? m.homeX : m.x), dy = y - (m.gone ? m.homeY : m.y);
    // The sum of both distances is already inside for most of the island at the start.
    if (Math.abs(dx) + Math.abs(dy) < r || Math.hypot(dx, dy) - r <= (m.gone ? 0 : m.r)) continue;
    // What The Ransomware had taken goes with it.
    if (!m.gone) { sim.emit(m.x, m.y, { k: 'puff', x: m.x, y: m.y }); if (m.type === 'ransomware' && m.pile) { sim.events.flow('vanished', m.pile, m.robbed); m.pile = 0; } }
    m.gone = true; m.respawn = Infinity;
  }
}
/** The last one goes home with everything. */
function leave(sim: Sim, round: Round) { round.over = true; if (round.winner && !round.winner.gone) sim.finishUpload(round.winner); }
/** It leaves before the end of its victory, and it has won the same. */
export function leavesFirst(sim: Sim, b: Bit): boolean { const { round } = sim; if (!round || round.winner !== b || b.gone) return false; leave(sim, round); return true; }

/** Everybody is on the island. */
export function begin(sim: Sim) { if (!sim.round) return; sim.round.of = sim.bits.length; for (const b of sim.bits) b.life.round = { of: sim.round.of }; settle(sim); }
/** Somebody is no longer in the match: the one who is left has won it. */
export function settle(sim: Sim) {
  const { round } = sim; if (!round?.of || round.winner || round.over) return; const left = aliveIn(sim); if (left.length > 1) return;
  const winner = left[0]; if (!winner) { round.over = true; return; }
  round.winner = winner; round.victory = ELIMINATION.victory; winner.life.round!.place = 1; winner.upload = null; winner.hp = Math.max(1, winner.hp); winner.shield = 1;
  sim.ring(winner.x, winner.y, 200, '#ffcf5a', true); sim.events.notice(winner, 'round_won');
}
/** The place of somebody who is about to be deleted, and what it takes home of what it carries: the part of it that would have disappeared. */
export function placeOf(sim: Sim, b: Bit): number {
  const { round } = sim, mine = b.life.round; if (!round?.of || !mine) return 0;
  mine.place = aliveIn(sim).length; return mine.place <= PRIZED ? (mine.home = Math.floor(wonOf(b.life, b.tokens) * ELIMINATION.keeps)) : 0;
}

/* ---------- What bots make of it ---------- */
/** Whether it is time for it to go further in, and where to. `now` when it cannot stop for anything. Each one has its own idea of how much time it takes. */
export function refuge(sim: Sim, b: Bit): { x: number; y: number; now: boolean } | null {
  const { round } = sim; if (!round || round.winner || round.stage >= ELIMINATION.edge.length) return null;
  const { to, now } = round, { margin, pace } = ELIMINATION, far = outOf(to, b) + Math.min(margin, to.r * 0.4), late = outOf(now, b) + 60 > 0; if (far <= 0) return null;
  const spare = (round.moving ? 0 : round.left) + ELIMINATION.edge[round.stage]!.moves * 0.4 - far / pace, calm = ((b.id * 37) % 20) + 4; if (!late && spare > calm) return null;
  const a = Math.atan2(b.y - to.y, b.x - to.x) + (((b.id * 53) % 21) - 10) * 0.03, d = Math.max(0, to.r - Math.min(margin * 2, to.r * 0.7));
  return { x: to.x + Math.cos(a) * d, y: to.y + Math.sin(a) * d, now: late || spare < 0 };
}
/** Whether a place will be good for a while: going further for anything is not worth it. */
export const isSafe = (sim: Sim, p: Spot) => { const { round } = sim; return !round || round.stage >= ELIMINATION.edge.length || outOf(round.moving || round.left < 25 ? round.to : round.now, p) < -40; };
/** The way back in, for whoever is about to step out. */
export function inwards(sim: Sim, b: Bit, dir: number): number { const { round } = sim; if (!round || round.stage >= ELIMINATION.edge.length) return dir; const step = { x: b.x + Math.cos(dir) * 90, y: b.y + Math.sin(dir) * 90 }; return outOf(round.now, step) > -30 && gap(round.now, step) > gap(round.now, b) ? Math.atan2(round.to.y - b.y, round.to.x - b.x) : dir; }
/** Nobody leaves others alone at the end. */
export const isFinal = (sim: Sim) => !!sim.round && (sim.round.stage >= LAST_STAGE || (sim.round.stage === LAST_STAGE - 1 && sim.round.moving));
