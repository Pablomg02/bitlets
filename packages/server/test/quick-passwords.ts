import { Passwords } from '../src/storage/passwords.ts';

/** Passwords that cost next to nothing, so the tests do not spend minutes on them. */
export class QuickPasswords extends Passwords {
  /** How long each one takes, for tests about what happens meanwhile. A pause and not work, so it is the same on every machine. */
  delay = 0;
  constructor() { super({ N: 256, r: 8, p: 1 }); }
  protected override async derive(...a: Parameters<Passwords['derive']>) { if (this.delay) await new Promise((ok) => setTimeout(ok, this.delay)); return super.derive(...a); }
}
