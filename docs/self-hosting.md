# Run your own server

You need a computer, a domain and Podman. At the end, people play at `https://your-domain`, and the game starts by itself when the
computer does.

```
players ──443──> proxy (Caddy) ──> game ──> volume bitlets-data
                 certificates      one process, one database
```

- [What you need](#what-you-need)
- [First start](#first-start)
- [Day to day](#day-to-day)
- [Look after the accounts](#look-after-the-accounts)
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

**2. Download the game and build its image.** It takes a few minutes on a small server.

```bash
git clone https://github.com/Pablomg02/bitlets.git ~/bitlets
cd ~/bitlets
podman build -t localhost/bitlets .
```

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
cp ~/bitlets/deploy/* ~/.config/containers/systemd/bitlets/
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
| See how many people are playing | `curl https://your-domain/healthz` |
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

People are out for a few seconds, though the game may stutter while the new version builds.

**1. Copy the accounts.** If it says that the job failed, stop here and [look at why](#when-something-goes-wrong).

```bash
systemctl --user start bitlets-backup
```

**2. Build the new version and start it.** The current one stays as `previous`.

```bash
podman tag localhost/bitlets:latest localhost/bitlets:previous
cd ~/bitlets && git pull
podman build -t localhost/bitlets .
podman pull docker.io/library/caddy:2-alpine

cp deploy/*.pod deploy/*.container deploy/*.timer deploy/Caddyfile ~/.config/containers/systemd/bitlets/
systemctl --user daemon-reload
systemctl --user restart bitlets-pod bitlets
```

The settings in `bitlets.env` stay as they were. If you changed any of the other files, `diff -r deploy ~/.config/containers/systemd/bitlets`
shows how before you copy them. When you are happy with the new version, `podman image prune` frees the space of the old ones.

Do it often, also when the game has nothing new for you: updates bring the security fixes of Node.js and Caddy.

**If your server is from before the daily copy,** step 1 does not exist yet: this once, run
`podman exec bitlets node backup.ts > ~/bitlets-backups/before-update.sqlite` instead. Before the last block of step 2, write in `bitlets.env`
how many [days to keep each copy](#back-up). At the end, run the last line of step 5 of [First start](#first-start). The copies you made by
hand will go too when they are that old.

### Go back to the previous version

```bash
podman tag localhost/bitlets:previous localhost/bitlets:latest
systemctl --user restart bitlets
```

If it does not start and `journalctl --user -u bitlets -n 50` says that the database belongs to a newer version, [restore](#restore) the
copy you made in step 1. Whatever happened after the update is lost.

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

A copy on the same disk is lost with the disk. From your own computer, where `your-server` is what you write after `ssh`:

```bash
rsync -a --delete your-server:bitlets-backups/ ~/bitlets-backups/
```

It needs `rsync` on both. It brings what is new and deletes what has expired on the server, so your copies last as long as the page says. To
have it every day, run `crontab -e` on your computer and add the same line after `0 12 * * *`. Your computer has to be able to enter the server
without typing a password.

The server cannot reach your computer, so whoever breaks into it cannot either. But they could empty the folder, and the next time yours
would be emptied too. If that worries you, add `--max-delete=3`: it never deletes more than three at a time.

Copies hold names, progress and password hashes. Keep them where only you can read them.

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

1. Delete `bitlets-proxy.container` from `~/.config/containers/systemd/bitlets`.
2. In `bitlets.pod`, replace both `PublishPort` lines with `PublishPort=127.0.0.1:8080:8080`.
3. When you update, copy only `bitlets.container` and `deploy/bitlets-backup.*`. In step 5, leave `bitlets-proxy` out.

Your proxy has to send everything to `http://127.0.0.1:8080` and:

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
| `Listen failed for HOST TCP port */80: Address already in use` | Another program has the port: `sudo ss -tlnp 'sport = :80'` tells which. Stop it, or [use it as the proxy](#use-another-proxy) |
| `no such secret` | Step 3 is missing |
| `localhost/bitlets:latest: image not known` | Step 2 is missing, or was done by another user |
| `SECRET_KEY … is not the one this database was used with` | Put back [the key](#the-key) you kept |
| `This database belongs to a newer version of Bitlets` | [Go back](#go-back-to-the-previous-version) explains it |
| `The copy has failed: …` | It says why. `ENOSPC` and `not enough room` are a full disk: `df -h` tells. `EACCES` is a folder that is not yours, and `EROFS` a disk that has become read-only, which often means that it is breaking |
| `There is no copy, because BACKUP_DAYS is empty` | Write in `bitlets.env` [for how many days](#back-up) |
| `could not get certificate` or `challenge failed` | The domain does not point here, or port 80 or 443 is closed on the way |

If the page opens but some people get a message that the server is full, they may share an address, as in a school. Raise
`MAX_PER_ADDRESS`.
