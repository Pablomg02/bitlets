# The website

`packages/site` builds the public pages as plain files: no framework, no server and nothing to install beyond the repository.

```bash
npm run site
```

The result is in `packages/site/dist`. Links are relative, so any static host works.

## Addresses

| Address | What it is |
|---|---|
| `/` | Landing page |
| `/guide/` | Player guide |
| `/developers/` | Developer guide: licences, hosting, the code and contributing |
| `/privacy/` | What the website does with the data of its visitors. The game server has its own page |
| `/es/…` | The same pages in Spanish |

The official website is `bitlets.io`, on [GitHub Pages](#before-the-game-opens), and its game goes at `play.bitlets.io`. The site is not in the server's container: people who host a
server get the game and nothing else. If they want a website, they can link to the official one with `GUIDE_URL=https://bitlets.io`, or
[have their own](#put-it-online).

## Whose website it is

Without settings the build makes the official website. These, with the same names as in `bitlets.env`, make it somebody else's:

| Setting | What it changes |
|---|---|
| `SITE_DOMAIN` | The domain of the website, such as `example.com`, for search engines and shared links |
| `DOMAIN` | The domain of the game, such as `play.example.com`. The Play buttons go there |
| `SOURCE_URL` | The code of your version. If you changed the game or this website, their licence asks you to offer it |
| `ROOM_SIZE` | How many bits the guide says that an island has |
| `SUGGESTIONS` | With `true`, the landing page has a button to the form for suggestions of the game. Set it once the server has it on |
| `COMING_SOON` | With `true`, the pages say "Coming soon" instead of having a Play button, and nothing leads to the game. The game has no such setting, and the container of the website does not take it |
| `VERSION` | The version of the game, such as `0.1.0`. Without it, or below 1.0.0, the landing page says that the game is an alpha and that progress may go back to zero |
| `NETWORK_PROVIDER` | The company that visits pass through before they get to the server, such as `Cloudflare`. [The privacy page](#the-privacy-page) names it |
| `OPERATOR_NAME` and others | [Who answers for the website](#the-privacy-page) |

Prices, damage and the rest of the numbers come from the code, so a changed game gets a guide with its own numbers. The developer guide is
about the original project and always links to it.

What no setting changes is in `src`, for you to edit:

- **Without sign-ups or private matches,** the landing page and the chapters about accounts, friends, tokens, the island and the inventory
  still talk about them.
- **`SERVER_NAME` does not change the website.** The name is in the texts, and the logo in `packages/client/public/brand`.
- **The licences.** Every page says that it is based on Bitlets and links to the original and to the licence of its texts and pictures. Keep
  that, and say what you changed.

## Put it online

### Next to the game

The website goes on the same server as the game, served by the same proxy. First follow [self-hosting.md](self-hosting.md) until the game
answers. The commands start from the folder with the code of your game: `~/bitlets`, or the one with your version.

The website and the game need different domains. If the game is at `example.com` now, move it first: change `DOMAIN` to `play.example.com`,
and restart the game and the proxy. Then point the two of the website to the same server: `example.com` and `www.example.com`.

**1. Say what the domain of the website is.** Put your own instead of `example.com`:

```bash
echo 'SITE_DOMAIN=example.com' >> ~/.config/containers/systemd/bitlets/bitlets.env
```

In that file, `DOMAIN` is already the domain of the game. Fill in who runs it, if you had not yet, and set `GUIDE_URL=https://example.com`
so that the menu of the game links to the guide. The game reads it when it restarts.

**2. Build the website and publish it.** Do it with the same code as the game that is running, so that the guide has its numbers. It is
copied to a volume, `bitlets-site`, from where the proxy reads it.

```bash
podman build -t localhost/bitlets-site -f packages/site/deploy/Containerfile --ignorefile packages/site/deploy/Containerfile.ignore --build-arg "VERSION=$(git describe --tags --abbrev=0 | cut -c 2-)" --build-arg-file ~/.config/containers/systemd/bitlets/bitlets.env .
podman run --rm --network none --security-opt label=level:s0 -v bitlets-site:/srv/site localhost/bitlets-site
```

The first time with those settings, the build says near the end whose website it is. A setting that makes no sense stops it. Podman complains that it does not use the other settings, and that is fine.
`label=level:s0` is for systems with SELinux, such as Fedora: it lets the proxy read what this container writes.

**3. Add it to the proxy,** which asks for the certificates by itself. Only this step interrupts the game, for a few seconds: matches go
on, and players come back to theirs. If you had changed the `Caddyfile`, look at the differences before you copy it.

```bash
cp -r deploy/Caddyfile packages/site/deploy/bitlets-proxy.container.d packages/site/deploy/site.caddy ~/.config/containers/systemd/bitlets/
systemctl --user daemon-reload
systemctl --user restart bitlets-proxy
```

Open the website. If something is wrong, `journalctl --user -u bitlets-proxy -n 50` says what. The usual reason is step 1: without
`SITE_DOMAIN`, or with the domain of the game in it, the proxy does not start, and the game is out too.

| To | Do |
|---|---|
| Publish a new version, or a change in the settings | [Update the game](self-hosting.md#update) first, and then step 2. Nobody is disconnected, though the game may stutter while the image is built. If something in `packages/site/deploy` has changed, also step 3 |
| Go back to the last one | `podman run --rm --network none --security-opt label=level:s0 -v bitlets-site:/srv/site localhost/bitlets-site sh /publish.sh back` |
| Take the website down | In `~/.config/containers/systemd/bitlets`, delete `site.caddy` and the folder `bitlets-proxy.container.d`. Then repeat the last two commands of step 3, and empty `GUIDE_URL` |

Updating the game as its guide says leaves the website as it is. The proxy keeps no record of who visits either of them.

### Anywhere else

Any place that serves files will do, at the root of a domain. That includes your own proxy, if you do not use the one of the game. You need
Node.js 22.13 or newer, and `npm install` once. Build it with your settings in front of the command, because here nobody reads
`bitlets.env`, and upload what is in `packages/site/dist`:

```bash
SITE_DOMAIN=example.com DOMAIN=play.example.com OPERATOR_NAME="Marina Ejemplo" OPERATOR_CONTACT=hello@example.com npm run site
```

Add `SOURCE_URL` if you changed anything, and `ROOM_SIZE` and `SUGGESTIONS` if you changed them on the server.

If another company serves the files, it probably writes down the addresses of the visitors. Set `HOSTING_PROVIDER`,
`SERVER_COUNTRY` and `LOG_DAYS` to what is true of that place, and read [the privacy page](#the-privacy-page) before you open. Show
`404.html` for wrong addresses, if you can.

### Before the game opens

`.github/workflows/pages.yml` publishes the official website on GitHub Pages after every change in `main`, once the change has its version. The [game without a server](architecture.md#without-a-server) goes
with it, in `/demo/`, and no page links to it. What changes without touching the code are variables of the repository, in **Settings > Secrets and variables > Actions > Variables**:

| Variable | Without it | What to write |
|---|---|---|
| `COMING_SOON` | `true`: the pages say "Coming soon", and nothing leads to the game | `false` to open the game |
| `DOMAIN` | The Play buttons go to `play.bitlets.io` | Where the game is, without `https://`, if it is somewhere else |
| `SUGGESTIONS` | No button for suggestions | `true`, if the server has them on too |
| `OPERATOR_NAME`, `OPERATOR_CONTACT` | The privacy page says that they are missing | Who answers for the website. Both are public |

#### Open the game

1. Play a match at the address of the game, from outside your network.
2. Set `COMING_SOON` to `false`, and the others if you need them.
3. In **Actions > Pages**, press **Run workflow**. In a couple of minutes the Play buttons are there.

To close it again, delete `COMING_SOON` or set it to `true`, and run it again. The game goes on for whoever knows its address.

The website stays on GitHub Pages and only the game is on the server:

- With `HOSTING_PROVIDER=GitHub Pages`, which the workflow sets, the privacy page says what GitHub does with the addresses of visitors.
- The domain is in **Settings > Pages** of the repository, and its DNS records point to GitHub without a proxy in between: in Cloudflare, **DNS only**. A proxy would be one more company that sees the
  visitors, and the page does not mention any. The name of the game does go through one if it is behind [a tunnel](cloudflare-tunnel.md).
- To move the website to the server some day, follow [Next to the game](#next-to-the-game), point the records there, take the domain out of
  **Settings > Pages** and disable the workflow.

## The privacy page

`src/privacy` has the text in both languages. Who runs the website, how to reach them and where the server is come from the same settings as
in the game: `OPERATOR_NAME`, `OPERATOR_CONTACT`, `HOSTING_PROVIDER`, `SERVER_COUNTRY` and `LOG_DAYS`. They are never in the repository.
Whatever is missing, the build warns about it and the page says that it is not known. Leave `HOSTING_PROVIDER` out if the computer is
yours: with the country alone, the page does not mention any company. If there is one in front of the server, set `NETWORK_PROVIDER` too. Nobody warns about that one, because most have none.
[What the page says of it](privacy.md#a-company-in-front-of-the-server) is the same as in the game. It
cannot go with `HOSTING_PROVIDER=GitHub Pages`: the page does not know what each of the two would see, so the build stops.

It is true as long as the website sets no cookies, stores nothing in the browser, asks nothing of other hosts and is served by the proxy of
the game or by GitHub Pages. `test/privacy.test.ts` looks for all of that in the code and in the settings of the proxy. The game in
`/demo/` is the exception: it keeps its options in the browser, and no page leads to it. If you change any of it, change the text
and `REVISED` too. Anyone who serves the website in another way has to check what that host keeps.

## Keeping the guide true

- Names of weapons, bugs, places and keys come from the game's own translations in `packages/client/src/i18n`.
- Numbers come from `packages/shared`. The few rules it does not export are in `src/facts.ts`, and `test/facts.test.ts` checks
  each of them. If you change a rule and that test fails, change the fact and read the chapters that use it.
- `test/site.test.ts` checks links and pictures, and that both languages have the same headings, lists and tables.

## The landing page

It is a trip over the island that takes a day. `src/landing/stops.ts` says where the camera rests, who is there and what time it is, and
the section of the page with the same id has the text, from `src/landing/en.ts` and `es.ts`.

- Each paragraph is a step, and the title goes with the first one. With enough room, a section shows all its steps at once. On phones and in
  low windows each step is a plate of its own, below the scene or next to it, and they take turns while the camera waits. A paragraph that is
  too long for a small phone makes `test/site.test.ts` fail: split it in two.
- `landing.css` decides the layout by the size of the screen. `PHONE` in `index.ts`, `page.ts` and `journey.ts` have the same limits, so that
  the scene is in the part that the text leaves free. `phone` in a stop frames it for upright phones.
- The first thing people see is a still picture. `page.ts` is tiny and loads the 3D background, `live.ts`, once the page is readable.
- The background is the game's own renderer. If a device has no 3D, or runs badly even with fewer pixels, the still pictures stay.
- With reduced motion or data saving on, the background only moves if the reader presses the button.
- The page works without JavaScript.

After changing a stop, how it is framed or a model, draw the still pictures again:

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
