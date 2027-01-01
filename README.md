# Bitlets

![In a town at sunset, a bit makes a giant bug drop its tokens, another uploads theirs to the cloud under fire, and two more ride past on motorbikes. Coming soon to bitlets.io](docs/images/posters/github-en.jpg)

A casual multiplayer extraction game for the browser: fight for the resources of Cache Island, get them out in time and build your house.

You play as a **bit**, and everyone on the island is after the same thing: its **tokens**. Hunt **bugs** for them or take them from
other bits, buy gear from vending machines, team up or betray, and upload yourself to the cloud before someone deletes you, because
then you lose what you carry. Matches never end: you join a running room, play for as long as you like and leave with whatever you
managed to keep.

What you keep is above all for your **house**, the data centre of the AI you play for. It starts with an old computer and grows with
servers and the energy to run them, and what counts is how much they can compute. The tokens also buy looks, which never help in a match.
It stands in a city, next to those of your neighbours, and every week it scores in a league of people and bots of its size.

- Plays in the browser. No install and no sign-up needed.
- No loot boxes, no roulettes, nothing sold for real money. Tokens are points, not a cryptocurrency.
- Free software. Anyone can [host their own server](docs/self-hosting.md).

![Two bits meet next to a machine](docs/images/match.jpg)

> **Status:** alpha. It changes a lot, and the progress of everybody may go back to zero. The official server opens soon. Until then you can [run it yourself](#run-it), with accounts, bots and
> private matches. It works on phones and tablets too.
>
> [**The website**](https://bitlets.io) has the player guide and the developer guide.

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
| `npm run site` | Builds the website |
| `npm run showcase` | Builds the page that plays without a server |
| `npm run check` | Type checks, tests and builds, before pushing |

## Layout

| Path | Contents |
|---|---|
| `packages/shared` | Island, simulation, balance data and network protocol. Runs on both sides |
| `packages/server` | Rooms, bots, accounts, storage and match telemetry |
| `packages/client` | Rendering, input, sound, menus and translations (English and Spanish) |
| `packages/site` | [The website](docs/site.md): landing page, player guide and developer guide |
| `docs` | [Design](docs/design.md), [architecture](docs/architecture.md), [telemetry](docs/telemetry.md), [hosting](docs/self-hosting.md), [security](docs/security.md) and [privacy](docs/privacy.md) for hosts |

## Take part

Contributions are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md) and the
[issues that are ready](https://github.com/Pablomg02/bitlets/issues?q=is%3Aissue+is%3Aopen+label%3Aready). Report vulnerabilities
privately, as [SECURITY.md](SECURITY.md) explains. Everyone follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

Code: [AGPL-3.0](LICENSE). Assets: [CC BY-SA 4.0](LICENSE-ASSETS.md). If you run a modified version for other people, you must
offer them its source code.
