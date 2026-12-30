# The website

`packages/site` builds the public pages as plain files: no framework, no server and nothing to install beyond the repository.

```bash
npx tsx packages/site/build.ts
```

The result is in `packages/site/dist`. Links are relative, so any static host works.

## Addresses

| Address | What it is |
|---|---|
| `bitlets.io/` | Landing page. Until it moves here, it opens the guide |
| `bitlets.io/guide/` | Player guide |
| `bitlets.io/developers/` | Hosting and contributing. Not written yet |
| `bitlets.io/es/…` | The same pages in Spanish |
| `play.bitlets.io/` | The official game server. Not part of the site |

The site is not in the server's container: people who host a server get the game and nothing else.

## Keeping the guide true

- Names of weapons, bugs, places and keys come from the game's own translations in `packages/client/src/i18n`.
- Numbers come from `packages/shared`. The few rules it does not export are in `src/facts.ts`, and `test/facts.test.ts` plays each of
  them. If you change a rule and that test fails, change the fact and read the chapters that use it.
- `test/site.test.ts` checks links and pictures, and that both languages have the same headings, lists and tables.

## Writing

Chapters are in `src/guide/en.ts` and `src/guide/es.ts`, and their order and groups in `src/guide/index.ts`. `src/parts.ts` has the
tables, bars and figures. Change both languages in the same commit.

## Pictures

They are drawn with the game's renderer and kept in `public/guide`, so building the site needs no browser. After changing a model or a
scene in `tools/scenes.ts`:

```bash
CHROME=/path/to/chrome npx tsx packages/site/tools/shoot.ts          # every picture
CHROME=/path/to/chrome npx tsx packages/site/tools/shoot.ts goose    # only one
```

`tools/game-shots.ts` takes the screenshots of the game itself, in both languages, with a temporary server and database.
