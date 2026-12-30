# Contributing

1. Pick an issue, or open one before a large change. Issues labelled `ready` do not depend on unmerged work.
2. Branch from `main`: `feat/…`, `fix/…` or `docs/…`.
3. Run `npm run check`. Continuous integration only runs by hand, so nothing else will catch a mistake.
4. Open a pull request that says what changes for the player and how you checked it, with the result of `npm run check`.

## Language

Code, comments, commits, issues and docs are in English. The game itself ships in English and Spanish: every string a player
reads goes through `packages/client/src/i18n`, never inline. The server sends message codes, not sentences.

## Rules of the game

These are design decisions, not defaults. Do not change them in passing:

- No loot boxes, no paid randomness, nothing sold for real money.
- Challenge rewards are different, never stronger.
- Every body shape has the same hitbox. Skins give no advantage.
- The server decides movement, damage and tokens. The client never tells the server what happened, only what the player pressed.
