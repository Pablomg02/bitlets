import type { Bit, WeaponId } from '@bitlets/shared';

/**
 * How many different people have held each weapon today. Counting them takes telling them apart, and this is the only place that does it:
 *
 * - An account is one person all day. What is kept of it is its number.
 * - A guest is a new person each time they come in, because nothing of theirs lasts. The mark goes on the bit, and goes with it when they leave.
 *
 * Only a count ever comes out. The fields are `#` and not `private` because Node prints the private ones when an object ends up in the log, after an error for example.
 */
export class People {
  #accounts = new Map<WeaponId, Set<number>>();
  #guests = new Map<WeaponId, number>();
  #visits = new WeakMap<Bit, Set<WeaponId>>();

  /** `account` is null for guests. */
  held(b: Bit, account: number | null) {
    const w = b.weapon.id;
    if (account !== null) { const l = this.#accounts.get(w); if (l) l.add(account); else this.#accounts.set(w, new Set([account])); return; }
    let mine = this.#visits.get(b); if (!mine) this.#visits.set(b, (mine = new Set()));
    if (!mine.has(w)) { mine.add(w); this.#guests.set(w, (this.#guests.get(w) ?? 0) + 1); }
  }
  count(w: WeaponId): number { return (this.#accounts.get(w)?.size ?? 0) + (this.#guests.get(w) ?? 0); }
  /** The day is over. Whoever is still playing counts again in the next one. */
  forget() { this.#accounts = new Map(); this.#guests = new Map(); this.#visits = new WeakMap(); }
}
