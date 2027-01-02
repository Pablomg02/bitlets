import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box } from './page.ts';
import { KENNEL, METRE, PET_IDS, PET_NAMES, newPlot, tend, type Pet, type PetAsk, type PlotState, type SeenPet } from '@bitlets/shared';
import { en } from '../src/i18n/en.ts';
import { es } from '../src/i18n/es.ts';
import type { ApiError, Result } from '../src/net/api.ts';
import { HALF } from '../src/plot/layout.ts';
import { Herd } from '../src/plot/pets.ts';
import { PlotStore } from '../src/plot/store.ts';
import { toCatch } from '../src/ui/jars.ts';
import { kennel, type Petting } from '../src/plot/kennel.ts';

const pet = (id: number, out = true, kind: Pet['kind'] = 'leak'): Pet => ({ id, kind, name: PET_NAMES[id]!, out }), all: SeenPet[] = PET_IDS.map((kind, look) => ({ kind, name: PET_NAMES[look]!, look }));

test('each kind goes around the plot in its own way, and never out of it', () => {
  const herd = new Herd(newPlot(), all, 7), owner = { x: 150, z: 120 }, at = (k: string) => herd.views().find((v) => v.type === k)!, before = new Map(herd.views().map((v) => [v.type, { ...v }])), walked = new Map<string, number>();
  for (let i = 0; i < 60 * 60; i++) { const was = herd.views(); herd.step(1 / 60, owner); herd.views().forEach((v, k) => { walked.set(v.type, (walked.get(v.type) ?? 0) + Math.hypot(v.x - was[k]!.x, v.y - was[k]!.y)); assert.ok(Math.abs(v.x) <= HALF && Math.abs(v.y) <= HALF, `${v.type} has left`); }); }
  assert.deepEqual([at('miner').x, at('miner').y], [before.get('miner')!.x, before.get('miner')!.y]); assert.ok(walked.get('daemon')! > walked.get('worm')!); assert.ok(walked.get('worm')! > 200); assert.ok(Math.hypot(at('sniffer').x - owner.x, at('sniffer').y - owner.z) < 3.5 * METRE, 'next to its owner');
  const spot = [at('shell').x, at('shell').y]; for (let i = 0; i < 600; i++) herd.step(1 / 60, owner); assert.ok(Math.hypot(at('shell').x - spot[0]!, at('shell').y - spot[1]!) < METRE, 'it has got to its post');
});
test('putting one away leaves the others where they are, and a finger finds the closest', () => {
  const herd = new Herd(newPlot(), all.slice(0, 3), 3); for (let i = 0; i < 300; i++) herd.step(1 / 60, { x: 0, z: 0 }); const [, b, c] = herd.views(); herd.update(newPlot(), all.slice(1, 3)); assert.deepEqual(herd.views().map((v) => [v.x, v.y]), [[b!.x, b!.y], [c!.x, c!.y]]);
  const flat = ([x, , z]: [number, number, number]) => [x, z]; assert.equal(herd.at(c!.x + 2, c!.y, flat, 30), 1); assert.equal(herd.at(9999, 0, flat, 30), null); assert.equal(herd.at(c!.x + 2, c!.y, flat, 30, () => true), null, 'behind something');
});
test('what is asked for shows at once, and goes back if the server says no', async () => {
  let pets = [pet(1), pet(2, false)]; const refuse: ApiError[] = [], state = (): Result<PlotState> => ({ ok: true, value: { plot: newPlot(), now: Date.now(), pets } }), rest = async () => { for (let i = 0; i < 50 && s.busy; i++) await new Promise((r) => setTimeout(r)); };
  const s = new PlotStore({ load: async () => state(), build: async () => ({ ok: false, error: 'server' }), pet: async (o: PetAsk) => { await new Promise((r) => setTimeout(r)); const e = refuse.shift(); if (e) return { ok: false, error: e }; const r = tend(pets, o); if (typeof r === 'string') return { ok: false, error: r }; pets = r; return state(); } }, { tokens: () => 0, take: () => {} }); await s.load();
  assert.ok(s.pet({ p: 'name', id: 1, name: 'beep' })); assert.ok(s.pet({ p: 'out', id: 2, out: true })); assert.deepEqual(s.pets.map((p) => [p.name, p.out]), [['beep', true], [PET_NAMES[2], true]]); await rest(); assert.deepEqual(s.pets, pets); assert.equal(pets[0]!.name, 'beep');
  assert.equal(s.pet({ p: 'free', id: 77 }), false); refuse.push('offline'); assert.ok(s.pet({ p: 'free', id: 1 })); assert.equal(s.pets.length, 1); await rest(); assert.equal(s.pets.length, 2); s.forget(); assert.deepEqual(s.pets, []);
});
test('the panel does not let out too many, and asks before letting one go', () => {
  const pets = [...Array.from({ length: KENNEL.out }, (_, i) => pet(i)), pet(9, false)], asked: PetAsk[] = []; let now: Petting = { id: null, sure: false };
  const draw = () => { const b = new Box('div'); b.append(...(kennel(pets, now, { ask: (o) => asked.push(o), show: (p) => { now = p; } }) as unknown as Box[])); return b; }, press = (text: string) => draw().querySelectorAll('button').find((b) => b.text === text)!;
  assert.equal(press(en.pets.out).disabled, true); assert.equal(draw().querySelectorAll('.asked').length, pets.length); now = { id: 9, sure: false }; press(en.pets.free).onclick!({}); assert.deepEqual([asked.length, now.sure], [0, true]); press(en.pets.freeSure).onclick!({}); assert.deepEqual(asked, [{ p: 'free', id: 9 }]);
  press(en.petNames.captain).onclick!({}); assert.deepEqual(asked.at(-1), { p: 'name', id: 9, name: 'captain' });
});
test('every name is there in both languages, and no two are alike', () => { for (const d of [en, es]) { assert.equal(new Set(PET_NAMES.map((n) => d.petNames[n])).size, PET_NAMES.length); assert.ok(d.error.pets_out); } });
test('the button of the jar lights up only for what it would catch', () => {
  const look = (o: { hp?: number; x?: number; walls?: boolean }) => toCatch({ me: { patches: ['patch', 'jar'] }, id: 1, world: { sees: () => !o.walls }, scene: { bits: [{ id: 1, x: 0, y: 0 }], bugs: [{ type: 'leak', x: o.x ?? 50, y: 0, hp: o.hp ?? 0.4 }] } } as never)!;
  assert.ok(look({}).near); assert.equal(look({}).slot, 1); for (const o of [{ hp: 0.6 }, { x: 200 }, { walls: true }]) assert.equal(look(o).near, null); assert.equal(look({ x: 200 }).weak.length, 1, 'but it shows that it is weak');
});
