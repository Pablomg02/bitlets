# Bitlets

A multiplayer browser game about the first conscious AIs fighting over compute.

You are a **bit**. Root, a higher AI, has dropped you on a low-poly island. Hunt **bugs**, collect **tokens**, buy gear from
vending machines, team up or betray, and upload yourself to the cloud before someone deletes you. Matches never end and nobody
wins: you join a running room, play for as long as you like and leave with whatever you managed to keep.

- Plays in the browser. No install and no sign-up needed.
- No loot boxes, no roulettes, nothing sold for real money. Tokens are points, not a cryptocurrency.
- Free software. Anyone can host their own server.

> **Status:** early development, built in the open. There is nothing to play yet: the design is settled and the networked game
> is being built.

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
| `npm run check` | Type checks, tests and builds, before pushing |

Until the server is merged, `npm run dev` only shows a placeholder page on port 5173 and `npm start` exits at once.

## Layout

| Path | Contents |
|---|---|
| `packages/shared` | Island, simulation, balance data and network protocol. Runs on both sides |
| `packages/server` | Rooms, bots, accounts, storage and match telemetry |
| `packages/client` | Rendering, input, menus and translations (English and Spanish) |
| `docs` | [Design](docs/design.md), [architecture](docs/architecture.md) and [telemetry](docs/telemetry.md) |

## Take part

Contributions are welcome: start with [CONTRIBUTING.md](CONTRIBUTING.md) and the
[issues that are ready](https://github.com/Pablomg02/bitlets/issues?q=is%3Aissue+is%3Aopen+label%3Aready). Report vulnerabilities
privately, as [SECURITY.md](SECURITY.md) explains. Everyone follows the [code of conduct](CODE_OF_CONDUCT.md).

## License

Code: [AGPL-3.0](LICENSE). Assets: [CC BY-SA 4.0](LICENSE-ASSETS.md). If you run a modified version for other people, you must
offer them its source code.
