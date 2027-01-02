/** Somebody who defends a plot, as plain as it gets, and plots with as many defences as some tokens buy. */
import { DEFENCES, DEFENCE_IDS, DOORWAY, Defence, PLOT, PRESS, Rng, act, angleTo, areaOf, defencesOf, houseArea, isDefence, isLand, leftOf, newPlot, nextDefence, overlap, packTick, replay, thingOf, unpackTick, yardPlan, type DefenceId, type InputTick, type Plot } from '@bitlets/shared';

import { DIARIES } from '../../packages/shared/src/diaries.ts';

const LATER = 86_400_000 * 400;
/** How they play: seconds to react, how far off they aim, in radians, and whether they fight at all. */
export interface Player { react: number; slip: number; fights: boolean }
export const PLAYERS = { away: { react: 9, slip: 0, fights: false }, learning: { react: 0.4, slip: 0.16, fights: true }, good: { react: 0.2, slip: 0.06, fights: true } } as const satisfies Record<string, Player>;
export type PlayerId = keyof typeof PLAYERS;

/** What it presses on each step. It stays between the house and whoever is closest to it, steps back from what bites and mends what is hurt when there is nothing to shoot at. */
export function hands(who: Player, seed: number) {
  const rng = new Rng(seed ^ 0x77); let a = 0, slip = 0, on = 0, since = 0, side = 1;
  return (g: Defence): InputTick => {
    const { me } = g; if (!who.fights || me.gone) return unpackTick(packTick({ mx: 0, my: 0, a, press: 0 }), 0)!; const d = (o: { x: number; y: number }) => Math.hypot(o.x - me.x, o.y - me.y);
    if (g.ticks % 15 === 0) { slip = (rng.range(-1, 1) + rng.range(-1, 1)) * who.slip; if (rng.chance(0.08)) side = -side; } const foes = g.foes.filter((f) => d(f.bug) < 470), home = g.door, it = foes.sort((p, q) => d(p.bug) + Math.hypot(p.bug.x - home.x, p.bug.y - home.y) * 0.7 - d(q.bug) - Math.hypot(q.bug.x - home.x, q.bug.y - home.y) * 0.7)[0]; since += 1 / 60; if ((it?.bug.id ?? 0) !== on) { on = it?.bug.id ?? 0; since = 0; }
    let mx = 0, my = 0, press = 0; if (it) {
      const o = it.bug, far = d(o), to = Math.atan2(o.y + o.vy * (far / 820) - me.y, o.x + o.vx * (far / 820) - me.x) + slip; a += angleTo(a, to) * 0.25; if (since > who.react && Math.abs(angleTo(a, to)) < 0.12) press |= PRESS.fire;
      const close = foes.filter((f) => d(f.bug) < 110); if (close.length >= 2 && since > who.react) press |= PRESS.second; for (const f of close) { mx -= (f.bug.x - me.x) / 60; my -= (f.bug.y - me.y) / 60; } if (!close.length && far > 300) { mx = Math.cos(to); my = Math.sin(to); } mx += Math.cos(to + 1.57 * side) * 0.5 + (home.x - me.x) / 500; my += Math.sin(to + 1.57 * side) * 0.5 + (home.y - me.y) / 500;
    } else { const hurt = g.posts.filter((p) => !p.bit.gone && p.bit.hp < p.whole * 0.9).sort((p, q) => d(p.bit) - d(q.bit))[0], go = hurt && g.toFall < 4 ? hurt.bit : home; if (d(go) > 50) { mx = go.x - me.x; my = go.y - me.y; } }
    return unpackTick(packTick({ mx, my, a, press }), 0)!;
  };
}

/** Buys defences with so many tokens, a bit of each, and always the best that it costs the least to get to. They go around the house, and what costs little makes way for them, energy too. */
export function defended(plot: Plot, tokens: number, only: readonly DefenceId[] = DEFENCE_IDS): Plot {
  let left = tokens; const want: Record<DefenceId, number> = { turret: 5, mortar: 2, captcha: 1 }, house = houseArea(plot.house), mid = { x: PLOT.cells / 2, y: house.y + house.d / 2 + 2 };
  const put = (kind: DefenceId): boolean => {
    const n = defencesOf(plot).length, { w, d } = thingOf(kind), ring = kind === 'mortar' ? 4.5 : 6, spots: { x: number; y: number; k: number }[] = []; if (!leftOf(plot, kind)) return false;
    for (let y = 0; y + d <= PLOT.cells; y++) for (let x = 0; x + w <= PLOT.cells; x++) { const a = areaOf(kind, { x, y, turn: 0 }); if (overlap(a, house) || overlap(a, DOORWAY)) continue; const near = Math.min(9, ...defencesOf(plot).map((t) => Math.hypot(t.x - x, t.y - y))); spots.push({ x, y, k: Math.abs(Math.hypot(x + w / 2 - mid.x, y + d / 2 - mid.y) - ring) - near * 0.8 + ((x * 7 + y * 13 + n) % 5) * 0.05 + plot.things.reduce((m, t) => m + (t.floor === null && !isLand(t) && overlap(a, areaOf(t.kind, t)) ? thingOf(t.kind).price / 150 : 0), 0) }); }
    for (const { x, y } of spots.sort((p, q) => p.k - q.k).slice(0, 90)) { let next = plot; for (const t of plot.things) if (t.floor === null && !thingOf(t.kind).compute && thingOf(t.kind).price <= 2000 && !isDefence(t.kind) && overlap(areaOf(kind, { x, y, turn: 0 }), areaOf(t.kind, t))) { const r = act(next, { a: 'sell', id: t.id }, LATER); if (typeof r !== 'string') next = r.plot; } const r = act(next, { a: 'put', kind, floor: null, x, y, turn: 0 }, LATER); if (typeof r !== 'string') { plot = { ...r.plot, past: { n: 0, done: [] } }; return true; } }
    return false;
  };
  for (let n = 0; n < 200; n++) {
    const have = defencesOf(plot), kind = [...only].filter((k) => DEFENCES[k][0].price <= left || !have.length).sort((p, q) => have.filter((t) => t.kind === p).length / want[p] - have.filter((t) => t.kind === q).length / want[q])[0] ?? only[0]!, price = DEFENCES[kind][0].price, up = have.filter((t) => nextDefence(t) !== null).sort((p, q) => nextDefence(p)! - nextDefence(q)!)[0];
    const better = up ? nextDefence(up)! : Infinity; if (price <= left && price <= better * 1.5 && put(kind)) { left -= price; continue; } if (!up || better > left) { if (price <= left && put(kind)) { left -= price; continue; } break; } const r = act(plot, { a: 'improve', id: up.id }, LATER); if (typeof r === 'string') break; plot = { ...r.plot, past: { n: 0, done: [] } }; left -= r.cost;
  }
  return plot;
}
/** A plot as bots of the city build it, with so many tokens, and then defences. */
export const plotWith = (tokens: number, defences: number, seed: number, only?: readonly DefenceId[]) => defended(tokens ? replay(DIARIES[seed % DIARIES.length]!, tokens) : newPlot(), defences, only);

export interface Round { held: number; seconds: number; broken: number; posts: number; tape: string }
export function round(plot: Plot, who: Player, seed: number, broken: readonly number[] = []): Round {
  const g = new Defence({ seed, plan: yardPlan(plot), broken }), press = hands(who, seed); const tape: string[] = []; while (!g.over) { const q = press(g); tape.push(packTick({ mx: q[0], my: q[1], a: q[2] / 100, press: q[3] })); g.tick(q); } return { held: g.held, seconds: g.ticks / 60, broken: g.broken.length, posts: g.posts.length, tape: tape.join('') };
}
