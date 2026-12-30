# Bitlets

![In a town at sunset, a bit makes a giant bug drop its tokens, another uploads theirs to the cloud under fire, and two more ride past on motorbikes. Coming soon to bitlets.io](docs/images/posters/github-en.jpg)

A casual multiplayer extraction game for the browser: fight other bits, collect resources and rule Cache Island.

You play as a **bit**, and everyone on the island is after the same thing: its **tokens**. Hunt **bugs** for them or take them from
other bits, buy gear from vending machines, team up or betray, and upload yourself to the cloud before someone deletes you, because
then you lose what you carry. Matches never end: you join a running room, play for as long as you like and leave with whatever you
managed to keep.

- Plays in the browser. No install and no sign-up needed.
- No loot boxes, no roulettes, nothing sold for real money. Tokens are points, not a cryptocurrency.
- Free software. Anyone can [host their own server](docs/self-hosting.md).

![Two bits meet next to a hardware machine](docs/images/match.jpg)

> **Status:** early development. You can play online with accounts, bots and private matches. Challenges and touch controls are
> still to come.
>
> [**Try it as it is today**](https://pablomg02.github.io/bitlets/): a match against bots, in your browser. Nothing is saved.

## Run it

You need Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Server on port 8080 and client dev server on port 5173 |
| `npm run build` | Builds the client and the server |
| `npm start` | Runs the build: client, API and matches on port 8080 |
| `npm test` | Unit and integration tests |
| `npm run typecheck` | Type checks every package |
| `npm run arena` | Makes bots of each level compete |
| `npm run image` | Builds the image to [run a server](docs/self-hosting.md) with Podman |
| `npm run showcase` | Builds the page that plays without a server |
| `npm run check` | Type checks, tests and builds, before pushing |

## Layout

| Path | Contents |
|---|---|
| `packages/shared` | Island, simulation, balance data and network protocol. Runs on both sides |
| `packages/server` | Rooms, bots, accounts, storage and match telemetry |
| `packages/client` | Rendering, input, menus and translations (English and Spanish) |
| `docs` | [Design](docs/design.md), [architecture](docs/architecture.md), [telemetry](docs/telemetry.md) and [privacy](docs/privacy.md) for hosts |

## Take part

Contributions are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md) and the
[issues that are ready](https://github.com/Pablomg02/bitlets/issues?q=is%3Aissue+is%3Aopen+label%3Aready). Report vulnerabilities
privately, as [SECURITY.md](SECURITY.md) explains. Everyone follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

Code: [AGPL-3.0](LICENSE). Assets: [CC BY-SA 4.0](LICENSE-ASSETS.md). If you run a modified version for other people, you must
offer them its source code.
