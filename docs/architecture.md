# Architecture

One Node.js process serves the web client, the HTTP API and the matches from a single port and domain. One container is one server.

```
browser ──HTTP──> /            static client
        ──HTTP──> /api/*       accounts, profile, rooms
        ──WS────> /ws          one match
                    │
            Room (simulation + bots) ──counters──> Telemetry ──batches──> SQLite
```

## Match loop

- The simulation in `packages/shared` advances in fixed steps of 1/60 s. The server runs it; the client uses the same movement code to
  predict its own bit.
- The client sends what was pressed on each tick, abilities included, two ticks per message. The server applies one per tick, so
  sending faster never makes anyone faster, and says in every snapshot which one it has reached. The client applies the later ones
  again on top: that is why walking, dashing and blinking never wait for the network.
- The server sends 20 snapshots per second with only what is within 1,500 units of that player. Cloaked bits are left out entirely.
- Snapshots travel in binary (`packages/shared/src/wire.ts`), with only what changed since the last one that player was sent: both ends
  remember it. A connection that cannot keep up skips snapshots, and the next one starts from what it really got. Everything else is JSON,
  and so is all that players send.
- Other entities are drawn slightly in the past (70 to 250 ms, depending on how steady the connection is) and interpolated. Bullets
  are announced once and flown locally, only for show: the server decides who is hit.
- If the connection drops, the bit stays on the island for 20 seconds, vulnerable, and the client returns to it with a one-use token.

## Rooms

- **Play** joins the fullest public room with space, or opens one.
- **Create match** opens a private room with a six-character code. Private rooms never write tokens, collection or telemetry, so
  friends cannot trade deletions for profit.
- Empty rooms close after a minute. One address may have two private rooms open at once.

## Storage

SQLite through `node:sqlite`, in `DATA_DIR`: `bitlets.sqlite` for accounts and `telemetry.sqlite` for match counters. Tokens belong to
one server and never move between servers.

## Accounts

- A name and a password, hashed with scrypt. There is no email: signing up hands out a recovery code, shown once.
- The session is an HTTP-only cookie. The database only stores its hash.
- Guests need nothing. When one uploads, the server keeps the haul for 15 minutes and gives it to the account created with it.
- One life at a time per account: opening a second tab moves the match there.
- When the server shuts down, everything players were carrying goes to their accounts.

## Client

| Path | Contents |
|---|---|
| `src/net` | Connection, prediction of our own bit and interpolation of the rest. Produces a plain scene |
| `src/render` | Draws that scene. Every model is built in code; knows nothing about the network |
| `src/ui` | Menu, match interface and the labels over characters |
| `src/i18n` | All the texts. English is the reference and the tests check that Spanish matches |
| `src/attract.ts` | The match between bots behind the menu, simulated in the browser |

- The menu comes first, in a small script that must not import three.js, not even indirectly. The 3D world loads afterwards
  (`src/render/view.ts`), the bots behind the menu come out once it is prepared, and portraits load when a sheet asks for one
  (`src/render/studio.ts`).
- The page never stops for long. The island is built a few milliseconds per frame, and `Actors.rehearse` lets the browser write one shader
  per frame before anything moves. A new kind of material needs its sample there, or its first appearance will stop a match.
- Quality only changes the resolution and the size of the shadow map, never colours or light (`src/render/quality.ts`). By default it follows
  the time frames take: down within seconds, up seldom. The camera looks down and never sees far, so there is no distance to shorten.
- `npm run build && npx tsx tools/clientperf/measure.ts` measures all this in an installed Chrome: loading, freezes, frame times and draw calls.

## Load

Measured with `npm run loadtest` on one fast core of a laptop (Ryzen AI 7 350, Node 22), in rooms of 40. A tick has 16.7 ms.

| Players | Time per tick | One core | Received per player | Gap between snapshots, p95 / p99 |
|---|---|---|---|---|
| 200 | 2.4 ms | 29% | 1.5 kB/s | 52 / 55 ms |
| 400 | 4.0 ms | 41% | 1.5 kB/s | 52 / 57 ms |
| 800 | 7.6 ms | 79% | 1.4 kB/s | 54 / 70 ms |
| 1,200 | 12.1 ms | 106% | 1.4 kB/s | 60 / 75 ms |
| 1,500 | 13.3 ms | 110% | 1.3 kB/s | 68 / 86 ms |

One core can go over 100% because the garbage collector and telemetry have threads of their own.

- **How many fit:** about 800 on a core like this one, which leaves room for busy moments. With 1,500 everybody still gets 20 snapshots
  per second, but unevenly and with nothing to spare. The cores of a small rented server are slower: measure yours before raising
  `MAX_ROOMS`.
- **Where the time goes:** a third is simulating, a little under a quarter is building the snapshots, a fifth is handing them to the
  network and a seventh is reading what players press.
- **Traffic:** a snapshot takes about 70 bytes. As JSON it took 900. Players send about 1.5 kB per second, still as JSON.
- Telemetry costs under 1 ms of work per second, too little to notice in those figures.

To measure a server, start it with `MAX_PER_ADDRESS=1000` and run `npm run loadtest -- --players 200 --seconds 60`. It fills it with
simulated players, reports how evenly the snapshots arrive and how much they weigh, and fails when a limit is exceeded. `--help` lists
the options. It only accepts servers on the same computer unless you say the server is yours.

To measure a server, start it with `MAX_PER_ADDRESS=1000` and run `npm run loadtest -- --players 200 --seconds 60`. It fills it with
simulated players, reports how evenly the snapshots arrive and how much they weigh, and fails when a limit is exceeded. `--help` lists
the options. It only accepts servers on the same computer unless you say the server is yours.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Port for HTTP and WebSocket |
| `DATA_DIR` | `./data` | Where the database lives |
| `SERVER_NAME` | `Bitlets` | Shown in the menu |
| `ROOM_SIZE` | `40` | Bits per room, bots included |
| `MAX_ROOMS` | `8` | Rooms open at once. A quarter of them, at least one, is kept for public matches |
| `ALLOW_PRIVATE_ROOMS` | `true` | Whether players can create matches |
| `ALLOW_SIGNUP` | `true` | Whether new accounts can be created |
| `TRUST_PROXY` | `false` | Read the client address, host and protocol from the `X-Forwarded-*` headers. Turn it on behind a proxy, and only then |
| `MAX_PER_ADDRESS` | `12` | Connections allowed from one address |
| `SIGNUPS_PER_HOUR` | `5` | New accounts allowed from one address |
| `SOURCE_URL` | this repository | Link to the source code. If you change the game, point it to your version: the licence asks for it |

`GET /healthz` answers `200` with the number of rooms and players. The process saves and exits on `SIGTERM`.
