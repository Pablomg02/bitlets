import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KENNEL, PET_IDS, PET_NAMES, newcomer, petFrom, petsOut, seenPets, tend, type Pet } from '../src/index.ts';

const pet = (id: number, out = true): Pet => ({ id, kind: 'leak', name: PET_NAMES[id % PET_NAMES.length]!, out });

test('each one that comes has a name that no other has, and goes out while there is room outside', () => {
  const pets: Pet[] = []; for (let id = 1; id <= KENNEL.most; id++) pets.push(newcomer(pets, id, PET_IDS[id % PET_IDS.length]!)!);
  assert.equal(new Set(pets.map((p) => p.name)).size, Math.min(KENNEL.most, PET_NAMES.length)); assert.equal(petsOut(pets).length, KENNEL.out); assert.equal(newcomer(pets, 99, 'leak'), null);
});

test('what is asked for changes only that one, and the list that it gets stays as it was', () => {
  const pets = [...Array.from({ length: KENNEL.out }, (_, i) => pet(i + 1)), pet(9, false)], was = JSON.stringify(pets);
  assert.equal(tend(pets, { p: 'out', id: 9, out: true }), 'pets_out'); assert.deepEqual(tend(pets, { p: 'out', id: 1, out: true }), pets, 'asking twice is not a mistake'); assert.equal(tend(pets, { p: 'free', id: 77 }), 'no_thing');
  const named = tend(pets, { p: 'name', id: 9, name: 'beep' }); assert.ok(typeof named !== 'string' && named.at(-1)!.name === 'beep' && named.length === pets.length); assert.equal(tend(pets, { p: 'free', id: 1 }).length, pets.length - 1); assert.equal(JSON.stringify(pets), was);
});

test('a stored one from another version does not break the plot', () => {
  assert.equal(petFrom({ id: 1, kind: 'dragon', name: 'crumb', out: 1 }), null); assert.deepEqual(petFrom({ id: 1, kind: 'leak', name: 'gone', out: 0 }), { id: 1, kind: 'leak', name: PET_NAMES[0], out: false });
  assert.deepEqual(seenPets([pet(5), pet(6, false)]), [{ kind: 'leak', name: PET_NAMES[5], look: 1 }]);
});
