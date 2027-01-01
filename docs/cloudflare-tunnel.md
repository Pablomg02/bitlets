# A server behind a Cloudflare Tunnel

The game runs on a computer of yours, and a small program, `cloudflared`, keeps a connection open with Cloudflare, who receives the players
and sends them down it. No port is opened, and nobody sees the address of your network. In exchange, [Cloudflare sees everything that
passes](#what-cloudflare-sees).

```
players ──443──> Cloudflare <── cloudflared ──> 127.0.0.1:8080 ──> game ──> volume bitlets-data
                 certificate    goes out         only this computer   no way out to any network
```

With ports 80 and 443 open you do not need any of this: follow [self-hosting.md](self-hosting.md), which is also where the day to day is.

- [What you need](#what-you-need), and [small ARM computers](#small-arm-computers)
- [First start](#first-start)
- [Settings of Cloudflare](#settings-of-cloudflare)
- [Check that players are told apart](#check-that-players-are-told-apart)
- [Next to other services](#next-to-other-services), and [the firewall](#the-firewall)
- [What Cloudflare sees](#what-cloudflare-sees)
- [When something goes wrong](#when-something-goes-wrong)

## What you need

- A Linux computer of 64 bits with Podman 5.3 or newer and systemd. Debian 13 has it. `uname -m` has to say `x86_64` or `aarch64`.
- 1 GB of memory and 2 GB of free disk.
- A domain managed by Cloudflare. The free plan is enough. The game takes one name of it, such as `play.example.com`: with two dots before the
  domain, as in `a.play.example.com`, the free certificate does not cover it.
- Two-step verification in your Cloudflare account. Whoever gets into it can send the tunnel wherever `cloudflared` reaches.

If the website is somewhere else, such as GitHub Pages, leave its records as **DNS only**. Only the name of the game goes through Cloudflare.

### Small ARM computers

Such as a Raspberry Pi 4 or 5, with a system of 64 bits.

| What | How to know, and what to do |
|---|---|
| The limit of memory | `cat /sys/fs/cgroup/cgroup.controllers` must say `memory`. Some systems for the Raspberry Pi leave it off: add `cgroup_enable=memory` at the end of the only line of `/boot/firmware/cmdline.txt`, without starting another, and restart the computer |
| Memory to build | The build needs about 500 MB free. With 350 it was killed, and the update says so and changes nothing. Close something else meanwhile, or add swap: `sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile`. It lasts until you restart, unless you put it in `/etc/fstab` |
| Time to build | It took 15 seconds on a recent PC. Count on several minutes, and on matches that stutter meanwhile |
| The card | The game writes all the time that somebody plays, and a memory card wears out with that. An SSD is better. With a card, [the copies in another computer](self-hosting.md#take-the-copies-to-another-computer) are not optional |
| Memory pages of 16 KB | `getconf PAGESIZE` says `16384` on a Raspberry Pi 5. Programs made only for 4,096 do not start there. The ones of the game (Node.js, rolldown, lightningcss and esbuild) are made for up to 65,536, so nothing has to be done. If one ever complains about the page size, `kernel=kernel8.img` in `/boot/firmware/config.txt` brings back pages of 4 KB |
| The log | If `journalctl --user` finds nothing, the system keeps its log in memory. Read it with `sudo journalctl _SYSTEMD_USER_UNIT=bitlets.service` |

## First start

**1. A user for the game,** who cannot use `sudo`. Whoever got out of the container would only have what this user has. From your own user:

```bash
sudo apt install -y podman git
sudo useradd --create-home --shell /bin/bash bitlets
echo 'export XDG_RUNTIME_DIR=/run/user/$(id -u)' | sudo -u bitlets tee -a ~bitlets/.profile
sudo loginctl enable-linger bitlets
sudo -iu bitlets
```

The last line makes you that user, and steps 2 to 4 are for it. `exit` takes you back. To look after the game some other day, repeat only the last line.

**2. Download the game and build its last version.**

```bash
git clone https://github.com/Pablomg02/bitlets.git ~/bitlets
~/bitlets/deploy/update.sh
```

**3. Make the key** that protects two-step verification, and **keep what the second command shows in your password manager**. [The key](self-hosting.md#the-key) explains it.

```bash
openssl rand -base64 32 | podman secret create bitlets-key -
podman secret inspect --showsecret --format '{{.SecretData}}' bitlets-key
```

**4. Settings and start.** Copy the files, without the ones of our proxy, and open the settings:

```bash
mkdir -p ~/.config/containers/systemd/bitlets && cd ~/bitlets/deploy
cp bitlets.container bitlets.env bitlets-backup.* tunnel/bitlets.pod tunnel/bitlets.network ~/.config/containers/systemd/bitlets/
nano ~/.config/containers/systemd/bitlets/bitlets.env
```

- `DOMAIN`: the name of the game, such as `play.example.com`.
- `LOCAL_PORT`: a port that nobody uses. `ss -ltn` lists the ones that are taken, and 8080 often is. This is the only file where it goes.
- `NETWORK_PROVIDER=Cloudflare`, so that the privacy page [says it](#what-cloudflare-sees). `HOSTING_PROVIDER` stays empty if the computer is yours.
- The rest, as in [Privacy](privacy.md#before-you-open).

```bash
systemctl --user daemon-reload
systemctl --user start bitlets-pod bitlets
systemctl --user enable --now ~/.config/containers/systemd/bitlets/bitlets-backup.timer
curl http://127.0.0.1:8080/healthz
```

The last line, with your port, has to answer `"ok":true`. Then go back to your own user with `exit`.

From here on, nothing is public until [step 9](#the-public-name). Leave it for the end: as soon as a name leads here, people and robots can come in.

**5. Who can reach the port inside this computer.** Any program can connect to a port of `127.0.0.1`, whoever runs it, and there it can write the address it likes in the headers. This firewall
leaves only the tunnel, root and the user of the game. Skip it only if nothing else runs here. The user of the tunnel has to exist first: create it, or look up with
`ps -o user= -C cloudflared` who runs the one there is.

```bash
sudo useradd --system --no-create-home --shell /usr/sbin/nologin bitlets-tunnel
sudo install -d -m 700 /etc/bitlets-tunnel
sudo cp ~bitlets/bitlets/deploy/tunnel/bitlets.nft /etc/bitlets-tunnel/
sudo nano /etc/bitlets-tunnel/bitlets.nft
sudo cp ~bitlets/bitlets/deploy/tunnel/{bitlets-firewall.service,bitlets-firewall.timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now bitlets-firewall.service bitlets-firewall.timer
```

In the file, the port and the two users at the beginning have to be yours. [The firewall](#the-firewall) explains how it stays there.

**6. The settings of Cloudflare.** Go through [all of them](#settings-of-cloudflare) now. **Always Use HTTPS** is the one that cannot wait.

**7. The tunnel.** If this computer already has one, use it and go to step 8: one tunnel carries as many names as you like. Otherwise, create one in the panel of
Cloudflare, in **Networking > Tunnels > Create a tunnel**, and add no route yet. Do not run the command that it gives you: it would put the token in the history of your terminal, and the
program would run as root. Install it from the packages of Cloudflare, with the user of step 5:

```bash
sudo mkdir -p --mode=0755 /usr/share/keyrings
curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg | sudo tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' | sudo tee /etc/apt/sources.list.d/cloudflared.list
sudo apt update && sudo apt install -y cloudflared
sudo install -d -m 700 /etc/bitlets-tunnel
sudo sh -c 'umask 077; cat > /etc/bitlets-tunnel/token'
```

The last command waits for the token: paste it, press Enter and then Ctrl+D. It is in the **Overview** tab of the tunnel, and also inside the command that the panel
gives, after `install`. Only root can read that file, and systemd hands it to the service. Then start it:

```bash
sudo cp ~bitlets/bitlets/deploy/tunnel/bitlets-tunnel.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now bitlets-tunnel
```

`cloudflared` is updated with the rest of the system, by `apt`, and after that `sudo systemctl restart bitlets-tunnel`. Everybody is out for a few seconds then, and comes back to their match.

**8. Check everything from inside,** with your port:

| Run | It has to say |
|---|---|
| `sudo curl http://127.0.0.1:8080/healthz` | `"ok":true` |
| `curl http://127.0.0.1:8080/healthz`, as your own user | `Connection refused` or `reset`, if you did step 5 |
| `ss -ltn` | The port at `127.0.0.1`, and not at `0.0.0.0` or `*` |
| `sudo curl -s http://127.0.0.1:8080/legal/privacy \| grep -c Cloudflare` | More than `0` |
| `podman exec bitlets wget -q -O - -T 3 http://1.1.1.1`, as the user of the game | `Network unreachable`. Another error [proves nothing](self-hosting.md#when-something-goes-wrong) |
| `systemctl --user start bitlets-backup && ls ~/bitlets-backups`, as the user of the game | A copy |
| The panel of Cloudflare, in **Networking > Tunnels** | The tunnel is healthy |

### The public name

**9. Lead the name to the game.** It depends on where the rules of the tunnel are.

**In the panel,** as in the tunnels made in step 7: choose the tunnel and then **Routes > Add route > Published application**. Write `play` as the subdomain, choose
your domain, and as the service URL, `http://127.0.0.1:8080` with your port. Leave the rest as it is, the HTTP Host header above all. It makes the DNS record too.

**In a file of the computer,** usually `/etc/cloudflared/config.yml`, if the tunnel was made with `cloudflared tunnel create`. The panel cannot change those. Add the game above the last rule, which is the one
without a name:

```yaml
ingress:
  # …the names that were there…
  - hostname: play.example.com
    service: http://127.0.0.1:8080
  - service: http_status:404
```

Check the file and which rule the game gets, and restart the tunnel. The other names it carries are out for a few seconds:

```bash
cloudflared tunnel --config /etc/cloudflared/config.yml ingress validate
cloudflared tunnel --config /etc/cloudflared/config.yml ingress rule https://play.example.com
sudo systemctl restart cloudflared
```

Then the DNS record, which is what opens it. In the panel, in **DNS > Records**, add a `CNAME` called `play` that leads to `<id of the tunnel>.cfargotunnel.com`, as **Proxied**. `cloudflared tunnel route dns <tunnel> play.example.com` does
the same for the user who made the tunnel, who has the `cert.pem` that it needs.

**10. Before telling anybody,** and from another network, [check that players are told apart](#check-that-players-are-told-apart) and that [nothing has been added to the page](#settings-of-cloudflare). If something is wrong,
delete the route or the record, and nobody can come in.

To update, as the user of the game: `~/bitlets/deploy/update.sh`. [Update](self-hosting.md#update) says what it does.

## Settings of Cloudflare

They are in the panel, inside your domain, and most count for all of it and not only for the game. The names change now and then.

| Setting | How | Why |
|---|---|---|
| SSL/TLS > Edge Certificates > **Always Use HTTPS** | On | The game does not redirect by itself. Without it, somebody who writes `http://` would send the password in the open |
| The same page > **Minimum TLS Version** | 1.2 | The older ones are broken |
| Network > **WebSockets** | On | Matches go through one |
| Caching > Configuration > **Browser Cache TTL** | Respect Existing Headers | The game already says what can be kept: what is in `/assets`, for a year, and nothing else. With a time of its own, browsers would keep the page of an old version |
| Caching > **Cache Rules**, and Page Rules | None that caches the game | With "cache everything", a page made for one visitor would reach the others |
| Rules > Transform Rules > **Remove visitor IP headers** | Off | It takes away the address of the players, and the game would take all of them for one |
| Network > **Pseudo IPv4** | Off, or "Add header" | "Overwrite headers" changes the addresses of IPv6 for invented ones, and the limits no longer know who is in the same home |

**Everything that adds code or questions to the page has to be off.** The game tells browsers to refuse any code that is not its own, so at best it does nothing. And a
challenge, the page that asks whether you are human, cannot be answered from `/api` or `/ws`: the game would just stop working for that person.

| Setting | Where |
|---|---|
| **Web Analytics**, which comes on by itself in free domains | Web Analytics > Manage site: disable the automatic setup. It adds a program that measures visits, and then the privacy page would not be true |
| **Network Error Logging** | Network. It asks browsers to tell Cloudflare about failures, which the privacy page does not say either |
| **Email Address Obfuscation**, which also comes on | Security > Settings. It changes your contact in the legal pages for a link that needs its code |
| **Bot Fight Mode** | Security > Settings. It adds code, asks questions and may leave cookies, and no rule can leave the game out of it |
| **Under Attack mode**, **Browser Integrity Check**, and custom rules that challenge | Security. During a real attack the first one is there, but nobody can play with it |
| **Rocket Loader**, **Cloudflare Fonts**, **Speed Brain**, Zaraz and whatever else rewrites pages | Speed, and Tag management |

To see that nothing has been added, this should print `0`:

```bash
curl -s https://play.example.com/ | grep -c -e cdn-cgi -e cloudflareinsights
```

## Check that players are told apart

The game has [limits for each address](security.md#limits). If it took everybody for the same one, the thirteenth player would be refused.

**What arrives.** Cloudflare puts the address of the visitor at the end of `X-Forwarded-For`, says in `X-Forwarded-Proto` whether they came over HTTPS, and
`cloudflared` hands the headers over as they are, with the `Host` that the visitor asked for. All connections reach the container from the same local address,
whatever the network of the container is, so that header is the only thing that says who is who.

**A visitor cannot pretend to be another.** If they write that header themselves, Cloudflare adds theirs after it, and the game only reads the last one.
`CF-Connecting-IP` has the same address and would not be safer here. It would be worse with any other proxy, which lets it through as the visitor wrote it, and so
the game does not read it. What does matter is that nobody reaches the port without going through Cloudflare. That is why it is only open on `127.0.0.1`.

**Check it from another computer,** not from the one of the game. It asks for the settings of the game 650 times, and one address may do 600 in a minute:

```bash
curl -Z -s -o /dev/null -w '%{http_code}\n' "https://play.example.com/api/config?[1-650]" | sort | uniq -c
curl -s -o /dev/null -w '%{http_code}\n' -H 'X-Forwarded-For: 203.0.113.7' https://play.example.com/api/config
```

1. The first one ends with some `429`: you have reached your limit.
2. The second one, in the same minute, is `429` too: writing another address does not help.
3. In that same minute, open the game **from another network**, for example on a phone with mobile data. If it opens and lets you play, each one has their own limit. If it says that there is no connection, everybody is being counted as one.

**The server notices too.** `journalctl --user -u bitlets` has a line when a player comes from an address of the computer itself or of its network, which means that
the header is missing, and another, at most once an hour, when an address has used up its connections. Neither says the address.

## Next to other services

**Another user, without `sudo`.** That is step 1. Its containers, its copies and its key are apart from the ones of everybody else.

**Nothing else is listening.** The port of the game is only at `127.0.0.1`. `cloudflared` opens another one for its own figures, usually
`127.0.0.1:20241`.

**What somebody who broke into the game could reach.** Inside the container they would be a user without privileges, with a disk that is read-only except for the
data of the game. They would have those data: the accounts, the key that seals the second step, and the addresses of whoever is playing. And nothing else: the
game never needs to go out, so its network (`bitlets.network`) leads neither to the Internet, nor to your router and the other devices of its network, nor to the other services of the computer.

What is left is a hole in the kernel itself, so keep the system up to date. Building does need the Internet, but it happens outside that network.

### The firewall

[Step 5](#first-start) puts it there. Its rules are in a table of their own, `inet bitlets`, and touch no others. But others may touch them: many firewalls begin by deleting everything there is, and the `nftables` service
does it when it stops and each time it loads its file. So they are loaded when the computer starts, with that service, and again every minute.

- **See that they are there:** `sudo nft list table inet bitlets`. Or, as any other user, `curl http://127.0.0.1:8080/healthz`, which has to fail.
- **See whether they have ever been missing:** `journalctl -u bitlets-firewall` has a line each time that they had to be put back. If they cannot be loaded, it says why, and `systemctl --failed` lists it.
- **Change them:** edit `/etc/bitlets-tunnel/bitlets.nft` and run `sudo systemctl start bitlets-firewall`. If you change `LOCAL_PORT`, change it here and in the tunnel too.
- **Take them away:** `sudo systemctl disable --now bitlets-firewall.timer`, `sudo systemctl disable bitlets-firewall` and `sudo nft delete table inet bitlets`.
- **If this computer already has rules like these,** you can add the port of the game to them instead, with root, the tunnel and the user of the game.

The user of the tunnel has to be in the list, or nobody can play: the page says `502`. The health check of the container and `update.sh` ask the game from inside, so no rule on this port stops them. If you write others,
the user of the game has to be able to go out to GitHub, npm and Docker Hub to update.

## What Cloudflare sees

Cloudflare opens the encryption of every connection and closes it again. It sees the address of each player and everything they send, passwords included, and so does whoever gets into your account there. With
`NETWORK_PROVIDER=Cloudflare`, the page at `/legal/privacy` says it. [Privacy](privacy.md) has what the law asks of you.

On your computer nobody writes down addresses: `cloudflared` only does it with `--loglevel debug`, so do not leave that on. `LOG_DAYS=0` is true without it.

## When something goes wrong

The [table of the other guide](self-hosting.md#when-something-goes-wrong) has what the game says. These are about the tunnel:

| What you see | What to do |
|---|---|
| `502` or "Bad gateway" | The tunnel works and the game does not answer: `curl http://127.0.0.1:8080/healthz` with your port. If that works, the port in the panel is another one, or the [firewall](#the-firewall) leaves the tunnel out |
| Error `1033` or `530` | The tunnel is not connected: `journalctl -u bitlets-tunnel -n 30`. Your network has to let port 7844 out, TCP and UDP |
| `status=243/CREDENTIALS` in the tunnel | There is no `/etc/bitlets-tunnel/token` |
| The page opens, but playing says that there is no connection | **WebSockets** is off, or the HTTP Host header of the route was changed |
| `rootlessport listen tcp 127.0.0.1:8080: bind: address already in use` | Another program has the port. Choose another `LOCAL_PORT` and run `systemctl --user restart bitlets-pod bitlets`. Until then it goes on trying, and the command that started it waits |
| `rootless netns: kill network process: permission denied` | It happens in Ubuntu each time the game stops, and it changes nothing |
| `Failed to connect to bus` or `$XDG_RUNTIME_DIR not defined` | The last two lines of step 1 that begin with `echo` and `sudo loginctl` are missing, or you became that user with `su` |
| Matches are cut now and then, for everybody at once | Cloudflare closes connections when it updates its own computers, and `cloudflared` when it restarts. The game goes back by itself |
