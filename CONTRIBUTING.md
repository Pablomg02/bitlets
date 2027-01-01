# Contributing

Bitlets is being built in the open. The game is playable but young, so things move quickly and some issues wait for others.

## Find something to do

- **Take an issue.** Those labelled `ready` do not depend on unmerged work. Comment that you want it and wait for a reply, so two
  people do not build the same thing. An issue labelled `in progress` already has someone on it.
- **Report a bug or suggest an idea** with the issue forms. Security problems go through [SECURITY.md](SECURITY.md) instead.
- **Ask before a large change.** Open an issue first: a pull request nobody expected may be turned down however good it is. Typos and
  small fixes need no issue.

If you take an issue and cannot finish it, say so. Someone else can pick it up from where you left it.

## Send a change

1. Fork the repository and branch from `main`: `feat/…`, `fix/…` or `docs/…`.
2. Stay inside the paths the issue owns. Read [the design](docs/design.md) and [the architecture](docs/architecture.md) first.
3. Run `npm run check`. It needs Node.js 22.13 or newer.
4. Open a pull request that says what changes for the player and how you checked it. Open it as a draft if you want early comments.

GitHub runs the same checks on every pull request. On those from forks, they start once a maintainer approves them. The maintainer
decides what is merged.

## Versions

Each pull request that enters `main` gets a version and a [release](https://github.com/Pablomg02/bitlets/releases) with its title, so write the title for whoever plays. Whoever merges puts the label `size: medium` if it brings
something that players will notice, and the second number goes up; otherwise the third does. Below 1.0.0 the game is an alpha, and the maintainer decides when that ends,
in **Actions > Version > Run workflow**.

Players read what has changed in the game itself, by pressing the version in the menu. With `size: medium`, add the next version, such as `'0.5'`, on top of `news` in `packages/client/src/i18n/en.ts` and `es.ts`: one to
three short sentences about what they can do now, without the insides of it. Something small that they will notice goes as one more line of the version on top, and the rest is not told. If another pull request takes your
number first, yours moves to the next one.

## Code

- TypeScript with erasable syntax only: no `enum`, no parameter properties. Imports carry the `.ts` extension.
- `packages/shared` uses neither DOM nor Node APIs.
- Balance numbers live in `packages/shared/src/content.ts` and `economy.ts`. A change to one says why, with data if there is any.
- Add a test when you change a rule or fix a bug.
- Explain any new dependency in the pull request.

## Language

Code, comments, commits, issues and docs are in English. The game itself ships in English and Spanish: every string a player
reads goes through `packages/client/src/i18n`, never inline. The server sends message codes, not sentences.

## Rules of the game

These are design decisions, not defaults. Do not change them in passing:

- No loot boxes, no paid randomness, nothing sold for real money.
- Challenge rewards are different, never stronger.
- Every body shape has the same hitbox. Skins give no advantage.
- The server decides movement, damage and tokens. The client never tells the server what happened, only what the player pressed.

## Using AI

You may use AI tools; much of this project is built with them. You answer for what you send: read it, run it and be able to explain
it. Coding agents must follow [AGENTS.md](AGENTS.md).

## License of your work

You keep the copyright of what you contribute and license it under the project's terms: [AGPL-3.0](LICENSE) for code and
[CC BY-SA 4.0](LICENSE-ASSETS.md) for assets. Only send work that is yours or whose license allows it, and say where it comes from.

Everyone here follows the [code of conduct](CODE_OF_CONDUCT.md).
