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
- [Update](#update)
- [Back up](#back-up) and [restore](#restore)
- [Use another proxy](#use-another-proxy)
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
[what went wrong](#when-something-goes-wrong).

```bash
systemctl --user daemon-reload
systemctl --user start bitlets-pod bitlets bitlets-proxy
```

Open `https://your-domain`. The certificate arrives a few seconds after the first start.

## Day to day

| To | Run |
|---|---|
| See if it is running | `systemctl --user status bitlets` |
| Read what it says | `journalctl --user -u bitlets -f`, or `-u bitlets-proxy` for the proxy |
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

## Update

People are out for a few seconds, though the game may stutter while the new version builds.

**1. Copy the accounts.** It has to answer how many it copied. If it does not, stop here.

```bash
mkdir -p -m 700 ~/bitlets-backups
podman exec bitlets node backup.ts > ~/bitlets-backups/before-update.sqlite
```

**2. Build the new version and start it.** The current one stays as `previous`.

```bash
podman tag localhost/bitlets:latest localhost/bitlets:previous
cd ~/bitlets && git pull
podman build -t localhost/bitlets .
podman pull docker.io/library/caddy:2-alpine

cp deploy/*.pod deploy/*.container deploy/Caddyfile ~/.config/containers/systemd/bitlets/
systemctl --user daemon-reload
systemctl --user restart bitlets-pod bitlets
```

The settings in `bitlets.env` stay as they were. If you changed any of the other files, `diff -r deploy ~/.config/containers/systemd/bitlets`
shows how before you copy them. When you are happy with the new version, `podman image prune` frees the space of the old ones.

Do it often, also when the game has nothing new for you: updates bring the security fixes of Node.js and Caddy.

### Go back to the previous version

```bash
podman tag localhost/bitlets:previous localhost/bitlets:latest
systemctl --user restart bitlets
```

If it does not start and `journalctl --user -u bitlets -n 50` says that the database belongs to a newer version, [restore](#restore)
`before-update.sqlite`. Whatever happened after the update is lost.

## Back up

```bash
mkdir -p -m 700 ~/bitlets-backups
podman exec bitlets node backup.ts > ~/bitlets-backups/$(date +%F).sqlite
```

It works while people play and says how many accounts it copied. Do not copy the database file yourself: the latest changes live in
another file for a while, and your copy would lack them.

- **Take the copies to another computer.** A copy on the same disk is lost with the disk. From your own computer:
  `scp 'your-server:bitlets-backups/*' .`
- **Check them** now and then. This reads a copy from beginning to end and touches nothing on your server:
  `podman run --rm -i localhost/bitlets node restore.ts < ~/bitlets-backups/before-update.sqlite`
- **Keep them private, and not forever.** They hold names, progress and password hashes, also of accounts deleted since,
  and restoring one brings those back.
- **Left out:** the counters used to balance the game (`telemetry.sqlite`), the certificates, which Caddy asks for again, and the key.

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

Accounts go back to how they were when the copy was made. Change the name of the file to yours:

```bash
systemctl --user stop bitlets
podman run --rm -i -v bitlets-data:/data localhost/bitlets node restore.ts < ~/bitlets-backups/before-update.sqlite
systemctl --user start bitlets
```

Accounts that nobody has used for too long go again when the server starts. The ones that their owners deleted after the copy was made do not:
delete those yourself.

A copy that is damaged or incomplete is refused, and nothing changes. The accounts that were there are not deleted: they stay in the
volume, in a folder called `before-restore-` and the date. Once everything is fine, delete it:

```bash
podman exec bitlets sh -c 'rm -r /data/before-restore-*'
```

**On another computer,** follow [First start](#first-start) with two changes. In step 3, use the key you kept: run
`podman secret create bitlets-key -`, paste it, press Enter and then Ctrl+D. Before step 5, run the `podman run` command above.

## Use another proxy

If something else already serves ports 80 and 443 on that computer, leave out the one that comes here:

1. Delete `bitlets-proxy.container` from `~/.config/containers/systemd/bitlets`.
2. In `bitlets.pod`, replace both `PublishPort` lines with `PublishPort=127.0.0.1:8080:8080`.
3. When you update, copy only `bitlets.container`. In step 5, leave `bitlets-proxy` out.

Your proxy has to send everything to `http://127.0.0.1:8080` and:

- Forward WebSockets, which the game uses at `/ws`.
- Keep the `Host` header, or put the original in `X-Forwarded-Host`. Otherwise the server takes players for another website and
  refuses them.
- Set `X-Forwarded-Proto`, and add the address of the player at the end of `X-Forwarded-For`. Without the address, all players look
  like one, and the thirteenth is refused.

The game believes those headers because `bitlets.container` says `TRUST_PROXY=true`. If you ever publish it without a proxy, set it to
`false`.

It does not have to compress: the files of the game already are.

Look at what your proxy logs, too: most of them write down the address of everyone who visits. Say for how many days in `LOG_DAYS`.

## When something goes wrong

Look at the last lines of each part:

```bash
journalctl --user -u bitlets-pod -u bitlets -u bitlets-proxy -n 50 --no-pager
```

| It says | What to do |
|---|---|
| `Listen failed for HOST TCP port */80: Permission denied` | The second command of step 1 is missing |
| `Listen failed for HOST TCP port */80: Address already in use` | Another program has the port: `sudo ss -tlnp 'sport = :80'` tells which. Stop it, or [use it as the proxy](#use-another-proxy) |
| `no such secret` | Step 3 is missing |
| `localhost/bitlets:latest: image not known` | Step 2 is missing, or was done by another user |
| `SECRET_KEY … is not the one this database was used with` | Put back [the key](#the-key) you kept |
| `This database belongs to a newer version of Bitlets` | [Go back](#go-back-to-the-previous-version) explains it |
| `could not get certificate` or `challenge failed` | The domain does not point here, or port 80 or 443 is closed on the way |

If the page opens but some people get a message that the server is full, they may share an address, as in a school. Raise
`MAX_PER_ADDRESS`.
