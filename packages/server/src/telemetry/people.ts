import type { Bit, WeaponId } from '@bitlets/shared';

/**
 * How many different people have held each weapon today. Counting them takes telling them apart, and this is the only place that does it:
 *
 * - An account is one person all day. What is kept of it is its number, until the account is deleted.
 * - A guest is a new person each time they come in, because nothing of theirs lasts. The mark goes on the bit, and goes with it when they leave.
 *
 * Only a count ever comes out. The fields are `#` and not `private` because Node prints the private ones when an object ends up in the log, after an error for example.
 */
export class People {
  #accounts = new Map<WeaponId, Set<number>>();
  /** Those that count and nothing says who they are. */
  #nameless = new Map<WeaponId, number>();
  #visits = new WeakMap<Bit, Set<WeaponId>>();

  /** `account` is null for guests. */
  held(b: Bit, account: number | null) {
    const w = b.weapon.id;
    if (account !== null) { const l = this.#accounts.get(w); if (l) l.add(account); else this.#accounts.set(w, new Set([account])); return; }
    let mine = this.#visits.get(b); if (!mine) this.#visits.set(b, (mine = new Set()));
    if (!mine.has(w)) { mine.add(w); this.#addNameless(w); }
  }
  #addNameless(w: WeaponId) { this.#nameless.set(w, (this.#nameless.get(w) ?? 0) + 1); }
  count(w: WeaponId): number { return (this.#accounts.get(w)?.size ?? 0) + (this.#nameless.get(w) ?? 0); }
  /** The account has been deleted: its number goes at once, and the count does not change. */
  forgetWho(account: number) { for (const [w, l] of this.#accounts) if (l.delete(account)) this.#addNameless(w); }
  /** The same for the ones that somebody deleted from another program, which did not say which. */
  forgetMissing(exists: (account: number) => boolean) { for (const a of new Set([...this.#accounts.values()].flatMap((l) => [...l]))) if (!exists(a)) this.forgetWho(a); }
  /** The day is over. Whoever is still playing counts again in the next one. */
  forget() { this.#accounts = new Map(); this.#nameless = new Map(); this.#visits = new WeakMap(); }
}
