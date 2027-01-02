/**
 * The pets of a plot: bugs that somebody has brought alive from the island. Pure functions: the page uses them to show what would happen and the server to decide it. What each kind is, is in PETS, in content.ts. They cost nothing, nobody has
 * to feed them, and being away changes nothing. Nobody can sell them either: letting one go gives nothing back.
 */
import { isPet, type PetId } from './content.ts';

/** How many there can be, and how many of them out at once. The rest are at home, in their jars. */
export const KENNEL = { most: 24, out: 4 } as const;
/** Names are chosen from here and never written, so that nobody has to look at what somebody else has written. They are in databases, and each language has its own for each one. Add at the end. */
export const PET_NAMES = ['crumb', 'button', 'pixel', 'noodle', 'pickle', 'biscuit', 'waffle', 'turnip', 'marble', 'sock', 'muffin', 'peanut', 'beep', 'captain', 'professor', 'grandpa', 'duchess', 'lentil', 'olive', 'radish', 'plug', 'floppy', 'spark', 'meatball'] as const;
export type PetName = (typeof PET_NAMES)[number];
export const isPetName = (v: unknown): v is PetName => PET_NAMES.includes(v as never);

/** `id` is never used twice. The first that came goes first. */
export interface Pet { id: number; kind: PetId; name: PetName; out: boolean }
/** Some kinds come in several colours, and each one keeps its own: see the models. */
export const petLook = ({ id }: Pick<Pet, 'id'>) => id % 4;
/** The ones that walk around the plot. */
export const petsOut = (pets: readonly Pet[]) => pets.filter((p) => p.out);

/** What can be asked for: another name, to come out or go in, or to let it go for ever. */
export type PetAsk = { p: 'name'; id: number; name: PetName } | { p: 'out'; id: number; out: boolean } | { p: 'free'; id: number };
/** There is no such pet, or there are already enough outside. */
export type PetRefusal = 'no_thing' | 'pets_out';
/** Does it, or says why not. What it gets stays as it was. */
export function tend(pets: readonly Pet[], o: PetAsk): Pet[] | PetRefusal {
  const it = pets.find((p) => p.id === o.id); if (!it) return 'no_thing'; if (o.p === 'free') return pets.filter((p) => p !== it);
  if (o.p === 'out' && o.out && !it.out && petsOut(pets).length >= KENNEL.out) return 'pets_out';
  return pets.map((p) => (p !== it ? p : o.p === 'name' ? { ...p, name: o.name } : { ...p, out: o.out }));
}
/** How one that has just come is, or null if there is no room for it. It goes out if it can, with a name that no other has, or its owner would not notice that it is there. */
export function newcomer(pets: readonly Pet[], id: number, kind: PetId): Pet | null {
  if (pets.length >= KENNEL.most) return null; const free = PET_NAMES.filter((n) => !pets.some((p) => p.name === n)), names = free.length ? free : PET_NAMES;
  return { id, kind, name: names[(id * 7) % names.length]!, out: petsOut(pets).length < KENNEL.out };
}

/** What the neighbours see of each one that is out. */
export interface SeenPet { kind: PetId; name: PetName; look: number }
export const seenPets = (pets: readonly Pet[]): SeenPet[] => petsOut(pets).map((p) => ({ kind: p.kind, name: p.name, look: petLook(p) }));
/** What a request asks for, with nothing in it but what the rules know. */
export function readPetAsk(v: unknown): PetAsk | 'bad_request' {
  if (typeof v !== 'object' || v === null) return 'bad_request'; const { p, id, name, out } = v as Record<string, unknown>; if (!Number.isSafeInteger(id)) return 'bad_request'; const n = id as number;
  return p === 'free' ? { p, id: n } : p === 'out' && typeof out === 'boolean' ? { p, id: n, out } : p === 'name' && isPetName(name) ? { p, id: n, name } : 'bad_request';
}
/** A stored one as it is used, if its kind is still in the game. A name that is not there any more gives way to the first one. */
export const petFrom = ({ id, kind, name, out }: { id: number; kind: string; name: string; out: number }): Pet | null => (isPet(kind) ? { id, kind, name: isPetName(name) ? name : PET_NAMES[0], out: out !== 0 } : null);
