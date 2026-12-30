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
| `bitlets.io/privacy/` | What the website does with the data of its visitors. The game server has its own page |
| `bitlets.io/es/…` | The same pages in Spanish |
| `play.bitlets.io/` | The official game server. Not part of the site |

The site is not in the server's container: people who host a server get the game and nothing else.

## Put it online

The website goes on the same server as the official game, served by the same proxy. This is for that server: nobody else needs it. First
follow [self-hosting.md](self-hosting.md) with `DOMAIN=play.bitlets.io`, until the game answers. The commands start from `~/bitlets`.

Point three names to the server: `bitlets.io`, `www.bitlets.io` and `play.bitlets.io`.

**1. Build the website and publish it.** It is copied to a volume, `bitlets-site`, from where the proxy reads it.

```bash
cd ~/bitlets && git pull
podman build -t localhost/bitlets-site -f packages/site/deploy/Containerfile --ignorefile packages/site/deploy/Containerfile.ignore --build-arg-file ~/.config/containers/systemd/bitlets/bitlets.env .
podman run --rm --network none --security-opt label=level:s0 -v bitlets-site:/srv/site localhost/bitlets-site
```

The [privacy page](#the-privacy-page) takes from `bitlets.env` who runs the website, so fill that in first. Podman complains that it does
not use the other settings, and that is fine.

`label=level:s0` is for systems with SELinux, such as Fedora: it lets the proxy read what this container writes.

**2. Say what the domain of the website is.** Without this the proxy would not start, and the game would be out too.

```bash
grep -q '^SITE_DOMAIN=' ~/.config/containers/systemd/bitlets/bitlets.env || echo 'SITE_DOMAIN=bitlets.io' >> ~/.config/containers/systemd/bitlets/bitlets.env
```

There, set also `GUIDE_URL=https://bitlets.io`, and the menu of the game links to the guide once the game restarts.

**3. Add it to the proxy,** which asks for the certificates by itself. Only this step interrupts the game, for a few seconds: matches go
on, and players come back to theirs. If you had changed the `Caddyfile`, look at the differences before you copy it.

```bash
cp -r deploy/Caddyfile packages/site/deploy/bitlets-proxy.container.d packages/site/deploy/site.caddy ~/.config/containers/systemd/bitlets/
systemctl --user daemon-reload
systemctl --user restart bitlets-proxy
```

Open `https://bitlets.io`. If something is wrong, `journalctl --user -u bitlets-proxy -n 50` says what.

| To | Do |
|---|---|
| Publish a new version | Step 1. Nobody is disconnected, though the game may stutter while the image is built. If something in `packages/site/deploy` has changed, also step 3 |
| Go back to the last one | `podman run --rm --network none --security-opt label=level:s0 -v bitlets-site:/srv/site localhost/bitlets-site sh /publish.sh back` |
| Take the website down | In `~/.config/containers/systemd/bitlets`, delete `site.caddy` and the folder `bitlets-proxy.container.d`. Then repeat the last two commands of step 3 |

Updating the game as its guide says leaves the website as it is. The proxy keeps no record of who visits either of them.

## The privacy page

`src/privacy` has the text in both languages. Who runs the website, how to reach them and where the server is come from the same settings as
in the game: `OPERATOR_NAME`, `OPERATOR_CONTACT`, `HOSTING_PROVIDER`, `SERVER_COUNTRY` and `LOG_DAYS`. They are never in the repository.
Whatever is missing, the build warns about it and the page says that it is not known. Leave `HOSTING_PROVIDER` out if the computer is
yours: with the country alone, the page does not mention any company.

It is true as long as the website sets no cookies, stores nothing in the browser, asks nothing of other hosts and is served by the proxy of
the game. `test/privacy.test.ts` looks for all of that in the code and in the settings of the proxy. If you change any of it, change the text
and `REVISED` too. Anyone who serves the website in another way has to check what that host keeps.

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
