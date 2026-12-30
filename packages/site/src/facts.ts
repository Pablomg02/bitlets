/**
 * Rules that live inside the simulation and are not exported by `@bitlets/shared`. `test/facts.test.ts` plays each of them, so the guide
 * cannot fall behind the game without a test failing.
 */
export const FACTS = {
  health: 100,
  /** Seconds without a scratch before healing starts, and health recovered per second after that. */
  healAfter: 7, healRate: 5,
  spawnShield: 2.5, shield: 1.6, cloak: 2.6,
  pulseDamage: 10, hookDamage: 8,
  daySeconds: 480,
  offerSeconds: 10, strayMetres: 25, straySeconds: 3,
  rechargeSeconds: 25,
  /** Speed multipliers. */
  water: 0.55, offRoad: 0.82,
  runOver: 14, blastDamage: 45,
} as const;
