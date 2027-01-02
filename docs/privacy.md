# Privacy, for whoever runs a server

The game writes three pages with the settings of your server: `/legal/privacy`, `/legal/terms` and `/legal/notice`, in English and
Spanish. They speak in your name, so read them. This guide says what is behind them, what is left for you to do and where the rules come
from.

It is not legal advice. The law was read in its official sources on 30 December 2026, for a server in Spain. In other countries of the
European Union most of it is the same, but not all.

- [Before you open](#before-you-open)
- [What the game stores](#what-the-game-stores)
- [Your record of processing activities](#your-record-of-processing-activities)
- [When someone asks for their data](#when-someone-asks-for-their-data)
- [If data leaks](#if-data-leaks)
- [What the law says](#what-the-law-says)
- [To keep an eye on](#to-keep-an-eye-on)

A server that only you and your friends can reach may be a "purely personal or household activity", which the GDPR leaves out
(article 2.2.c). One that anybody can open in a browser should not count on it.

## Before you open

1. **Say who you are.** It is the law's first demand (GDPR, article 13.1.a), and a nickname is not enough. What you leave out, the pages say
   that you have not said.

   | Setting | Example | Why |
   |---|---|---|
   | `OPERATOR_NAME` | `Marina Ejemplo` | Who answers for the data |
   | `OPERATOR_CONTACT` | `hello@example.com` or a web page | Where to use a right or report a name. Read it often: you have a month to answer |
   | `HOSTING_PROVIDER` | `Example Hosting` | Whoever rents you the machine also handles the data. Leave it out if the computer is yours |
   | `NETWORK_PROVIDER` | `Cloudflare` | The company that the connections pass through before they get to your server, if there is one. Read [what changes](#a-company-in-front-of-the-server) |
   | `SERVER_COUNTRY` | `DE` | Two letters. Outside the European Economic Area you need more than this page (GDPR, articles 44 to 49) |
   | `BACKUP_DAYS` | `14` | How long each [copy of the accounts](self-hosting.md#back-up) is kept. The daily copy obeys it. `0` if you want none |
   | `LOG_DAYS` | `0` | How long logs with addresses last. `0` if no log has them, as with the proxy that comes with the game |
   | `MINIMUM_AGE` | `14` | Age to create an account without asking a parent. 14 is right for Spain |
   | `OPERATOR_DETAILS` | tax number and address | Only if you [earn something](#what-the-law-says) with the server |
   | `INACTIVE_ACCOUNT_DAYS`, `TELEMETRY_DAYS` | `730` | You can shorten them, to 90 and 30 days at least. Whoever was told a longer period [keeps it](architecture.md#how-long-things-are-kept) |

2. **Accept your provider's data processing agreement.** Most have one ready in their control panel (GDPR, article 28).
3. **Use HTTPS**, as [Run your own server](self-hosting.md) explains. Without it, passwords travel in the open.
4. **Make the settings true.** The daily copy keeps its word by itself. The copies you take to other places and the logs are up to you. See
   [backups and logs](#backups-and-logs).
5. **If the folder with the data was there before the server,** close it to other users of the computer: `chmod 700` on `DATA_DIR`. The
   server creates it closed, and always closes its own files. In the container it already is.
6. **If you change the game,** set `SOURCE_URL`, and correct the pages if you store anything else. They are in `packages/server/src/legal`.
7. **Update often.** Security is also a duty (GDPR, article 32).

You probably do not need an impact assessment. The AEPD asks for one in most cases that meet two or more of the criteria of
[its list](https://www.aepd.es/documento/listas-dpia-es-35-4.pdf). A small server may meet one, "vulnerable people", if children under 14
play. That is our reading, so go through the list yourself.

## What the game stores

Taken from the code and checked on a running server, as a guest and with an account. A test fails if the database gets a table or a
column that is not here.

### Accounts: `bitlets.sqlite`

Whoever can read the file sees everything in it. What other people see is in [the next section](#what-is-public).

| Table | What it has | Until |
|---|---|---|
| `accounts` | `id`, `name`, `name_key` (the same name as it looks, so that nobody takes one that passes for it), `created`, `used` (last use), `renamed` (last change of name), `look` and `tokens`. `password` and `recovery` as scrypt hashes, the second empty until they ask for a code, and `password_changes`, how many there have been. `spent` is how many tokens it has spent on looks and has put into its plot, which the ranking counts. `in_ranking`, whether the ranking shows them, and `in_city`, whether their neighbours do. `name_removed`, when the host took the name away, until they have read about it. `daily` is the last day in which the first upload gave something extra. `progress_reset`, when the host [put everybody back to zero](#put-everybody-back-to-zero), until they have read about it. `barred` is since when the host has its plot out of sight, or nothing | The account is deleted, or goes `INACTIVE_ACCOUNT_DAYS` without use. A month more if the server was stopped for over a week |
| `sessions` | For each browser signed in: `id`, `token` (a hash of the cookie), `created`, `seen` (last use, to within 10 minutes), `expires`, `kept` (whether they asked to stay signed in), and `browser` and `system`, one word each. Never an address | Signing out or closing it. By itself it ends a day after its last use, or 60 days after signing in if they asked to stay. The row goes within two days more |
| `weapon_stats` | `weapon`, `seconds` held, `kills` and `deaths` | Starting over, or with the account |
| `totals` | A `value` for each `stat`: matches, time, metres, bugs, uploads, the ones that count for the levels (`hauls`, and `hauls_` with the weapon that was used the most), the biggest bonus, the best upgrade, eliminations and the best place in one and so on. `opened` is how much of the menu is open besides what `uploads` says: for whoever had an account before it opened little by little, has started over, uploaded as a guest without an account in time, or won something for the inventory before uploading | Starting over, except `opened`, or with the account |
| `collection` | Each `item` ever held or unlocked in a challenge, and `since` when | Starting over, except what was unlocked, or with the account |
| `bought` | Each look bought with tokens: `item`, `since` when and the `price` paid | With the account. Starting over keeps it |
| `plots` | The plot of whoever has opened theirs: `house`, `things` (what there is, where and what was paid for it and when it was bought, which goes with the first change after the ten minutes in which all of it comes back. Also what was changed in the last ten minutes and how it was before, to undo it, which goes in the same way), `next` (a number to tell things apart), `at` (when it last changed), `spent` (the tokens in what is there), `paint` (the colours of the house, and which ones were bought) and `since` when. Their neighbours see [part of it](#what-is-public) | With the account. Starting over keeps it |
| `benches` | The workbench of their plot, if they have used it: `traits` (those that it knows) and `used` (when it last put one on a weapon) | With the account. Starting over keeps it |
| `errands` | For each errand of the house they have begun, and for the trophy and the rest of what the house gives by itself, if they have won it: `id`, `value` (how far they are), `doing` (whether it is the one they are on) and `given` (whether the house has given its thing) | With the account. Starting over takes what was half done |
| `seats` | Where the plot of whoever has gone into the city is: `city`, `seat`, and `until` when nobody else can take it, which is 30 days after the last use that the server knew of when it looked. Empty if the seat is free again | Somebody takes the seat after those 30 days (a month more if the server was stopped for over a week), or with the account. Starting over keeps it |
| `monument_help` | What they have brought to what their city builds, for each monument that they have helped with: `city`, `n` (which one, counting from the first of that city), `added` (how much, up to the last midnight) and `fresh` (since then). Their neighbours see [that they have helped](#what-is-public), and not how much | With the account. Starting over keeps it, as it does with the city |
| `plot_reports` | Each time that somebody reports the plot of a neighbour: whose it is, who did it (`reporter`), when (`at`), and whether the host has looked at it (`settled`). Nothing written. The download of whoever sent it says when, and the one of whoever was reported says nothing, because with one neighbour it would say who | 90 days, or with either of the two accounts |
| `leagues` | The weekly league of whoever has taken part in one: `league`, and how the `last` week ended (which one, in which league, place, points and whether they went up or down). Of the week they are in: `week`, `grp` and `seat` (their place in a group), `since` when they are in it, `computed` (points of their servers) up to the moment `at`, `won` (tokens won on the island), `seen`, `pace` and `held` (the points that the others see: those of the last midnight, how fast they go up, and the most that had been shown by then), and `played` (whether they have finished a match). The others in the group see [part of it](#what-is-public) | How a week ended, when they have been told. The rest, when they or somebody of their group come back in another week. The league, with the account. Starting over keeps it |
| `ranges` | The best round of each account in the firing range: `points`, and the `week` that it is from. What was pressed in it is not kept | The day after the week ends, starting over, or with the account |
| `challenges` | For each weekly or monthly challenge they have begun: `id`, `ends`, `value` (how far they are) and `won` (what it gave) | The week or the month ends, starting over unless it was won, or with the account |
| `stored` | What they keep between matches, bullets, consumables and armour included: `id`, `kind`, `item`, `skin`, `trait` (what sets a weapon apart from the rest of its kind), `amount` (how many, or the points left of a piece of armour), `bought` (how many of them came from the armoury and have not won anything on the island yet), `since` when, and `until` when it is protected | Selling it, taking it into a match, or with the account |
| `two_factor` | Only with two-step verification: the `secret` of the app, encrypted, `since` when, `step` (the half minute of the last code used), `ending` (when someone asked to turn it off), and the wrong codes: `entry_failures`, `entry_wait`, `session_failures`, `session_wait` | Turning it off, or with the account |
| `backup_codes` | A `hash` of each unused backup code | Using it, asking for others, or turning two-step verification off |
| `previous_recovery` | A `hash` of up to three recovery codes from before, `since` and `until` | 7 days |
| `notices` | That someone knew both secrets: `kind`, `at`, `new_password`, `new_recovery` | The owner closes it or changes both |
| `reserved_names` | The previous `name` of an `account`, its `name_key`, `until` it is free, and whether it was the host who changed it (`by_host`) | 30 days. One that the host took away, 30 days after its owner has read about it, because until then it is the only name they know. Four years at most, or with the account |
| `claims` | What a guest uploaded and waits for an account: `haul` (tokens, the place in an elimination, time, deletions, metres, bugs and weapons of that match, and the weapon, ability, armour, bullets and consumables it uploaded), `expires`, and `token`, a hash of a key that only that browser has. No name or address | Someone creates an account with it, or 15 minutes. They count again if the server restarts |
| `suggestions` | The ones sent while `SUGGESTIONS` was `true`: the `text` of each one, `at` when, its number (`id`), a `hash` of the text to notice repeated ones, and the `mark` of whoever read it (useful or discarded). It has an `account` only if they sent it signed in. Without one nobody can tell whose it is, not even them. Never an address | A year, or with the account |
| `host_actions` | Nothing about anyone: `what` the host has done with [the tool](#the-tool) and when (`at`), in one numbered row (`id`) for each thing | The server writes it in its log, within a second or when it starts |
| `monuments` | Nothing about anyone: what each `city` builds. How many it has finished (`n`), the day that this one began (`since`) and the first one that has not been counted (`day`), counted from 1970, how much there was of it then, of everybody and the bots (`done`), and how fast its bots go (`pace`) | For ever |
| `inactive_periods` | Nothing about anyone: how many `days` this server has said that it keeps unused accounts, and `since` when | For ever |
| `deleted_accounts` | The number (`id`) of each account that somebody asked to delete, and the `day`, counted from 1970. Nothing else. Without it, restoring a backup would bring the account back | No backup has the account: `BACKUP_DAYS` after the deletion, and a day or two more. While new backups fail the old ones stay, and so does this. Two years if `BACKUP_DAYS` is empty, a day at most if it is `0` |
| `resets` | Nothing about anyone: each time that the host has put everybody back to zero, numbered (`id`), and when (`at`) | For ever |
| `retention_job` | Nothing about anyone: when the daily job last ran (`at`), until when it leaves accounts alone (`wait`) and when the last good backup was made (`copied`), in one row (`id`) | For ever |

Every table but `accounts`, `claims` and the last six points to its `account` and goes with it, except suggestions sent without one. What has expired stops counting at once, and its row
goes within a day. SQLite also counts how many accounts and stored things there have ever been, in
`sqlite_sequence`.

**What is deleted stays on the disk for a moment.** It is overwritten in the database, but SQLite writes changes in a second file,
`bitlets.sqlite-wal`, where old versions remain until it is emptied, about a minute later. Now and then a copy of a row is left in the
database until it is written again from the start, once a day when nobody is playing. A disk or a snapshot of your provider can keep
older ones.

`secret.key`, in the same folder unless you set `SECRET_KEY`, opens the secrets of two-step verification.

### Match counters: `telemetry.sqlite`

Totals per day, and three of them per week, listed in [Match telemetry](telemetry.md#tables): no names, accounts or addresses. One of them is how many different people
held each weapon, and [with fewer than five](telemetry.md#counting-people) it only says that. They are not always anonymous for you. If only
one person played in that time, the totals are theirs, and `sessions.seen` may tell you who. With two or three it may not be hard to guess either.
Do not cross them. They are deleted after `TELEMETRY_DAYS`.

The [balance report](telemetry.md#the-balance-report) also counts how many accounts come back, from `created` and `used` in `accounts`. It writes nothing and gives no share with fewer than 20. You can see those dates of each account anyway, with the [tool of the host](self-hosting.md): what it adds is the total.

### What is public

- **The ranking**, `/api/leaderboard`: name and tokens, those spent on looks and on the plot included, of the 20 accounts with most, except those that have left it. No account is needed to see it.
- **In a weekly league**, for the other people in the group, 13 at most: name, look, league, points and place, as they were at the last midnight and with what the servers have computed since. Never which points come from where, nor when they play. Whoever leaves the ranking is not sent, and the answer does not
  say that they are there. What can still be [worked out](security.md#what-others-in-a-league-can-find-out).
- **In a city**, for the other people who have a plot in it, 13 at most: name, look, the house with its colours, what there is in the plot and where, the best round of this week in the firing range, and which monuments of the city they have helped with, from the next midnight. Never how much, tokens, prices, dates or what they keep. Nobody is in it until they ask to go in. Whoever hides is not sent, and the
  answer does not say that they are there. Neither that nor when somebody comes is impossible to [work out](security.md#what-a-neighbour-can-find-out).
- **In a match**, for those who play it: name, look, the badge of the league, the level of the account and how many marks it has with each weapon, from none to three, also those that it does not hold, health and what each bit holds, when it is near. Whoever has left the ranking is sent without badge, level or marks, like a guest. For everybody in it, the name, tokens and
  place on the map of the first five. For the [friends](design.md#friends) somebody plays with, where they are, however far. The final screen says who deleted you, what they had in their hands, their mastery of it unless they have left the ranking, and how much health they had left.
- **In the waiting room of a private elimination**, for those who have its code: the names of the others in it. In the public one, only how many there are.
- **How many people play**, in `/api/config` and `/healthz`. In `/api/modes`, how many in each way of playing and how many wait.

### Only in memory

Gone when the server stops, and never written to the disk by the game.

| What | Until |
|---|---|
| Addresses, to limit tries, sign-ups, private rooms, invitations, suggestions and connections. An IPv6 address loses its second half | The connection, the private room or the invitation ends, or an hour after the last try |
| Invitations to play with friends: a random code, and who is playing with it | 15 minutes after the last of them leaves |
| The plots of a city as the others see them, to answer sooner | A minute |
| The waiting room of an elimination: name, the number of the account and the address | It starts, or they leave |
| The match: name, look, position, what each player presses | It ends for that player, or a minute after the connection drops |
| How a life ended with nobody connected, and what was lost with it: by the number of the account or, for a guest, by a random code | They have read it, a day (15 minutes for a guest), or the account is deleted |
| Which weapons each account has held today, to [count people](telemetry.md#counting-people): the number of the account and nothing else | Midnight (UTC), or the account is deleted |
| The same for guests: a mark on their bit | They leave. What stays is one more in the count |
| How many lives a visit has had, and whether it has uploaded in one, next to its bit | They leave, or a minute after the connection drops |
| Proof of a correct password while the code is typed | 5 minutes |
| A new secret of two-step verification until it is confirmed | 10 minutes |

**If the game crashes, the computer may write all its memory to the disk,** to study the failure: Ubuntu, for example, does it in `/var/crash`. The
container that comes with the game asks it not to (`Ulimit=core=1`). If you start it in another way, use `prlimit --core=1:1`. A limit of 0 is
not enough: we tried it.

### In the player's browser

| What | When it appears | Until |
|---|---|---|
| Cookie `__Host-bitlets_session`, or `bitlets_session` without HTTPS: a random key, out of reach of scripts, `SameSite=Lax` and, with HTTPS, `Secure` | Signing in or creating an account | Closing the browser or signing out. 60 days if the player ticks "Keep me signed in" |
| Local storage, `bitlets`: guest name, look, weapon, abilities, what they last took into a match from the inventory, what they have chosen from it for the next one, with the number of each thing and when the account was created, the look they are saving for, camera, picture quality, names, shake, volume, music, language, whether it has explained what uploading is for, whether it has explained the sign of peace, whether anything has been uploaded yet, whether it has explained what the servers of the plot are for or what the trial plot is, whether the suggestions of the plot are folded, whether it has said how to turn the view there, the week in which it first showed each thing of the shelf, how many times a guest has, how much of the menu was open for the last account that was used here, what the menu has introduced, the last notice of the server that the player has put away, and whether the menu has already said that the game can be installed | Changing something in the menu, when the game lowers the picture quality by itself, when it has given one of those explanations, on opening the shelf of the plot, folding its suggestions or moving its view for the first time, when making the sign of peace for the first time, with the first upload, or when putting away the notice about installing it | The player clears it |
| Session storage, `bitlets-back`: for a guest who is playing, the random code to return to their bit | Entering a match without an account | The match ends, they leave it, or the tab is closed |

Nothing else: no other databases, no service worker, and no request to any other site. The files with codes or data are
only saved if the player asks for them.

### A company in front of the server

Some hosts do not open their network: a company receives the connections and brings them to the server, as a Cloudflare Tunnel does. **Set `NETWORK_PROVIDER` to its name if you have chosen a company that the connections of players go through.**

| You use | Set it? |
|---|---|
| A tunnel, a content network or a protection against attacks, such as Cloudflare with its proxy on | Yes |
| A tunnel or a relay that passes the connections on without opening them | Yes: it still sees the addresses |
| A company only for the name of the domain (DNS), such as Cloudflare with its proxy off | No: players do not connect to it |
| The provider of the machine | No, that is `HOSTING_PROVIDER` |
| Your own proxy, or the line of your home | No |

Most of those companies open the encryption to do their work, so they can see everything that goes through, passwords included. All of them see the address of each player. The privacy page says so at the top and under "Who else sees it", and stops saying what is no longer true: that what
the server keeps goes to no other, that no log has addresses, and that nobody else gets anything.

For `Cloudflare` the page also says what Cloudflare publishes. We read it on 1 January 2027, with [the policy that begins on 15 January 2027](https://www.cloudflare.com/privacypolicy-update/), and the page is true with both:

| The page says | Where it comes from |
|---|---|
| It can see all that players send and get | It is a [reverse proxy](https://www.cloudflare.com/privacypolicy-update/): "a conduit for information controlled by others". It says that it [does not store](https://www.cloudflare.com/trust-hub/gdpr/) what goes through |
| It protects us | It is your processor, by [its data processing addendum](https://www.cloudflare.com/cloudflare-customer-dpa/), 2.3. The [subscription agreement](https://www.cloudflare.com/trust-hub/gdpr/) includes it, so there is nothing to sign |
| With help from other companies | The addendum, 4.3. They are in [its list](https://www.cloudflare.com/gdpr/subprocessors/cloudflare-services/), and new ones are there 30 days before they begin |
| It keeps addresses, without saying for how long | It only says [for a limited period of time](https://www.cloudflare.com/trust-hub/gdpr/), and that what is in those logs is mostly addresses. We found no number of days for the free plan |
| The United States and other countries | The addendum, section 6, with the Data Privacy Framework and the standard contractual clauses. The framework is [being challenged](https://eur-lex.europa.eu/eli/C/2025/6610/oj/eng) before the Court of Justice (C-703/25 P). If it falls, the clauses stay |
| On its own account it uses data such as addresses, to protect and improve its services | "Network Data", in [its privacy policy](https://www.cloudflare.com/privacypolicy/). The new one says it more openly: Cloudflare is the controller of it, it may have addresses, browsers and pages viewed, and it is to "operate, secure, optimize, and maintain" its services and develop new features. Players ask Cloudflare about it, and not you |
| `__cf_bm` and other cookies | [Its list of cookies](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/cloudflare-cookies/). They come with its protection against bots |

**Turn off what would make the page untrue.** In the panel of Cloudflare, for the domain of the game: [Web Analytics](https://developers.cloudflare.com/web-analytics/get-started/), which adds a program that measures visits, and
[Network Error Logging](https://developers.cloudflare.com/network-error-logging/), which asks browsers to tell Cloudflare about failures. Without [Bot Fight Mode](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/) there are normally no cookies either, and the game has its own limits.

For any other company the page says that it sees the addresses, that it can see the rest if it opens the encryption, and that you have not said whether it does, how long it keeps addresses, or where. If you use one, write it in `packages/server/src/legal`.

### Backups and logs

- **Backups** have the accounts as they were that day, also those deleted since. Counters and the key are not in them. In the container there
  is one every day, only you can read them, and they are deleted when they are `BACKUP_DAYS` old. If the computer is off that day, when it
  starts. If a new one fails, the old ones stay until one goes well: [look at it](self-hosting.md#back-up). What you take to another
  computer, you have to delete there.
- **Restoring** one leaves the accounts that were there in a folder called `before-restore-` and the date, next to the database, for as long as
  another backup. Accounts that somebody asked to delete after that copy do not come back, unless the database is lost as well and no newer
  copy knows.
- **The game's log** says that it has started, how many unused accounts it deletes, what the host does with [the tool](#the-tool), and the errors.
  No names or addresses: we looked for them after playing with a guest and an account.
- **The proxy** sees every address. The one that comes with the game keeps no list of visits, and leaves addresses and browsers out of the
  failures it writes down. Others, such as nginx, usually note every visit: then say how long in `LOG_DAYS`.
- **The computer** deletes logs by size and not by age, until you [tell it otherwise](self-hosting.md#day-to-day).

### What the download leaves out

"Your data" gives everything in `bitlets.sqlite` about that account except what protects it: the hashes of the password, the recovery codes, the
backup codes and the cookies, the secret of the app and the `step` of its last code. The counters are not there because nothing says whose
they are.

## Your record of processing activities

Fill in the first two lines and keep it with your papers. You only show it to the authority.

**Until 17 January 2027** the GDPR asks for this record even from small organisations when what they do is not occasional (article 30.5).
**From 18 January 2027** those with fewer than 1,000 employees only need it for processing likely to be a high risk
([Regulation (EU) 2026/2835](https://eur-lex.europa.eu/eli/reg/2026/2835/oj), article 1). It is still the quickest way to answer the
authority, or a player.

- **Controller:** your name, address, email and phone.
- **Machine:** the provider, its country and the date you accepted its agreement. The same for the company in front of it, if there is one, with the countries outside the European Economic Area where it may handle data and under what.

| Activity | Purpose | Legal basis | People and data | Who receives it | Until |
|---|---|---|---|---|---|
| Accounts | Keep the progress of each player | Contract, 6.1.b | Players: name, password hash, look, progress, dates | The provider of the machine | Deletion, or `INACTIVE_ACCOUNT_DAYS` |
| Account security | Keep others out and give accounts back | Legitimate interest, 6.1.f | Players: sessions, browser and system, second step, previous name and codes | The same | From 3 to 60 days, or turning it off |
| Protecting the server | Stop floods and guesses, find faults | Legitimate interest, 6.1.f | Visitors: address | The same, and the company in front of the server if there is one | An hour in memory, `LOG_DAYS` in logs |
| Ranking | Show who has most tokens | Legitimate interest, 6.1.f | Players: name and tokens | Anyone | While in the first 20, or until they leave it |
| Weekly leagues | Show those of a group to each other | Legitimate interest, 6.1.f | Players: name, look, league, points and place | The up to 13 players of the same group | The week, or until they leave the ranking |
| City | Show neighbours to each other | Legitimate interest, 6.1.f | Players: name, look, plot, best round of the week in the firing range and which monuments they have helped with | The up to 13 players of the same city | While they have a seat, or until they hide. The round, until Monday |
| Reported plots | Look at the plots that somebody says are offensive | Legitimate interest, 6.1.f | Players: who reports, whose plot, and when | Nobody | 90 days |
| Balance of the game | Know which weapons and places are used, and whether people stay and come back | Legitimate interest, 6.1.f | Players: totals per day or week without names; in memory, the number of each account that has played, until midnight, and how many lives a visit has had, until it ends; and how many accounts come back, from the dates that they already have | The provider | `TELEMETRY_DAYS` |
| Suggestions, if you take them | Improve the game | Legitimate interest, 6.1.f | Whoever sends one: text, date and, if signed in, the account | The provider, and those who make the game, without names, if you pass an idea on | A year, or with the account |
| Backups | Recover from a disaster | Legitimate interest, 6.1.f | The accounts, and the numbers of the deleted ones | The provider, and where you keep them | `BACKUP_DAYS` |
| Requests | Answer whoever writes to you | Legal obligation, 6.1.c | Whoever writes: address and message | Your email provider | Three years, the longest limit in LOPDGDD article 72 |
| Other messages | Look at a name, a mistake or a fault that somebody reports. No law makes you answer these | Legitimate interest, 6.1.f | Whoever writes: address and message | Your email provider | When it is settled, three years at most |

**Security measures:** passwords with scrypt; app secrets encrypted with a key kept apart; HTTPS; optional two-step verification; limits on
tries; no address in the database; data that only the user of the service can read; copies that are private and expire.

## When someone asks for their data

You have **one month**, and two more if it is complicated and you say so within the first (GDPR, article 12.3). It is free. Keep the
message and your answer: proving that you answered is up to you (LOPDGDD, article 12.4). Delete them after three years at most, because the
page promises it. The same goes for any other message.

**1. Send them to the game first.** Whoever can sign in has it all under **Account**, and does not need to prove anything to you.

| They want to | In the game | If they cannot sign in |
|---|---|---|
| See or take their data | Your data, Download | [`export`](#the-tool) |
| Correct it | Name, Change | `rename` |
| Delete everything | Delete account | `delete` |
| Stop appearing in the ranking and in the leagues | Ranking, Hide me | `hide` |
| Stop being seen by their neighbours | In the city itself | `hide` |

**2. Make sure it is theirs.** With no email, this is hard, and giving an account to a stranger is a leak.

- If they have the recovery code, they can get in by themselves, with "I forgot my password". **Never ask for the code or the password.**
- If they have neither, or never asked for a code, you cannot know who they are. Say so, ask if they can add something that proves it, and otherwise refuse, saying why and
  that they can complain to the authority (articles 11.2, 12.2 and 12.4). The name and the tokens prove nothing: they are public. Do not ask
  for identity documents, which would be more data than you have. The account will go by itself when its time comes.
- To remove a name that insults someone or is somebody's real name, you do not need to know who asks.
- For children under 14, their parents can ask (LOPDGDD, article 12.6).

**3. Do it, and answer.** Say what you did and when the last backup with that data will be gone: in `BACKUP_DAYS`.

### The tool

It runs on the server itself, never over the network, and it works while people play. Change the last word for what you want to do:

```bash
podman exec -it bitlets node packages/server/dist/admin/main.js find
```

| Command | What it does |
|---|---|
| `find` | Says whether there is an account, when it was created and last used, and how many sessions it has open |
| `rename` | Gives it another name, one like `Bit-4821` unless you write another. The owner reads it on the next visit and can choose a third one then |
| `hide` | Takes it out of the ranking and the leagues, and its plot out of sight in the city. The owner can undo it |
| `reports` | Asks for no name. Lists the plots that people have reported, by how many and when. It does not say who did it |
| `look` | Draws its plot in the terminal: what there is outside, from above, without colours |
| `bar` | Takes its plot out of sight. The owner cannot undo it, and reads it in the city |
| `clear` | Undoes `bar`, and settles what was reported. What the owner had chosen counts again |
| `sign-out` | Closes its sessions. The password still works |
| `delete` | Deletes it for good, after asking for the name again, and says when the last copy with it goes |
| `reset-everybody` | Asks for no name. Puts the progress of all the accounts back to zero: [read this first](#put-everybody-back-to-zero) |

`export` writes everything about the account except what protects it, the same as **Download** in the game. It goes to a file, so the command is
a little different. It asks for the name too:

```bash
podman exec -i bitlets node packages/server/dist/admin/main.js export > data.json
```

Send it to its owner and delete the file.

- **It asks for the name.** Do not write it in the command: your terminal keeps a history of them for longer than the server keeps an account.
- **It leaves a line in the log** for everything but `find`: what was done and when, and never to whom. Write down yourself whom you
  answered, and why you changed a name.
- **It is not for looking around.** It takes a whole name, one at a time. It never shows or changes passwords, codes or keys, and does not let
  you into any account.
- **In a match,** a new name appears at once and the match goes on. Closing the sessions or deleting the account ends it for that player, who
  loses what they carried.

#### Put everybody back to zero

While the game is an alpha its rules may change so much that old progress makes no sense. This puts all the accounts back to zero, and keeps the accounts:

```bash
podman exec -it bitlets node packages/server/dist/admin/main.js reset-everybody
```

1. **Say it first, in the game.** The terms promise it. Write the day in `NOTICE_EN` and `NOTICE_ES` and restart the server some days before.
2. **Make a copy of the accounts.** Nothing else can undo it, and restoring that copy brings all of it back.
3. **Run it.** It says how many accounts there are and asks you to type a whole sentence. It happens to everybody or to nobody, also if the computer stops in the middle.
4. **Take your notice away.** Each player reads once in the menu that it has happened.

| Goes | Stays |
|---|---|
| Tokens, plots and what is in them, what their workbenches know, places in the city, what cities have built and what was reported of plots | The accounts, with their names, looks and dates |
| What they bought, found or unlocked, and the inventory. A look that had to be won or bought is taken off until they have it again | Passwords, recovery codes, two-step verification and sessions. Nobody has to sign in again |
| Statistics, collection, challenges, errands of the house, leagues and records of the firing range | Whether they hide from the ranking or the city, and whether you have their plot out of sight |
| What guests have uploaded and waits for an account | Suggestions, security notices, and the match counters, which have no names |

The menu of whoever had it open [stays open](design.md#the-first-day). People can be playing: all the matches end within a second, those of guests too, and nothing of what is in them is saved. With 20,000 accounts the
server stops for under a second on a laptop.

### Backups

You do not have to open every copy to take one person out, as long as you never use the copy for anything else, it expires on time, and
restoring it does not bring them back. The game takes care of the last two. This is our reading: we found no text of the AEPD about it.

### In Spain: blocking before destroying

**This one is in doubt, and you should ask about it.** [LOPDGDD, article 32](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a3-4) says
that whoever deletes data must first block it: set it aside, out of everyone's reach, only for judges and authorities, while someone could still
claim, and then destroy it.

- The AEPD wrote that blocking "excluye el borrado material de los datos" (rules out destroying them), also when a period ends, and that
  the limit for data protection claims is three years ([report 0148/2019](https://www.aepd.es/documento/2019-0148.pdf)). Not doing it when it
  is enforceable is a very serious infringement (article 72.1.n).
- The game does not block: it destroys at once, which protects the player more.
- The AEPD may make exceptions (article 32.5). We found none for small free services, and no decision about an account like these.

## If data leaks

A leak is also losing the data or someone changing it. The clock starts when you know, not when it happened.

1. **Stop it, and save the evidence.** Take the server off the network if somebody is inside. Copy the logs before they are deleted.
2. **Work out what they have.**

   | They got | What it means |
   |---|---|
   | The database or a copy | Names, progress, and browser and system of each session. Weak passwords can be guessed from their hashes, slowly. Cookies and recovery codes cannot |
   | The key as well | Also the codes of two-step verification |
   | The proxy's log | Addresses and times |
   | The running server | All of it, and the passwords of whoever signs in meanwhile |

3. **Within 72 hours, tell the authority,** unless a risk to people is unlikely (GDPR, article 33). In Spain it is the AEPD, through
   [its electronic office](https://sedeaepd.gob.es/). [Asesora Brecha](https://www.aepd.es/guias-y-herramientas/herramientas/asesora-brecha)
   helps to decide. If you do not know everything yet, tell what you know and complete it later. If you are late, say why.
4. **If the risk is high, tell the players,** in plain words: what happened, what can come of it, what you have done and what they should do
   (article 34). [Comunica-Brecha](https://www.aepd.es/guias-y-herramientas/herramientas/comunica-brecha-rgpd) helps to decide. The game has
   no email and cannot message everyone, so make it public where they will see it (article 34.3.c).
5. **Close the door.** Sign everyone out, ask for new passwords, above all where they used the same one, and change the key if they have it, as
   [Run your own server](self-hosting.md) explains.

   ```bash
   podman exec bitlets node --no-warnings -e "new (require('node:sqlite').DatabaseSync)(process.env.DATA_DIR + '/bitlets.sqlite').exec('PRAGMA busy_timeout = 5000; DELETE FROM sessions')"
   ```

6. **Write it down,** even if you told nobody: what happened, its effects and what you did (article 33.5).

## What the law says

| Question | Answer | Source | How sure |
|---|---|---|---|
| From what age can a child consent in Spain? | **14.** The bill to raise it to 16 lapsed when Parliament was dissolved in October 2026. The pages do not rely on consent, so 14 is a sensible rule here rather than a demand | [LOPDGDD, article 7](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673#a7), [Royal Decree 806/2026](https://www.boe.es/boe/dias/2026/10/06/pdfs/BOE-A-2026-20742.pdf), [list of lapsed bills](https://www.congreso.es/public_oficiales/L15/CONG/BOCG/D/BOCG-15-D-610.PDF), 121/000052 | Sure |
| Can a minor have an account? | They can make everyday contracts proper of their age. That a free game is one of them is our reading | [Civil Code, article 1263](https://www.boe.es/buscar/act.php?id=BOE-A-1889-4763) | Fairly |
| Are two years a fair limit for unused accounts? | The French authority recommends two years from the last action, and warning people first. It is guidance, not law. The game cannot warn anyone, so it says so at sign-up. We found no figure from the AEPD | [CNIL, 2022](https://www.cnil.fr/fr/questions-reponses-sur-les-referentiels-relatifs-la-gestion-des-activites-commerciales-et-des) and [2025](https://www.cnil.fr/fr/achat-de-contenus-numeriques-quelle-duree-de-conservation-des-comptes-inactifs) | Sure of what it says |
| Must a personal project publish name, address and tax number? | Not if it is no economic activity. It is one as soon as there is income, direct or from advertising or sponsors, even if it does not cover the costs. **Donations are not mentioned anywhere we looked.** If you take them, being on the safe side means filling in `OPERATOR_DETAILS` | [LSSI, article 10 and annex](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758), [the ministry's answers](https://lssi.digital.gob.es/lssi/la-ley/preguntas-frecuentes) | Sure without income, in doubt with donations |
| Is a cookie banner needed? | No. Options that the player chooses need no consent, even if they last. Neither do sign-in cookies that end with the browser. Ours does, unless the player ticks "Keep me signed in", which starts empty: then it lasts 60 days, because they asked for it | [LSSI, article 22.2](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758#a22), [AEPD's guide, May 2024](https://www.aepd.es/guias/guia-cookies.pdf), pages 9 to 13, [Opinion 4/2012](https://ec.europa.eu/justice/article-29/documentation/opinion-recommendation/files/2012/wp194_en.pdf), 3.2 | Sure |
| Does the Digital Services Act apply? | It covers services "normally provided for remuneration", so probably not to a server without income. If it did, names chosen by players would make you a small host: a contact, clear rules, a way to report and reasons when you remove something (articles 11 to 18). The pages already do that. The rest leaves out small companies (article 19) | [Regulation (EU) 2022/2065](https://eur-lex.europa.eu/eli/reg/2022/2065/oj), [Directive (EU) 2015/1535](https://eur-lex.europa.eu/eli/dir/2015/1535/oj), article 1.1.b | Fairly |
| Are there rules for online games? | We found none in force that ask anything of a free game with nothing for sale. See what is coming below | | Fairly |

The GDPR is [Regulation (EU) 2016/679](https://eur-lex.europa.eu/eli/reg/2016/679/oj). LOPDGDD and LSSI are the Spanish laws on data and on
Internet services.

## To keep an eye on

None of these is law on 30 December 2026.

- **EU KIDS Act,** [COM(2026) 681](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52026PC0681), proposed on 17 September 2026
  and still to be debated by Parliament and Council. It would cover online games that minors can use, small ones included, though only
  services "normally provided for remuneration". It would forbid penalties for not playing regularly and ask for tools for parents
  (articles 9, 15 and 20).
- **Digital Omnibus,** COM(2025) 837. It would give 96 hours instead of 72 to notify a leak, and only ask for it when the risk is high
  ([opinion of the European authorities](https://www.edpb.europa.eu/system/files/2026-02/edpb_edps_jointopinion_202602_digitalomnibus_en.pdf)).
- **The age in Spain.** A new Parliament met on 23 December 2026 and the bill may come back. `MINIMUM_AGE` is there for that.

When you change what the game stores, change the pages, this guide and the date in `packages/server/src/legal/index.ts` in the same pull request.
