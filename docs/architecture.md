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

## Load

Measured with `npm run loadtest` on a laptop (Ryzen AI 7 350, Node 22), everything on one core except telemetry. A tick has 16.7 ms.

| Players | Time per tick | One core | Received per player | Gap between snapshots, p95 / p99 |
|---|---|---|---|---|
| 200 | 2.6 ms | 26% | 16.8 kB/s | 57 / 58 ms |
| 400 | 4.9 ms | 48% | 17.1 kB/s | 57 / 58 ms |
| 800 | 9.1 ms | 86% | 16.9 kB/s | 57 / 66 ms |
| 1,200 | 11.9 ms | 107% | 17.0 kB/s | 59 / 68 ms |

With 200 players, a third of the work is simulating, a little more is building and sending snapshots, and a seventh is reading what players press. A
snapshot takes 900 bytes: 33% is the player's own state, 21% bits, 17% bugs, 18% loot and vehicles, of which 94% to 100% repeats what the
previous one said. Telemetry costs under 1 ms of work per second, too little to notice in those figures.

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
