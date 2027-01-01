# Run your own server

You need a computer, a domain and Podman. At the end, people play at `https://your-domain`, and the game starts by itself when the
computer does. If you cannot or do not want to open ports, follow [A server behind a Cloudflare Tunnel](cloudflare-tunnel.md) instead.

```
players ──443──> proxy (Caddy) ──> game ──> volume bitlets-data
                 certificates      one process, one database
```

- [What you need](#what-you-need)
- [First start](#first-start)
- [Day to day](#day-to-day)
- [Look after the accounts](#look-after-the-accounts)
- [Tell players something](#tell-players-something), and [put everybody back to zero](#put-everybody-back-to-zero)
- [Read what players suggest](#read-what-players-suggest)
- [What protects it, and what is up to you](security.md)
- [Update](#update)
- [Back up](#back-up) and [restore](#restore)
- [Use another proxy](#use-another-proxy)
- [Have your own website and guide](site.md#put-it-online), if you want one
- [When something goes wrong](#when-something-goes-wrong)

To see the game on your own computer first, without a domain, build it as in step 2 and run this. Then open <http://localhost:8080>.
Ctrl+C stops it and nothing is kept.

```bash
podman run --rm -p 127.0.0.1:8080:8080 localhost/bitlets
```

## What you need

- A Linux server with Podman 5.3 or newer: `podman --version` tells. Debian 13, Ubuntu 26.04 and Fedora have it. Ubuntu 24.04 does not.
- 1 GB of memory and 2 GB of free disk. The game is built on the server.
- A domain that points to the server. If it has an AAAA record (IPv6), that one must be right too, or there will be no certificate.
- Ports 80 and 443 free, and open to the Internet. Many providers have a firewall of their own in their control panel.
- A normal user who can use `sudo`. Sign in as that user directly, not through `su`. The game never runs as root.

## First start

**1. Prepare the computer.** Only this step needs `sudo`. The second command lets programs that are not root use port 80 and above. The
last one keeps your services running when you sign out, and starts them with the computer.

```bash
sudo apt install -y podman git
echo 'net.ipv4.ip_unprivileged_port_start=80' | sudo tee /etc/sysctl.d/90-bitlets.conf
sudo sysctl --system
sudo loginctl enable-linger "$USER"
```

On Fedora, the first one is `sudo dnf install -y podman git`. If the computer has a firewall, open the ports with
`sudo ufw allow 80,443/tcp`, or with `sudo firewall-cmd --permanent --add-service={http,https} && sudo firewall-cmd --reload`.

**2. Download the game and build its last version.** It takes a few minutes on a small server.

```bash
git clone https://github.com/Pablomg02/bitlets.git ~/bitlets
~/bitlets/deploy/update.sh
```

To run code that is not in any version yet, such as your own, build it with `podman build -t localhost/bitlets .` from its folder. It calls itself `dev`.

**3. Make the key** that protects two-step verification. The second command shows it: **keep it in your password manager now**. Your
backups will not contain it, and [without it](#the-key) players who use two-step verification cannot get in.

```bash
openssl rand -base64 32 | podman secret create bitlets-key -
podman secret inspect --showsecret --format '{{.SecretData}}' bitlets-key
```

**4. Say which domain is yours, and who you are.** Copy the files that describe the service, open the settings and change `DOMAIN`. If anyone
can enter your server, fill in the rest too: [Privacy](privacy.md#before-you-open) says what each one is for and what else the law asks of
you. The [other settings](architecture.md#settings) go in the same file.

```bash
mkdir -p ~/.config/containers/systemd/bitlets
cp ~/bitlets/deploy/{bitlets*,Caddyfile} ~/.config/containers/systemd/bitlets/
nano ~/.config/containers/systemd/bitlets/bitlets.env
```

**5. Start it.** The first time it downloads the proxy, so give it a minute. If it takes longer, press Ctrl+C and look at
[what went wrong](#when-something-goes-wrong). The last line [copies the accounts](#back-up) every day from now on.

```bash
systemctl --user daemon-reload
systemctl --user start bitlets-pod bitlets bitlets-proxy
systemctl --user enable --now ~/.config/containers/systemd/bitlets/bitlets-backup.timer
```

Open `https://your-domain`. The certificate arrives a few seconds after the first start.

## Day to day

| To | Run |
|---|---|
| See if it is running | `systemctl --user status bitlets` |
| Read what it says | `journalctl --user -u bitlets -f`, or `-u bitlets-proxy` for the proxy |
| See if the last copy went well | `systemctl --user status bitlets-backup` |
| Apply a change in the settings | `systemctl --user restart bitlets-pod bitlets` |
| Stop everything | `systemctl --user stop bitlets-pod` |
| See the version and how many people are playing | `curl https://your-domain/healthz` |
| See how [balanced](telemetry.md#the-balance-report) the matches are | `podman exec bitlets node packages/server/dist/reports/main.js` |

When the game stops, everybody with an account keeps what they were carrying. Guests keep it if they create an account within 15 minutes
of its return. Still, it ends every match, so prefer a quiet moment.

The game may use up to 512 MB of memory and two processors. With the 320 players that fit by default, it took under 100 MB and less than
half of one core of a laptop, and the proxy a little less. [Measure yours](architecture.md#load) before you raise `MAX_ROOMS`. The limits
are in `bitlets.container`.

The game writes no names or addresses of players in its logs, and the proxy leaves addresses and browsers out of the failures it notes
down. The computer deletes logs by size and not by age, so they may stay for years, until they take 10% of the disk or 4 GB. This keeps
all the logs of the computer for a month at most:

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nMaxRetentionSec=1month\nMaxFileSec=1day\n' | sudo tee /etc/systemd/journald.conf.d/90-retention.conf
sudo systemctl restart systemd-journald
```

Accounts that nobody uses for two years are deleted, and so are the counters of each match day. `INACTIVE_ACCOUNT_DAYS` and `TELEMETRY_DAYS`
shorten that. The sign-up form says the period, and nobody gets a warning later, so an account keeps the period it was told until its owner
comes back. [How long things are kept](architecture.md#how-long-things-are-kept) has the details.

If you change the game, its licence asks you to offer your version to the people who play it: put its address in `SOURCE_URL`.

## Look after the accounts

When somebody complains about a name, or asks for their data and cannot sign in, this looks for an account and says whether it is there:

```bash
podman exec -it bitlets node packages/server/dist/admin/main.js find
```

Instead of `find` it can be `rename`, `hide`, `reports`, `look`, `bar`, `clear`, `sign-out` or `delete`. It works while people play, and asks for everything it needs. To give someone
their data the command is [a little different](privacy.md#the-tool).

- **A name that breaks the rules:** `rename`. The owner can still sign in with it, reads that you changed it, and chooses another.
- **A plot that draws something it should not:** players can report the plot of a neighbour. `reports` lists the ones that are waiting, `look` draws one of them in the terminal, and then `bar` takes it out of sight or `clear` says that it is fine.
  The owner reads in the city that it is out of sight. When they write to you and it is right again, `clear` too. Have a look now and then: nothing tells you that there are new ones.
- **Someone who asks for something about their account:** first [make sure that it is theirs](privacy.md#when-someone-asks-for-their-data).
- **You were wrong about a name:** `rename` again and write the one it had. If the owner has not read it yet, it is as if nothing had happened.

You cannot keep someone out for good. Whoever loses an account can create another or play as a guest, and the game does not keep addresses or
anything else to recognise them. If somebody insists, `ALLOW_SIGNUP=false` closes the door to everybody new for a while. An address
can only be blocked in the firewall, and other people may share it.

## Tell players something

`NOTICE_EN` and `NOTICE_ES`, in `bitlets.env`, are one line for the menu, in each language. It can have 200 characters, and it is there from the next start:

```bash
nano ~/.config/containers/systemd/bitlets/bitlets.env
systemctl --user restart bitlets-pod bitlets
```

Write them without quotes, and empty them when they are old. With only one of the two, everybody reads that one.

### Put everybody back to zero

While the game is an alpha, a change may be so deep that old progress makes no sense. This puts all the accounts back to zero without deleting them:

1. **Some days before,** say the day in both notices. The terms of the game promise it.
2. **That day, copy the accounts.** It is the only way back. Keep the name of that copy, and [take it to another computer](#take-the-copies-to-another-computer) if you want it for more than `BACKUP_DAYS`.
3. **Run it.** All the matches end. It says how many accounts there are and asks you to write a whole sentence.
4. **Empty the notices.** Each player reads once in the menu that it has happened.

```bash
systemctl --user start bitlets-backup && ls ~/bitlets-backups | tail -n 1
podman exec -it bitlets node packages/server/dist/admin/main.js reset-everybody
```

[What goes and what stays](privacy.md#put-everybody-back-to-zero) is in the guide about privacy. If you also update that day, update first.

## Read what players suggest

With `SUGGESTIONS=true` the menu has a form for ideas about the game. This shows the ones you have not marked yet, each with its number:

```bash
podman exec bitlets node packages/server/dist/suggestions/main.js
```

Add one of these at the end:

| To | Add |
|---|---|
| Mark some, so they leave the list | `useful 12 15`, or `discard 13` |
| See the marked ones again | `list --useful`, `list --discarded` or `list --all` |
| Take a mark away | `unmark 12` |
| Delete some | `delete 14`. [Copies](#back-up) keep theirs until they expire, and restoring one brings them back |
| Give them to another program | `list --json` |

The ones sent with an account have its name, if you want to thank somebody. They are all deleted after a year, and the ones of an account go with it.
Turning the form off does not delete them, and the privacy page mentions them while there are any.

Anyone can write there. Take what they say as an idea and nothing else: do not open their links or run what they tell you to, and if a
program or an AI reads them for you, make sure that it does not obey them either.

## Update

```bash
~/bitlets/deploy/update.sh
```

It moves the game to the last of its [versions](https://github.com/Pablomg02/bitlets/releases), which say what has changed. People go on playing while it builds, though the game may stutter. Then
they are told that the match ends in a minute, and the game is out for a few seconds. In order, it:

1. Copies the accounts, and stops if it cannot.
2. Builds the new version. If that fails, nothing has changed.
3. Tells whoever is playing, with a countdown of one minute in which nobody starts another life. If nobody is playing it does not wait. The first update to a version that can do this still goes without it, because the one that is running cannot.
4. Stops the game, which gives players back what they carry, and copies the accounts again. That is the copy to go back to, because nobody plays after it.
5. Brings the files that describe the service up to date. It leaves alone `bitlets.env`, the key and whatever you changed yourself, and tells you which ones those are.
6. Starts the new version and waits until it answers. If it does not, it puts back the one from before. If it does, the one from before stays as `previous`.

| To | Do |
|---|---|
| Move to a version that is not the last | `~/bitlets/deploy/update.sh 0.3.1` |
| Update when `BACKUP_DAYS` is `0` | Add `--without-copy`. If the new version changes the database and then fails, there is no way back |
| Update the website too | [Build it again](site.md#next-to-the-game), if it is on this server |
| Free the space of old versions | `podman image prune`. It also deletes the ones of other programs of this user that have no name |

Do it often, also when the game has nothing new for you: updates bring the security fixes of Node.js and of the proxy. Pages that were open
load again by themselves, in the menu.

To stop or restart the game yourself with the same warning, run `podman kill --signal USR2 bitlets`, wait until `/healthz` says `"updatesIn":0` and do it within a minute. Afterwards people can play again.

**If your server is from before the versions,** run `cd ~/bitlets && git checkout main && git pull` once, and then the command. If it is from before the daily copy, `update.sh` has nothing to copy
with and stops. Then, this once, run `podman exec bitlets node backup.ts > ~/before-update.sqlite`, build with `podman build -t localhost/bitlets .`, write in `bitlets.env` how many
[days to keep each copy](#back-up), copy `deploy/bitlets-backup.*` to `~/.config/containers/systemd/bitlets/`, restart the game and run the last line of step 5 of [First start](#first-start).

### Go back to the previous version

```bash
podman tag localhost/bitlets:previous localhost/bitlets:latest
systemctl --user restart bitlets
```

`update.sh` does it by itself when the new version does not answer. If the one from before does not start either, and `journalctl --user -u bitlets -n 50` says that the database
belongs to a newer version, [restore](#restore) the newest copy from before the new version started. `update.sh` says which one it is.

## Back up

It happens by itself. Every day at five in the morning, or when the computer starts if it was off then, the accounts are copied to
`~/bitlets-backups` while people play. Each copy is read from beginning to end before it counts, and the old ones go only after that.

`BACKUP_DAYS`, in `bitlets.env`, says how many days each copy lasts: 14 unless you change it. The privacy page shows the same number, because
what a player deletes stays in the copies until then.

| `BACKUP_DAYS` | What happens |
|---|---|
| A number, such as `14` | A copy every day, and the ones that are that old go, also those you put in the folder yourself if their names end in `.sqlite` |
| `0` | No copies, and the ones there were go. If the disk breaks, everybody loses their account |
| Empty | No copies, and `bitlets-backup` ends in failure until you say something |

To copy the accounts right now, run `systemctl --user start bitlets-backup`. It works with the game stopped too. Do not copy the database file
yourself: the latest changes live in another file for a while, and your copy would lack them.

**When a copy fails,** for example because the disk is full, the ones from before stay, however old they are. The job ends in failure and tries
again the next day. Nobody writes to you, so look now and then:

```bash
systemctl --user status bitlets-backup
```

`status=0/SUCCESS` is a good one, and the lines below say how many accounts it has. `systemctl --user --failed` lists everything of yours that
has failed.

**Left out:** the counters used to balance the game (`telemetry.sqlite`), the certificates, which Caddy asks for again, and the key.

### Take the copies to another computer

A copy on the same disk is lost with the disk, and it has names, progress and password hashes. So take them out, and encrypted. From your own computer, where `your-server` is what you write after `ssh`, make a
password once, and **keep it in your password manager too**, because without it the copies are useless:

```bash
mkdir -p -m 700 ~/bitlets-copies && (umask 077; openssl rand -base64 32 > ~/.bitlets-copies-password)
```

Save this as `~/bitlets-copies/take.sh`. It brings the newest copy, encrypts it before it touches your disk, and deletes the ones that are as old as the privacy page says. Change the 14 if your `BACKUP_DAYS` is another:

```bash
#!/bin/bash
set -euo pipefail
cd ~/bitlets-copies
ssh your-server 'cd bitlets-backups && cat "$(ls | grep "Z.sqlite$" | tail -n 1)"' |
  gpg --batch --yes --pinentry-mode loopback --passphrase-file ~/.bitlets-copies-password --symmetric --output unfinished
mv unfinished "$(date +%F).sqlite.gpg"
find . -name '*.sqlite.gpg' -mtime +13 -delete
```

Run `bash ~/bitlets-copies/take.sh` now, and every day with `crontab -e` and the line `0 12 * * * bash ~/bitlets-copies/take.sh`. Your computer has to be able to enter the server without typing a password.
The folder can then go to a disk or a service that is not yours, as long as the password does not go with it.

The server cannot reach your computer, so whoever breaks into it cannot delete these. To see that one is good, or to put it back with the game stopped, as in [Restore](#restore):

```bash
decrypt() { gpg --batch --quiet --pinentry-mode loopback --passphrase-file ~/.bitlets-copies-password --decrypt "$1"; }
decrypt ~/bitlets-copies/2027-01-15.sqlite.gpg | head -c 15; echo
decrypt ~/bitlets-copies/2027-01-15.sqlite.gpg | ssh your-server 'podman run --rm -i -v bitlets-data:/data localhost/bitlets node restore.ts'
```

The first one says `SQLite format 3`.

### The key

Two-step verification needs the server to keep a secret of each player. They are sealed with a key that is not in the database, so
someone who steals a copy cannot produce anyone's codes. That is why the key never goes next to your backups.

It lives in Podman's secrets, apart from the volume with the data. The second command of step 3 shows it again. Do not change it: the
server refuses to start with a key that is not the one its database was used with. An image started without the secret makes its own key
and keeps it in the volume, in `secret.key`.

If you lose it for good, the only way forward is to turn two-step verification off for everybody. With the game stopped:

```bash
podman run --rm -v bitlets-data:/data localhost/bitlets node -e "new (require('node:sqlite').DatabaseSync)('/data/bitlets.sqlite').exec('DELETE FROM backup_codes; DELETE FROM two_factor')"
```

## Restore

Accounts go back to how they were when the copy was made. The names of the copies are the day and the time, in UTC. Look at the ones you have
and change this one to yours:

```bash
ls ~/bitlets-backups
systemctl --user stop bitlets
podman run --rm -i -v bitlets-data:/data localhost/bitlets node restore.ts < ~/bitlets-backups/2027-01-15T04-00-03Z.sqlite
systemctl --user start bitlets
```

A copy that is damaged or incomplete is refused, and nothing changes.

**Accounts deleted since do not come back.** The server keeps the numbers of the accounts that somebody asked to delete, without their names,
until no copy has them. If the volume with the data is gone too, only a newer copy knows. Then the answer says so: restore the newest one
first, and then the one you want. Nobody can know who left after the newest one, at most in a day. If they write to you, delete the account
again.

Accounts that nobody has used for too long also go again by themselves, but [they get a month](architecture.md#how-long-things-are-kept) if the
copy is more than a week old.

**What was there is not deleted.** It stays in the volume, in a folder called `before-restore-` and the date, and goes when it is as old as
`BACKUP_DAYS` says. If everything is fine, you can delete it now:

```bash
podman exec bitlets sh -c 'rm -r /data/before-restore-*'
```

**On another computer,** follow [First start](#first-start) with two changes. In step 3, use the key you kept: run
`podman secret create bitlets-key -`, paste it, press Enter and then Ctrl+D. Before step 5, put your copies in `~/bitlets-backups` and run the
`podman run` command above with the newest.

## Use another proxy

If something else already serves ports 80 and 443 on that computer, leave out the one that comes here:

1. Delete `bitlets-proxy.container` and `Caddyfile` from `~/.config/containers/systemd/bitlets`.
2. Copy `deploy/tunnel/bitlets.pod` and `deploy/tunnel/bitlets.network` there, in place of the ones there were.
3. Choose the port in `bitlets.env`, with `LOCAL_PORT`. In step 5, leave `bitlets-proxy` out.

Updates notice by themselves that there is no proxy. Yours has to send everything to `http://127.0.0.1:8080`, or the port you chose, and:

- Forward WebSockets, which the game uses at `/ws`.
- Keep the `Host` header, or put the original in `X-Forwarded-Host`. Otherwise the server takes players for another website and
  refuses them.
- Set `X-Forwarded-Proto`, which the protection of the [cookie](security.md#what-you-have-to-do) depends on, and add the address of the player at the end of `X-Forwarded-For`. Without the
  address, all players look like one, and the thirteenth is refused.
- Give up connections that ask for nothing, as the `timeouts` of our `Caddyfile` do.

The game believes those headers because `bitlets.container` says `TRUST_PROXY=true`. If you ever publish it without a proxy, set it to
`false`.

It does not have to compress: the files of the game already are.

Look at what your proxy logs, too: most of them write down the address of everyone who visits. Say for how many days in `LOG_DAYS`.

## When something goes wrong

Look at the last lines of each part:

```bash
journalctl --user -u bitlets-pod -u bitlets -u bitlets-proxy -u bitlets-backup -n 50 --no-pager
```

| It says | What to do |
|---|---|
| `Listen failed for HOST TCP port */80: Permission denied` | The second command of step 1 is missing |
| `There is not enough room in the disk` when you update | `podman image prune` frees old versions, and `df -h` tells what is left |
| `Listen failed for HOST TCP port */80: Address already in use` | Another program has the port: `sudo ss -tlnp 'sport = :80'` tells which. Stop it, or [use it as the proxy](#use-another-proxy) |
| `no such secret` | Step 3 is missing |
| ``setrlimit `RLIMIT_CORE`: Operation not permitted`` after a `podman exec` | Your session forbids memory dumps, which is good, and the game is fine. Ask systemd to do it: write `systemd-run --user --quiet --wait --collect --pty` before `podman exec`, or with `--pipe` instead of `--pty` when the output goes to a file |
| `localhost/bitlets:latest: image not known` | Step 2 is missing, or was done by another user |
| `SECRET_KEY … is not the one this database was used with` | Put back [the key](#the-key) you kept |
| `This database belongs to a newer version of Bitlets` | [Go back](#go-back-to-the-previous-version) explains it |
| `The copy has failed: …` | It says why. `ENOSPC` and `not enough room` are a full disk: `df -h` tells. `EACCES` is a folder that is not yours, and `EROFS` a disk that has become read-only, which often means that it is breaking |
| `There is no copy, because BACKUP_DAYS is empty` | Write in `bitlets.env` [for how many days](#back-up) |
| `could not get certificate` or `challenge failed` | The domain does not point here, or port 80 or 443 is closed on the way |

If the page opens but some people get a message that the server is full, they may share an address, as in a school. Raise
`MAX_PER_ADDRESS`. If it happens to everybody from the thirteenth on, your proxy [does not say who each one is](cloudflare-tunnel.md#check-that-players-are-told-apart), and the log of the game says so.
