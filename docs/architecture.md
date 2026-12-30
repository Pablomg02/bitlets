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
- The client sends what the player presses. The server sends 20 snapshots per second with only what is near that player.
- Other entities are drawn about 100 ms in the past and interpolated. Bullets are announced once and flown locally.

## Rooms

- **Play** joins the fullest public room with space, or opens one.
- **Create match** opens a private room with a six-character code. Private rooms never write tokens, collection or telemetry, so
  friends cannot trade deletions for profit.
- Empty rooms close after a minute.

## Storage

SQLite through `node:sqlite`, in `DATA_DIR`. Tokens belong to one server and never move between servers.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Port for HTTP and WebSocket |
| `DATA_DIR` | `./data` | Where the database lives |
| `SERVER_NAME` | `Bitlets` | Shown in the menu |
| `ROOM_SIZE` | `40` | Bits per room, bots included |
| `MAX_ROOMS` | `8` | Rooms open at once |
| `ALLOW_PRIVATE_ROOMS` | `true` | Whether players can create matches |
| `ALLOW_SIGNUP` | `true` | Whether new accounts can be created |
| `TRUST_PROXY` | `false` | Read the client address from `X-Forwarded-For` |
| `MAX_PER_ADDRESS` | `12` | Connections allowed from one address |
| `SIGNUPS_PER_HOUR` | `5` | New accounts allowed from one address |

`GET /healthz` answers `200` with the number of rooms and players. The process saves and exits on `SIGTERM`.
