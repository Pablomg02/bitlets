# The website

`packages/site` builds the public pages as plain files: no framework, no server and nothing to install beyond the repository.

```bash
npm run site
```

The result is in `packages/site/dist`. Links are relative, so any static host works.

## Addresses

| Address | What it is |
|---|---|
| `bitlets.io/` | Landing page |
| `bitlets.io/guide/` | Player guide |
| `bitlets.io/developers/` | Developer guide: licences, hosting, the code and contributing |
| `bitlets.io/es/…` | The same pages in Spanish |
| `play.bitlets.io/` | The official game server. Not part of the site |

The site is not in the server's container: people who host a server get the game and nothing else.

## Keeping the guide true

- Names of weapons, bugs, places and keys come from the game's own translations in `packages/client/src/i18n`.
- Numbers come from `packages/shared`. The few rules it does not export are in `src/facts.ts`, and `test/facts.test.ts` checks
  each of them. If you change a rule and that test fails, change the fact and read the chapters that use it.
- `test/site.test.ts` checks links and pictures, and that both languages have the same headings, lists and tables.

## The landing page

It is a trip over the island that takes a day. `src/landing/stops.ts` says where the camera rests, who is there and what time it is, and
the section of the page with the same id has the text, from `src/landing/en.ts` and `es.ts`.

- The first thing people see is a still picture. `page.ts` is tiny and loads the 3D background, `live.ts`, once the page is readable.
- The background is the game's own renderer. If a device has no 3D, or runs badly even with fewer pixels, the still pictures stay.
- With reduced motion or data saving on, the background only moves if the reader presses the button.
- The page works without JavaScript.

After changing a stop or a model, draw the still pictures again:

```bash
CHROME=/path/to/chrome npx tsx packages/site/tools/stills.ts
```

## Writing

Chapters of the player guide are in `src/guide/en.ts` and `src/guide/es.ts`, and their order and groups in `src/guide/index.ts`. The
developer guide is the same in `src/developers`. It explains and links to `docs`, instead of repeating it, and `test/developers.test.ts`
checks its links, commands and settings against the repository. `src/parts.ts` has the
tables, bars and figures. Change both languages in the same commit.

## Pictures

They are drawn with the game's renderer and kept in `public/guide`, so building the site needs no browser. After changing a model or a
scene in `tools/scenes.ts`:

```bash
CHROME=/path/to/chrome npx tsx packages/site/tools/shoot.ts          # every picture
CHROME=/path/to/chrome npx tsx packages/site/tools/shoot.ts goose    # only one
```

`tools/posters.ts` draws the posters in `docs/images/posters`: 1920x1080, 1080x1920 for phones and 1280x640 for GitHub, in both languages.
The battle and the words are in `tools/billboard.ts`.

`tools/game-shots.ts` takes the screenshots of the game itself, in both languages, with a temporary server and database.
