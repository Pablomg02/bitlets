/**
 * Rules that `@bitlets/shared` does not export. `test/facts.test.ts` checks every one of them against the game.
 */
export const FACTS = {
  health: 100,
  /** Seconds without a scratch before healing starts, and health recovered per second after that. */
  healAfter: 7, healRate: 5,
  spawnShield: 2.5, shield: 1.6, cloak: 2.6,
  pulseDamage: 10, hookDamage: 8, blinkMetres: 5, dashMetres: 5,
  /** The interface shows the tokens of other bits from this amount, and the leader on the map from the other. */
  shownFrom: 60, leaderFrom: 100,
  daySeconds: 480,
  offerSeconds: 10, strayMetres: 25, straySeconds: 3,
  rechargeSeconds: 25,
  /** Speed multipliers. */
  water: 0.55, offRoad: 0.82,
  runOver: 14, blastDamage: 45,
} as const;
