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
  predict its own bit, also while it is slowed down or frozen.
- The client sends what was pressed on each tick, abilities included, two ticks per message. The server applies one per tick, so
  sending faster never makes anyone faster, and says in every snapshot which one it has reached. The client applies the later ones
  again on top: that is why walking, dashing and blinking never wait for the network.
- Magazines, reloading and changing weapon work the same way (`packages/shared/src/gun.ts`): the browser counts its own bullets and shows its
  shots at once, and the server decides how many there really are. A burst that is still coming out is part of that state, so it travels too.
- Armour is in `packages/shared/src/sim/armor.ts`. The server decides everything about it; the browser only needs to know the piece it wears, because the heavy one slows down.
- What a weapon does is always asked with `gunStats` (`content.ts`), which knows about its trait. `WEAPONS` is only for what does not depend on one.
- The island is in `packages/shared/src/world.ts`, made of tiles that go in rings: `ringAt` says how far in a place is. What lives in each ring and what its boxes hold is in `content.ts`, and
  where everything starts and comes back in `sim/places.ts`.
- A simulation can happen on another ground: `SimOptions.world` is anything that answers the questions of `Ground` (`world.ts`), and `lead` moves the bugs that somebody puts in it. The island has the bugs, the boxes and the market, so it goes with `bugs: false`. In the browser, `Match` takes the same ground.
- A bug that is only strolling moves at every third tick, as often as positions are sent, and half as often if nobody has it on the screen (`rests` in `sim/bugs.ts`). What it owes is added up, so it goes as far.
- Boxes, which players know as chests, are in `sim/boxes.ts`, and what makes a shell, a worm and a miner different in `sim/kinds.ts`. The browser of whoever opens a box is only told which one, and counts the seconds.
- The Ransomware and The Overflow are in `sim/big.ts`. The rest of the bugs that carry a weapon are in `sim/armed.ts`, and how each weapon is used by them in `WIELD`. How wide The Overflow is comes from its health (`girthOf`), so it is not sent.
- The Monolith is in `sim/mega.ts`: when and where it falls, its attacks, who has helped, and what bots make of it. Loot with `only` is for a single bit: `Lens` sends it to nobody else. Where The Monolith is goes to everybody twice a
  second, with the richest, because it is usually further than what a snapshot reaches.
- The server sends 20 snapshots per second with only what is within 1,500 units of that player, and where its [friends](#friends) are. Cloaked bits, and those inside smoke, are left out entirely, with what they
  drive, their helper and the effects that would say where they are.
- Snapshots travel in binary (`packages/shared/src/wire.ts`), with only what changed since the last one that player was sent: both ends
  remember it. A connection that cannot keep up skips snapshots, and the next one starts from what it really got. Everything else is JSON,
  and so is all that players send.
- Other entities are drawn slightly in the past (70 to 250 ms, depending on how steady the connection is) and interpolated. Bullets
  are announced once and flown locally, only for show: the server decides who is hit.
- If the connection drops, the bit stays on the island for `RESUME_SECONDS`, a minute, vulnerable, and the client returns to it with a one-use token. `net/connection.ts` tries without a pause while the bit is there for sure, every 5 seconds afterwards, and gives up after
  five minutes. What it counts starts at the last message that it got, which is never later than what the server counts.
- A network that fails often closes nothing: the connection just goes silent. After 1.5 seconds without snapshots the client says so and sends nothing else, and after 3 it opens another
  connection and returns with its token, even if the server still thinks that the old one is alive. From then on the old one has no say. The token from before works until the first input shows
  that the client has the new one, because the answer may get lost too.
- The server notices too, in case nobody comes back. It looks every 5 seconds, pings whoever has said nothing since the last look, and cuts a connection after 15 to 20 seconds without a word. For
  whoever was playing that is how long ago the network died. A hidden tab only speaks when asked, every 10 seconds, so for it that can be from 10 seconds on. Then the bit waits its minute like
  any other: at most 80 seconds after the network dies it is gone and its place is free. Browsers answer pings by themselves, so a hidden tab with a good connection keeps its place.
- After a second without inputs the server leaves the bit still. What arrives right after such a gap was pressed before it, so it is thrown away. The end of a life is told again to whoever returns.
- **The page confirms each `end`** (`seen`), because a line that is dead looks open to the server for a while. Without that, the life counts as ended with nobody there.
- **How a life ended with nobody there** is kept in memory until they have read it, by account for a day or, for a guest, by the token to return for as long as what they upload waits (`lost` in `match/rooms.ts`), and 5,000 of each at most. Whoever comes back late gets that `end`, with `away` and what was `left`, instead of another life. A page
  that has just been opened, or that was left in the menu by a cut, asks for it with `POST /api/away`, which also says whether the bit still waits. 
- A page whose token is from another life has been left behind, in another device for example. It is refused with `elsewhere` while somebody is with the bit.
- The token of a guest is in the session storage of that tab (`net/away.ts`).

### Another version

- `SIGUSR2` tells the server that another version is about to come in (`warn` in `match/rooms.ts`). Everybody who is playing gets `updating` with the seconds left, and so does whoever comes back meanwhile. Another life, another match or a new private room is refused with that same word.
- When the time is up, or nobody is alive, the matches end as when the server shuts down. The process goes on, because whoever sent the signal still has to stop it. `updatesIn` in `/healthz` says how long is left: `null` if nothing is coming and `0` once they have ended. If nobody
  stops it in another minute, people can play again.
- `deploy/update.sh` sends it and waits for that `0`. It looks at `updatesIn` first, because a version that does not know the signal could end at once and lose what people carry.
- `SIGTERM` waits for nothing, also in the middle of that minute.
- `/api/config` says the `version` of the server. When it stops being the one of the page, the page loads again (`net/renewal.ts`) as soon as it is free, whether or not they understand each other: the pieces that it has not loaded yet are no longer in the server. After an `updating` it asks
  every 4 seconds, and otherwise when the menu opens, when the tab comes back to sight and when a piece is missing. A page that was already another version when it opened never does, or it could go on for ever.

## Bots

`packages/shared/src/sim/bots.ts` decides and acts, `peace.ts` answers the sign of peace, and `tactics.ts` does the sums: who would win, from how far to fight, where to run. A level is a
row of `BOT_LEVELS` in `content.ts`, so all of them share the code.

- They think every 0.15 to 0.7 seconds, depending on the level, and only aim and move on every tick. They cost the server about a tenth more than the simpler ones they replaced, and a fifth if
  all of them are hard.
- `npm run arena` compares levels, or a level with something changed: `npm run arena -- hard hard:dodge=0`. Each change to how they think went through it,
  and many that sounded good did not pass. Run it again when the balance changes.
- What comes after a `+` is what one starts each life with in the matches: `npm run arena -- normal+rifle+light+2patch normal+nothing`. It also says what that costs and how often each one deletes the others.
- The duels say who fights better, and the matches who does better on the island. Look at both, and at how often bits are deleted: bots that are
  too eager win more duels and ruin the match for people.

## Rooms

- **King of the island** joins the fullest public room with space, or opens one.
- **Elimination** goes through a waiting room first (`match/lobbies.ts`): one for everybody and one for each private match. How long it waits depends on whether anybody else may come: the page asks `GET /api/modes` every 2 seconds while somebody chooses, and the waiting room only looks at when it was last asked. Nothing leaves the account until it starts. Then there is a new `Room` for those who were waiting, which takes nobody else and closes when nobody is in it.
- **What a mode changes** is in `packages/shared/src/modes.ts` (numbers) and `sim/elimination.ts` (the edge, places and who has won, which the simulation asks for). `Room.mode` says which one it is, and everything that says no mode is the endless one.
- **Whoever is out of an elimination** keeps the connection and gets the snapshots of the bit that they follow (`watches`), so they are never sent more than what that one could see.
- **A private elimination** keeps its code: those who come back to it, or come late, wait for the next one. The first of those who wait says when.
- **Create match** opens a private room, or a waiting room for an elimination, with a six-character code and the bots that its creator wants. Private rooms never write tokens, collection or telemetry, so
  friends cannot trade deletions for profit.
- `GET /api/modes` says how many people there are in each mode and how many wait, and `POST /api/rooms/look` which mode is behind a code.
- Empty rooms close after a minute. One address may have two private rooms open at once.
- Nobody chooses a public room by its code. Whoever comes back too late to one goes to the fullest, like everybody else.
- [Security](security.md) has all the limits, and what a changed client can and cannot do.

### Friends

`match/friends.ts` keeps the invitations to play together in a public match, in memory only. `POST /api/friends` makes one and `/f/CODE` is its link.

- **The code is the key.** It has 79 random bits. Whoever has it is one of the team and can ask who is playing with it. It goes in the first message and not in the address of the connection, and
  only those who came with it are sent it.
- **It ends with the team:** 15 minutes after the last of them has left, or if nobody goes in. A server that stops forgets them all.
- **The first to go in decides the match:** the fullest one where the three fit. An invitation that nobody has used takes up nothing.
- **Places are kept for whoever is missing** for 3 minutes from then, and again each time one leaves. Bots use them meanwhile. Never more than a quarter of a match, nor for two teams invited from the same
  address, so nobody can close a server like that. Afterwards, whoever does not fit is told so and the link is still good.
- **In the simulation a team is a number,** `crew`, that its bits share from one life to the next (`Sim.side`). There is no boss, so nothing about vests applies.
- **An account that already has a bit goes back to it,** whatever link it opens, and the page says so. If that life is over, it goes to its friends.
- **A guest who closes the page gives up their place in the team at once,** because opening the link again brings another bit. If they reload it and go back to the same bit, they have it again unless somebody has taken it. It stays on the island for a minute, like any other, and it is still nobody's rival among them.
- Each snapshot has a row for each friend, from anywhere. One who does not move costs about two bytes.

## Storage

SQLite through `node:sqlite`, in `DATA_DIR`: `bitlets.sqlite` for accounts and `telemetry.sqlite` for match counters. Tokens belong to
one server and never move between servers. `secret.key` is there too unless `SECRET_KEY` is set: back it up, but not next to the
database.

Only the user who runs the server can read those files, also if they were open before. The server creates `DATA_DIR` closed to everyone
else. If the folder was there already it stays as it is, because it may have other uses: then others can see the names of the files, but
not what is in them.

### How long things are kept

| What | Until |
|---|---|
| Accounts, with everything about them | `INACTIVE_ACCOUNT_DAYS` without signing in, playing or coming back with an open session. A month more if the server has been stopped for over a week |
| Sessions | A day after they expire, so that someone who is playing can finish and still close them |
| Previous names, previous recovery codes, progress in weekly and monthly challenges | They expire. A name that the host took away, 30 days after its owner has read about it |
| Requests to end two-step verification | 30 days |
| Notices | The owner dismisses them, or changes both secrets. They do not expire: the owner has to see them, however late |
| What guests uploaded | 15 minutes |
| Errands from the house | With the account. Starting over takes what was half done |
| What each account has brought to the monuments of a city | With the account |
| What a city has built | For ever. It says nothing about anybody |
| Seats in a city | `CITY.away` days without using the account. A month more if the server has been stopped for over a week. The row stays until somebody takes the seat, for whoever comes back |
| Suggestions | A year, read or not, or with the account that sent them |
| Match counters | `TELEMETRY_DAYS` |
| Backups, and what was here before restoring one | `BACKUP_DAYS` |
| Numbers of deleted accounts, without anything else | No backup has the account |
| In memory: addresses for the limits, codes and secrets half way | The limit ends, an hour at most |
| In memory: the plots of a city as the others see them | A minute |
| In memory: which weapons each account has held today, to [count people](telemetry.md#counting-people) | Midnight (UTC), or the account is deleted |

`src/storage/retention.ts` looks for all this when the server starts and once a day, and for what guests uploaded every minute. Whatever has
expired stops counting at that moment, and its row goes the next time.

- **Nobody loses the account while using it.** Not during a match, nor between typing the password and the code, nor while a request to end
  two-step verification is waiting. Each account is looked at again in the same transaction that deletes it.
- **The name goes with the account.** It leaves the ranking at once and anyone can take it. Keeping it from others would mean keeping it.
- **A shorter period does not break a promise.** There is no email to warn anyone. So an account that was last used when the server said a
  longer period keeps that one, and the new one counts from the next time it is used. If you type the wrong number, nothing is
  lost for 90 days at least: put the right one back. The database notes every change in `inactive_periods`.
- **Time when nobody could come back does not count against them.** If the job has not run for a week, because the server was stopped or a
  backup was restored, unused accounts are left alone for 30 days more. The same happens when the clock of the computer jumps: one that is
  years ahead would delete everybody, so there is a month, and a warning in the log, to put it right. Everything else in the table trusts the
  clock.

#### Backups

`deploy/bitlets-backup.timer` starts `tools/backup/daily.ts` every day, in a container of its own. The game never sees the copies, so whoever
breaks into it cannot delete them.

- **One number.** `BACKUP_DAYS` is what the privacy page says and what the job obeys. Empty means that nobody has said, so there is no copy and the
  job fails. `0` means none, and the ones there were go.
- **The old ones go last.** A copy is written under another name, saved to the disk and read whole. Only then does it get its name and the
  expired ones are deleted. If anything fails, nothing else changes. A copy without accounts does not cost the others either.
- **Two users in one container.** The process that writes is the user of the computer, so the copies are theirs, and it has no permission to read
  the volume. It starts `backup.ts` as the owner of the volume, who cannot reach the copies.
- **What is deleted stays deleted.** The database keeps the number of every account that somebody asked to delete (`deleted_accounts`), and so
  does each copy. `restore.ts` takes them out before the server sees them. Accounts that went for lack of use are not on the list:
  retention finds them again.
- **How long the numbers stay.** As long as a copy has the account. While copies fail the old ones stay, so the days count until the last good
  one, which the job writes down in `retention_job.copied` the next time it runs.
- **No number is given twice.** Restoring also brings the counter of the accounts up to date. Otherwise somebody new could get a number of
  the list, and lose the account with the next restore.

#### What stays on the disk

- What is deleted is overwritten with zeros (`secure_delete`, which the official build of Node leaves off).
- The pages from before stay in `bitlets.sqlite-wal` until it is emptied, a minute later. A backup that is reading delays it.
- Now and then SQLite moves a row and leaves a copy of it behind, about one in a thousand in our tests. Those go once a day, when the file is
  written again from the start. That stops the server for about 3 ms per megabyte, so it waits for a minute with nobody playing. It
  needs as much free disk as the file takes, twice over.
- A database from before version 4 is written again once, when it is opened.
- This does not reach [backups](self-hosting.md#back-up), snapshots of the provider, or the blocks that the disk has not used again yet.

#### What it costs

SQLite works in the thread that runs the matches. Measured with 200,000 accounts (190 MB), half of them due, on the laptop of
[Load](#load) with an NVMe disk that other programs were using:

| | Longest pause for the matches |
|---|---|
| Deleting 100,000 accounts, in slices with a rest between them | 5.7 ms, with 40 and with 200 players |
| The same if this thread also moved the changes to the main file | 57 ms, and over 16 ms from 18 to 76 times |
| Writing the file again, with nobody playing | 0.6 s |

- Snapshots arrive as evenly as without the job: 99 of 100 within 55 ms, against 53.
- It takes half a minute with Ubuntu's Node, and some minutes in the container, where each account costs five times as much. The pauses are the
  same. An ordinary day has a few accounts to delete, not half of them.
- When other programs take all the processors, some slices last up to 30 ms. A loop that does nothing is held up just as long then.
- `secure_delete` makes no difference to the end of a match: 0.2 ms with it and without it. Emptying `-wal` each time would take it to 1.2 ms
  and make it wait for the disk always. That is why another thread does it, once a minute, and only if something has changed.

## Accounts

- A name and a password. There is no email. Whoever wants to be able to get back in without the password asks for a recovery code in **Account** (`POST /api/me/recovery`), shown once. Signing up
  only says that it is there. Until then `accounts.recovery` is an empty text, and recovering answers the same as with a wrong code.
- Passwords have at least 10 characters and are neither common nor the name. They are hashed with scrypt at one of the settings OWASP
  recommends (N = 2^15, r = 8, p = 3), and older hashes are redone at the next sign-in. Two are checked at a time (one on
  small machines) and 40 can wait, 4 of them from the same address. Whoever has asked for least lately goes first, and when there is no
  room whoever has asked for most gets a `slow_down`. Recovery codes have a queue of their own, because a wrong one takes four checks. A flood
  leaves the matches their core, and has to bring new addresses all the time to keep people out.
- A wrong name takes as long as a wrong password. The exception is accounts from the first version until they sign in again: their
  hash takes a third of the time. It only tells that the name exists, which signing up tells anyway.
- Wrong passwords are limited per address and name, so nobody can lock another player out by failing on purpose.
- The database knows when each account was last used: signing in, playing or coming back with an open session (`accounts.used`).
- A name can change every 30 days. The old one stays reserved for as long, also against guests.
- Names that look the same share a key (`src/storage/names.ts`), and only one account can have it: capitals and accents, letters of other alphabets, and i, l and 1. New names cannot have invisible letters, nor mix
  Latin ones with those of an alphabet that has the same shapes. When the server starts it works out the keys again, so more letters can be added.
- The host can take a name away. Its owner does not know the new one, so the old one still lets them in, with their password. They read it in the
  menu and in **Account**, and can choose another at once, but not that one. It stays reserved until 30 days after they have read it, and
  recovering the account does not bring it back.
- Guests need nothing. When one uploads, the haul waits 15 minutes in the database for an account: tokens, statistics, and what of that life can go to an inventory,
  under the hash of a token that only the guest's browser has. Each life has its own token, and the page remembers them all until it is closed. The first account created with them gets everything. It goes within a minute of
  expiring, and a restart starts the 15 minutes again, because nobody could sign up meanwhile.
- One life at a time per account: opening a second tab moves the match there.
- What is stored (`stored`), such as a weapon or an ability, leaves its table when the match starts, and only the bit has it from then on. It is written again, with a new id, when it is uploaded.
  `end` says those ids, and `again` can ask for them. Without asking, only what is protected goes to another life.
  So there are never two, and an old id is good for nothing. Like the tokens brought in, it is lost if the process dies without closing.
- Bullets and consumables have one row for each kind, with an `amount`. A browser says how many it wants, and `packSupplies` (`packages/shared/src/supplies.ts`) says how many go: the menu
  shows its answer and the server asks it again with what there really is, in the transaction that
  takes everything out. `welcome` and `resume` say what has left (`took`), because a page cannot know whether it went back to a life that had already started. A piece of armour is a row like those of weapons, and its `amount` is
  the points it has left.
- **The armoury** (`packages/shared/src/armory.ts`) sells what is missing of an outfit. `POST /api/me/armory` says the whole outfit, by kinds, the cost that the page has shown and whose page it is, never what to buy. The server works out with
  `billFor` what is not at home at that moment, in the transaction that takes the tokens and writes the rows (`src/storage/armories.ts`). So of two tabs, or of an answer that got lost and is asked for again, the second finds another price and nothing is sold.
  - `bought` in `stored` is how many of each row came from there and have not won anything on the island. What they are worth has a limit, which is only looked at when buying. When a life takes them, the count goes with its player (`marks`), and still counts for the limit while it lasts. An upload
    that has won less than `LEAST_HAUL` writes it back, for no more than what has come home, and so does a server that stops. Any other one leaves it at 0. Of bullets and consumables, the bought ones go first.
  - It does not count in `spent`. It can be sold for half, so if it did, buying and selling would raise a place in the ranking.
  - `welcome` and `resume` say what a new life has come in with (`wears`), and the page keeps it as the outfit of the last time, in `settings.outfit`, without looking at what it had asked for. It is only offered. Nothing of the inventory goes to another life unless it is chosen again.
- What cannot be kept is counted in the bit (`packages/shared/src/sim/given.ts`): the bullets it started with, and the given ones it has picked up from others. The loot
  on the ground says how much of it was given. A weapon that a bug has lent says so itself (`given` in `Held`), wherever it goes: in the hands, on the back and on the ground.
- Weekly and monthly challenges (`packages/shared/src/challenges.ts`) are drawn from the date alone, so there is nothing to schedule and the browser of a guest
  can show them too. `challenges` keeps how far each account is and what it won, until the week or the month ends.
- A row of `stored` whose `until` has not come is protected: it stays there when the match starts and nothing comes back. After that it is a row like the rest,
  without any job having to change it.
- `nearest` (`packages/shared/src/challenges.ts`) says which challenge is closest, and the server sends it with `end`, when it has already counted that life.
- What permanent challenges give (`packages/shared/src/unlocks.ts`) is kept in `collection`, next to the weapons discovered. It is given when a life is saved,
  or when the profile is read if a challenge is new. A look or a basic weapon that is still locked is taken off on joining, whatever the browser says.
- **Levels** (`packages/shared/src/mastery.ts`, and `challengeLevel` in `unlocks.ts`) are never stored: the page and the server work them out from `weapon_stats` and `totals`, so a change of the numbers is everybody's at once. The only thing that is counted for them is uploads, in `hauls` and `hauls_<weapon>`. `record`
  looks at them before and after saving a life, and `end` says what has gone up. In a match they are in `Bit.levels`, and travel in `info` with the name: `lv`, and `marks` with one digit for each weapon, so nobody has to be told when somebody changes weapon. Of whoever hides only their own page gets them, and `Room.again` tells nobody twice what has not changed for them. The simulation never reads them.
- What the shop sells (`packages/shared/src/goods.ts`) is kept in `bought`. One transaction takes the tokens, only if there are enough, and writes the row, so two tabs cannot spend the same ones nor
  buy the same thing twice. Tokens that are inside a match have already left the account. The browser says the price that it has shown, and at any other nothing is sold. `spent` is the sum, for the ranking.
- **The plot** (`packages/shared/src/plot.ts`) is one row of `plots`, with everything that is in it as JSON. The page and the server decide with the same function, `act`: the page to show it at once, and the
  server again with what is stored, in the transaction that moves the tokens. So of two tabs, the second finds the place taken, the thing sold or another price.
  - A request says one action and the cost that the page has shown. `readAction` (`src/storage/plots.ts`) copies what the rules know out of it and nothing else.
  - Each thing keeps what was paid for it (`paid`) and, while all of it comes back, when (`at`). `now` in `PlotState` is the clock of the server, for the page to work out the same. If one of them is a moment late, the cost is another one and nothing is sold.
    `at` goes away with the next change after those minutes. What was there from the start, and the first computer, have no `paid` and give nothing back.
  - **What was done in the last minutes** is in `past`: how each thing or colour was before, what that change cost, and `n`, which counts every change that there has been. `act` writes it down, and `undo` puts everything back as it was for the same tokens the other way round.
    A request to undo says the `n` that the page has seen, so if another tab has done something since, nothing happens (`not_last`). Only the last change can go, so there is always room for what comes back. With `on`, a change goes together with the one before it, as the pieces of a path do, and ends with the first of them: otherwise something could be earning and still be given back whole.
    It is in the same JSON as the things, as a first element without a number, so whoever only reads things passes over it. It is emptied when the house grows, when `mend` has had to change anything, and when less had counted as `spent` than what was paid. What is too old goes with the next change.
  - What is so new that all of it comes back does not count for [leagues](#weekly-leagues) nor for the workbench, and neither does its energy (`earning`). Otherwise, buying servers and giving them back every nine minutes would be a way of making points.
  - Servers gave tokens once. The migration that ended it paid what was waiting, with a function of its own (`src/storage/last-tip.ts`) that nothing else uses. `/api/me/plot/collect` stays for the pages from before, and always answers that there was nothing. `at` in `plots` is when it last changed, for the leagues.
  - What goes in is added to `spent` of the account, and to `spent` of the plot. Selling takes what was paid away from both and gives back that or half, so no circle raises a place in the ranking.
  - **When the rules change,** `mend` puts back what still fits, in order. What does not is given back at what was paid for it, also if its kind is not in the game any more. So a price, a kind or a place can change without breaking a plot. What was
    stored before prices were written down counts as if it had cost what it costs today.
  - What is only on sale [some weeks](design.md#the-shelf-of-the-week) is in `packages/shared/src/shelf.ts`. `act` gets the time and asks `onSale`, so nothing is stored about it and the page, with the clock of the server, says the same.
  - The [errands](design.md#errands-from-the-house) are in `packages/shared/src/errands.ts` and `src/storage/errands.ts`, one row of `errands` for each one begun. They move inside `record`, in the same transaction as the rest of what a life leaves, and only there.
    `POST /api/me/plot/errand` chooses one or takes what it gives. What was given is that row and not the thing in the plot, so `act` refuses a second one and putting it away loses nothing. Its price is 0 and its `paid` too.
  - **A page from before does not know new kinds.** Each one says how many it knows (`?knows=`), and whoever says nothing gets those that there were then. So `THINGS` only grows at the end.
  - **The [workbench](design.md#the-workbench)** (`packages/shared/src/bench.ts`, `src/storage/benches.ts`) is a thing with a `level`, bought and improved with `act` like the rest. What it knows and when it was last used are a row of `benches`, so selling it loses nothing and skips nothing.
    `POST /api/me/plot/bench` says what to do, the row of the weapon and the cost that the page has shown. `useBench` decides, for the page and in the transaction that takes the weapon or the tokens. Of two tabs, the second finds the weapon gone, one that already has a trait, or a bench that waits. A weapon that is in a match is not in `stored`, so it is not found.
    Using it takes `at` away from the bench and forgets the changes that had it, or one could use the best one and get everything back. The marks of what was bought in the armoury go with the trait, so a bought weapon is still one after the bench.
  - The colours are in `paint`, a column of their own. `PAINTS` has their names and prices. What each one looks like is for the page.
  - A plot exists from the first time that its owner opens it.
- A look (`Look`) travels once to each person who meets the bit. Paints, trails and what comes with an upload are part of it, and the browser of whoever is watching draws them. Only a way of deleting goes in the
  effect itself, because who did it may be far away or hidden.
- Every row about an account can be downloaded, except the secrets that protect it, and goes away with it.
- When the server shuts down, everything players were carrying goes to their accounts, or waits for one if they are guests, and their final
  screen says so. A guest whose connection fell first, as when a proxy stops too, finds the haul on returning with the token for that.

### Sessions

- The session is an HTTP-only cookie, tied to the host behind HTTPS (`__Host-`), that ends with the browser, unless the player ticks "Keep me signed in": then it lasts 60 days. The
  box starts empty when signing in, signing up and recovering. With two-step verification it is next to the password, and the ticket
  remembers the answer.
- The server never hears that a browser was closed, and some bring these cookies back when they open again. So a session nobody asked to
  keep is good for a day after its last use, and for 60 days at most however much it is used. Playing counts as use.
- The database only stores a hash of the cookie, when it was created and last used, whether it outlives the browser and a coarse device such
  as Firefox and Linux. Never an address.
- Closing a session also ends its match, exactly as leaving it does: what the bit carried is lost.
- A new password, a change of the second step or a recovery closes every session and gives this browser a new cookie, so a stolen
  copy of the old one stops working too. That also ends a match open in another tab. A change from inside does not ask again: the new cookie
  outlives the browser if the old one did, and ends the same day.
- A page can stay open longer than its session. Before a match the client asks whether it is still signed in, so nobody plays as a guest
  without knowing it.

### The tool for hosts

`src/admin/main.ts` is another program in the same container: `podman exec` starts it, and nothing of it can be reached from the network.
[Privacy](privacy.md#the-tool) says how to use it.

- **Two programs, one database.** SQLite lets one write at a time. The tool does each thing in one short transaction, so the matches do not
  notice.
- **The server finds out by itself.** The tool leaves what it has done in `host_actions`, in the same transaction. The server looks there every
  second, writes a line in its log and looks at who is playing: whoever has lost the session leaves the match, and a new name goes out with the
  next snapshot. If the server is stopped, it does so when it starts.
- **The rules are the ones of the game.** It calls `Accounts`, and has no SQL about accounts.
- **Everybody back to zero** is `src/storage/reset.ts`, in one transaction with its row in `resets` and the one for the log. Nothing that the server imports leads to that file, and a test walks the imports to make sure, so no request can reach it.
  - **A match from before saves nothing.** Each room remembers how many resets there had been when it opened (`era`), and `finish` compares it with the database before it saves or gives back anything, in the same transaction: a life that ends while the tool is writing waits for it, and then finds that it is late. So it does not matter how long the server takes to notice. When it does, it
    throws those rooms away (`abandon`) with everybody in them, guests too, because what is on that island came from before, and forgets how other lives ended.
  - Each account keeps when it was (`progress_reset`) until its owner has read it in the menu (`DELETE /api/me/reset/notice`).
  - A new table with something about accounts has to be put in what goes or in what stays: a test fails until it is.
- **It only opens a database of its own version.** Otherwise a newer tool would change it under a server that is running.

### Ranking

- `/api/leaderboard` shows anyone the name and tokens of the 20 accounts that have saved the most, counting what they spent in the shop and have in their plot. Players are in it unless they leave, in **Account** and
  without a password (`PUT /api/me/ranking`).
- Whoever has left is not counted either, so the place of everybody else is the one they have in the list and no number is missing. They still
  see the place they would have. The richest of a match, which only those in it see, are another list and stay.

### What the menu opens

`packages/shared/src/steps.ts` has which upload opens what, for the server and the page. The [reasons](design.md#the-first-day) are in the design.

- **It is the sum of two totals:** `uploads`, which is kept anyway, and `opened`, the ones that are not in it. Whoever had an account when this came has 99 in `opened`, starting over leaves what was open, something won for the inventory before uploading counts as one, and a new account gets the uploads of the guest that did not come with a haul.
- **Those come from the browser** (`uploads` in `POST /api/signup`), which may say what it likes: 0 to 4, or 99. They open the menu and are in no statistic, challenge or ranking. The hauls that do come are taken off, so none counts twice.
- **The server only uses it for the league.** The page decides the rest, so a changed one can show its owner everything, and there is nothing to win by it.
- **The browser keeps** the uploads of a guest since the last account (`uploads`), how far that account had got (`far`) and what it has introduced (`met`). With a session only the account counts. Without one, the sum of the first two.
- **What a life opens goes in `end`** (`opens`), because only the server knows it when the page has just been loaded.

### Weekly leagues

`packages/shared/src/league.ts` has the rules, the bots and the table, and `src/storage/leagues.ts` keeps one row for each account that has taken part. The [rules](design.md#weekly-leagues) are in the design.

- **Nothing runs when a week ends.** Points are brought up to date when somebody asks, and always before a plot changes (`settle`), with the servers from before the change. So the row and the plot together say what there was at any moment since then, however late one looks and
  also if the server was stopped.
- **A week is closed for a whole group,** 14 at most, when the first of them does anything in another week. The rest have not touched their plots since, or it would be closed already. Each one gets a place, goes up or down, and keeps how it ended (`last`) until
  the page says that it has told them.
- **Whoever asks, builds or ends a public match is in the league of that week,** with their points since Monday. Until [the league has opened](#what-the-menu-opens) for an account only asking does it, and the rest writes the points down without a group. The group is the last one of their league, or a new one if it is full, and the seat is any of the free ones. `UNIQUE (week, league, grp, seat)` has the last word.
- **Bots are not in the database, nor sent.** `standings` puts one in every seat for which the server names nobody, in the page and in the server. Everybody is in the table that they see: whoever hides is a bot in those of the others, also when the week is closed.
- **Others see each one as they were at midnight** (UTC): the points of then (`seen`), and what the servers of then have computed since (`pace`), or what was already shown (`held`) while that is more, which is when somebody has sold servers. Whoever takes part for the first time in a week is a bot for them until the next midnight.
- **`POST /api/me/league`** answers with the group. It is not a `GET` because it gives a place, and it carries whose page it is, as in the city. `GET /api/me` only closes a week that has ended: it has the league and `last`. If the rules have changed, `GET /api/me/plot` changes the plot: then the points so far are written down without a group, and nobody is in one until they do something themselves.
- **Tokens that were brought are told apart on the island.** What falls from a bit says which part had come from an account (`brought` in the loot), and whoever picks it up remembers it (`handed` in `Life`). The Ransomware keeps them apart in its pile. All of it is in `packages/shared/src/sim/brought.ts`.
- **A clock that is put back** by less than a day changes nothing: no time is counted twice. By more, the week that has not come is forgotten, and they join the one of today in the league they had.
- **The badge** goes with the name in `info`, once for each bit, and not for whoever hides or is in the first league.

Measured with a group of 14 of the fullest plots: an answer takes 1 to 2 ms, closing the week 14 ms, and the first look of a day 74 ms if all of them had bought everything within the ten minutes before. With 20,000 accounts an answer takes the same.

### The city

`packages/shared/src/city.ts` has who lives where and how bots build, and `src/storage/cities.ts` keeps the seats of people. The [rules](design.md#the-city) are in the design.

- **Bots are not in the database, nor sent.** The page works them out from the number of the city and the time, and puts one in every seat for which the server names nobody.
- **`POST /api/me/city/enter`** gives a seat to whoever has none, opens their plot if it was not, and answers with the city. The choice and the row go in one transaction, and `UNIQUE (city, seat)` has the last word.
- **`GET /api/me/city`** only looks. The cookie also comes with a link from another site, so looking never makes anybody visible. Whoever has no seat, or lost it, gets `null` for the city and the seat, and nobody. For whoever has one it counts as coming, like any request with a session.
- **Nobody walks through all the accounts.** `until` says when to look at a seat, and the daily job only takes those that are due, by an index. If the account has been used since, it gets another date. If not, `until` is empty and the seat is free, with its row still
  there for whoever comes back. So a seat can be free up to a day late. No date is ever further than `CITY.away` from today: one from a clock that was ahead is put right that day too.
- **`POST /api/me/city`** says whether one is seen. It is in `accounts.in_city` and not with the seat, because whoever hides, goes away and comes back is still hidden.
- **`POST /api/me/city/report`** says that the plot of a neighbour draws something it should not, with the seat and the name that were on the screen, because somebody else may live there by now. Only who can be seen can be reported. It is kept once for each person, hides
  nobody, and waits for [the host](self-hosting.md) to look. `accounts.barred` is what the host decides: it is apart from `in_city`, so what the owner wants is not lost.
- **All three `POST` carry whose page it is,** in `as`, and the answers say whose city it is, in `name`. Another tab may have changed the account, and then nothing is done for somebody who has not asked for it (`other_account`).
- **What is sent is what `seen` leaves,** of the plot as `mend` puts it today. A test looks at every key of the answer.
- **It is worked out in pieces.** Making sure that everything fits takes 1.5 ms for the fullest plot, so there is a rest after each one and the result is remembered for a minute. Then the names, and who is still seen, are read again without any rest. Answers are
  worked out one after another, so many at once wait for each other and not the matches.
- `CITY.rows` can grow but not shrink: there may be people in the last seats.

Measured with 14 of the fullest plots, 323 things each: 254 KB, that travel as 23. The first answer takes 13 ms, in pieces of 1.7 (2.3 at most), and the next ones 1. With 60 requests at once from another program they are all answered in 0.1 to 0.5 s, and the longest pause is
from 3 to 23 ms on a busy laptop: as much as 60 requests for `/api/config`, which do nothing. Finding a city takes 2 ms with 20,000 people who live in one, and 8 with 200,000.

### The monuments

`packages/shared/src/monument.ts` has the rules, and `src/storage/monuments.ts` one row for each city and one for each account and monument that it has helped with. The [rules](design.md#the-monuments) are in the design.

- **Nothing runs at midnight.** The days that have ended are counted when somebody of that city looks or brings something (`settle`). Until then nobody has changed anything. What an account brings waits in `fresh`, which only its owner sees, and goes to `added` and to the sum when its day is counted.
- **What the bots bring is drawn by the server** at that moment, and only the sum is kept. It is not worked out from a seed, as the rest of what bots do, because the page would know it too and the difference would say what those who hide have brought. The pace of each monument (`pace`) is never sent.
- **The page gets a whole percentage** with what its owner has brought today, and the seats of whoever has helped by midnight. The names are those of `people`, in the same answer, so whoever is not there has none. It goes with `/api/me/city`, which it makes up to 0.3 KB longer.
- **The small one is a feat of the errands,** written down in the transaction that finishes the monument, for everybody who has helped. Opening a plot first counts the days of the cities where its owner has something to win, in case nobody else has looked.
- **A clock that was ahead** and is put right goes on from today. After more than `BUILDING.most` days in which nobody has looked, only the last ones count.
- **When an account is deleted** its rows go, and the sum stays with nothing that says whose it was. What had not been counted yet goes too.

### Played alone, and checked

Something that somebody plays alone runs in their browser, and the server plays it again to know how it went. The [firing range](design.md#the-firing-range) is the first one.

- **`packages/shared/src/tape.ts`** writes down what is pressed on each step, in four letters whatever it is: a tape. What is played is what the tape says and not what was pressed, so rounding is the same on both sides. Anything that only depends on how it starts and on those steps, and that ends by
  itself, is a `Playable`.
- **`src/judge.ts`** plays a tape again, one at a time and in pieces of 2 ms with 15 of rest, so it never takes more than an eighth of the thread of the matches, however many wait. It knows nothing of what is played. It takes 12 at most, and the rest are told to come back.
- **`src/rounds.ts`** gives the seed and the weapon, remembers since when, and takes each round once, on time and with all its steps. It is in memory: if the server stops, the rounds on their way are lost. The answer is kept for a minute, for a page that has not heard it. Starting over forgets all of it, also what is being played again at that moment, so nothing comes back.
- **`src/storage/ranges.ts`** keeps the best round of each account, of one week. The daily job deletes those of the weeks before.
- **`POST /api/me/range/start`** refuses a page of another version, because with other rules the same steps would come to something else. **`POST /api/me/range/score`** is the only request that may be longer than 4 KB, and only with a session. **`GET /api/me/range`** gives the board: only people, as in the city.
- **Browsers do not agree on the last digit** of `Math.sin`, `Math.hypot` and the like. It makes no difference to the points, and a test changes that digit at random to make sure. Firefox and Node gave exactly the same in 40 rounds. If it ever made a difference, the number of the server is the one that counts and the one that is
  shown.

A tape of the firing range is 15 KB, and playing it again takes from 11 to 14 ms of one laptop core (Ryzen AI 7 350, Node 22, with other work going on), and 50 the first time after starting. With the pauses it is an answer in about 0.4 s, and 12 at once are all done in 5.

### Two-step verification

- Optional. A code from an authenticator app (TOTP: SHA-1, 6 digits, 30 seconds, one step of tolerance) or one of 10 backup codes.
  Each works once.
- A correct password gives a ticket, not a session. The ticket lasts 5 minutes and allows 5 wrong codes.
- 5 wrong app codes in a row pause them for that account: 5 minutes, then twice as long each time, up to a day. Getting in and
  open sessions are counted apart, so nobody outside can stop someone who is inside. Backup codes always work, because they are too
  long to guess: while some are left, knowing the password is not enough to keep the owner out.
- The secrets of the apps are sealed with AES-256-GCM and backup codes are stored as keyed hashes. The key is `SECRET_KEY` or
  `secret.key`. The server does not start with a different key from the one its database was used with. If the key is lost for good,
  `DELETE FROM backup_codes; DELETE FROM two_factor;` turns two-step verification off for everyone and lets it start.
- The recovery code replaces the password, not the second step. The exception is the first week, as the next section explains.
- Someone who loses the phone and the backup codes can ask for two-step verification to end, with the password and the recovery code
  (`POST /api/recover/2fa`). The account shows it for 7 days, and any open session can stop it without a password
  (`DELETE /api/me/2fa/ending`). So does using a code for anything, since whoever has one has not lost them. After that, asking again
  with both turns it off, closes the other sessions and signs in. The password alone never does. A request expires after 30 days.
- Either way the account keeps a notice, because someone knew both secrets and the owner may not have been there to see it. It goes
  away when the owner dismisses it (`DELETE /api/me/notice`, which does nothing while the request is pending) or once both the
  password and the recovery code are new.

### Taking an account back

What someone changed with nothing but the password, the owner can undo with a recovery code the account had before.

- When the password was the only proof, a recovery code that is replaced keeps working for 7 days, and so does the present one after
  turning two-step verification on. Up to three are kept, and none is thrown out for a newer one: otherwise renewing a few times would
  be enough to void the owner's. Recovering with the present code, a new password and a new name do not void them either.
- Recovering with one of them needs no second step, turns two-step verification off, closes every session, gives a new code and drops
  that one and the newer ones. The older ones stay: the owner's always came before a thief's. The name the account had before also works there while it is reserved, and then the account gets it back. That does not
  count as a change of name.
- Nothing is kept when a second step was proved, or when a notice says that somebody else has that code: then it stops working as soon
  as it is replaced.

What this costs, or does not solve:

- Without a recovery code there is nothing to undo it with: whoever gets the password can ask for the first code, or turn two-step verification on, and keep the account. Its owner cannot get in either after losing the phone and the backup codes.
- A recovery code that was stolen keeps working for a week after it is replaced, and gets around two-step verification during its first
  week. The same goes for one that a thief got by renewing it with the password: an owner who only changes things from inside can still
  lose the account that week. Getting in with the older code is what throws the thief out.
- Someone who has the password, renews the code quietly and waits a week keeps the account if the owner does not sign in meanwhile.
  There is no email to warn them, and a notice would not help: whoever is inside could dismiss it.
- Until the owner dismisses the notice about a request to end two-step verification, or renews the recovery code, that code is not kept.
- Deleting the account takes only the password, and the code when two-step verification is on. It cannot be undone.

### Checks that take a while

Checking a password takes about a tenth of a second, and anything can happen meanwhile. Whatever was read before is read again
afterwards, in the same transaction that writes. In `Accounts`, everything sensitive goes through `proven`, which also uses up the code
last: a refused request never costs one.

## Suggestions

With `SUGGESTIONS=true` the menu has a form, which also opens at `/suggest`, and `POST /api/suggestions` keeps what it sends.

- A suggestion goes with the account only when the form has said so. If the session has ended meanwhile, or another
  account is signed in now, it is refused: it is never kept without the name that the player saw, or with another.
- It has from 20 to 1,000 characters. `packages/shared/src/suggestion.ts` cleans the text and decides, both in the form and in the server.
- Text that is clearly not a sentence is refused, without a dictionary, because that would stop other languages, slang and typos. On 17,480 phrases in
  about 200 languages, taken from the menus and descriptions of desktop programs, it was wrong with 10. It stops keys pressed at random
  about two times in three, and says nothing about whether an idea is any good.
- One address sends 5 in an hour. There is no limit for a day, because addresses are forgotten after an hour. One account sends 20 in a day. Those
  refused do not count, and the same text twice is kept once.
- 20,000 fit in the server. Then the form says so, and the log too.
- `src/suggestions/main.ts` [reads them](self-hosting.md#read-what-players-suggest) from the computer of the server. Nothing in the network does.

## Client

| Path | Contents |
|---|---|
| `src/net` | Connection, prediction of our own bit and interpolation of the rest. Produces a plain scene |
| `src/render` | Draws that scene. Every model is built in code; knows nothing about the network |
| `src/audio` | The music and the effects, all made with code |
| `src/ui` | Menu, match interface and the labels over characters. `armory.ts` keeps what is chosen and not bought yet, `steps.ts` what is open for somebody new, and `closest.ts` picks the goal of the final screen |
| `src/touch` | Playing with the fingers: the two sticks, the buttons of the match and where everything goes on a small screen |
| `src/install` | Putting the game on the home screen: which browsers can, how, and what the menu says about it |
| `src/i18n` | All the texts. English is the reference and the tests check that Spanish matches |
| `src/plot` | One's own plot: its picture, the camera, choosing where things go and what to do next |
| `src/city` | The city: its picture, the camera that goes from the hill to a street, and visiting the neighbours. `range-page.ts` is the firing range, which is drawn as a match, and `shots.ts` the round that goes on in the page |
| `src/attract.ts` | The match between bots behind the menu, simulated in the browser |
| `src/demo.ts` | The demonstrations of the cards: a few seconds of a real match, with the rules of `packages/shared` |

- `src/input.ts` and `src/touch` give the same `Controls`, so the rest does not know what is being used. `hands.ts` decides it from what was touched last and puts
  the class `fingers` on the page, which is what the styles follow: not the size of the screen, because there are tablets with a mouse and computers with a touch screen.
  Browsers only click for the first finger, so during a match every button answers to its own pointer.
- `src/back.ts` keeps a few more pages in the history while something is open, so that the way back of a phone closes that instead of leaving the game. Chrome skips the ones added without a touch since the last time that somebody went back. It does what Escape does, so whatever can be
  put away has to answer to Escape.
- `public/manifest.webmanifest` is what makes the game something to install. Chrome and those made from it ask for nothing else, not even a service worker, and give the page a button of their own. Where there is none,
  `install/ways.ts` works out from the name of the browser what can be done there, and its test has an example of each. Browsers change their menus: look at the steps now and then.
- On an iPhone or an iPad the installed game keeps its own things, apart from Safari. Only cookies are copied when it is added, since iOS 17.2, so an account goes along and what a guest has does not. The guide says so.
- The pages at `/legal` are the exception: they need the settings of the server and no JavaScript, so the server writes them
  (`packages/server/src/legal`), texts included. The build of the client only gives them `src/legal.css`.
- The menu comes first, in a small script that must not import three.js, not even indirectly. The 3D world loads afterwards
  (`src/render/view.ts`), the bots behind the menu come out once it is prepared, and portraits load when a sheet asks for one
  (`src/render/studio.ts`).
- The page never stops for long. The island is built a few milliseconds per frame, and `Actors.rehearse` lets the browser write one shader
  per frame before anything moves. A new kind of material needs its sample there, or its first appearance will stop a match.
- Quality only changes the resolution and the size of the shadow map, never colours or light (`src/render/quality.ts`). By default it follows
  the time frames take: down within seconds, up seldom. The camera looks down and never sees far, so there is no distance to shorten.
- The build leaves a Brotli and a gzip copy next to each text file (`packages/client/compress.ts`), and the server sends the smallest one the
  browser takes, so compressing never competes with the matches. Without those copies it sends the originals. `index.html` is the exception: a
  preview of the link needs the whole address of its picture (`og:image`), so the server writes there the one it was asked by and sends it as it is.
- `npm run build && npx tsx tools/clientperf/measure.ts` measures all this in an installed Chrome: loading, freezes, frame times and draw calls. `--touch --size 844x390`
  does it as a phone, with two thumbs on the screen.

### The plot

`packages/shared/src/plot.ts` has the rules, and the page and the server run the same ones.

- `store.ts` keeps what one sees. What one does shows at once and is sent one thing after another, with the price that the page has worked out. If something is refused or there is no answer, everything goes back to what the server says.
  It also keeps how far the clock of the server is, because what comes back depends on the time, and refuses by itself what is no longer at the price that was shown.
  `trial.ts` stands in for the server in the memory of the page, for guests and for the demo.
- `undo.ts` says what undoing would do, for the button. `notes.ts` is what the browser remembers of the plot, in the same place as the options: whether it has explained what servers are for and, without an account, what the trial plot is, whether the suggestions are folded, whether they know that the view turns, and the week in which it saw each thing of the shelf for the first time.
- `door.ts` is what the rest of the page knows: whether the plot is behind the menu, whether somebody is in it and when it has to go. It is small and comes with the menu. The rest is its own script, asked for once the island is ready, so
  the first load does not wait for it. The plot is built a few milliseconds per frame.
- `world.ts` draws with the renderer of the match. Whatever stands still is joined into one geometry per material each time that something changes, so 160 things take as many draw calls as 20. Lights blink because their
  material does, in three groups. When a match starts it is all disposed of.
- `camera.ts`, `clock.ts`, `layout.ts`, `place.ts`, `goals.ts` and `walk.ts` are plain numbers, and are tested without a picture. `page.ts` is the only one that touches the page. Its
  styles stay loaded during a match, so its classes need names that nothing else has.
- `house.ts` also shows what its owner has in the inventory, and `rackOf` is where pressing on it opens the armoury of the menu. The houses of the city are drawn without any of it, because the server does not say it.
- `things.ts`, `garden.ts` and `house.ts` are the models. A new thing needs its line in `THINGS`, its shape, and its name in both languages. It also needs a simple shape in `src/city/far.ts` or `far-garden.ts`, or it goes to the city as it is.
  What moves, such as the swing or the ducks, is apart: one mesh for all that are alike, with a place for each one (`GARDEN_MOVING`).

### The city on the page

`src/city` is a script of its own, asked for when somebody goes there. It uses the camera, the models and the walkers of the plot, and `door.ts` opens and closes it.

- `people.ts` says who is in each seat: the people that the server names, one's own plot as the page has it, and a bot everywhere else. For guests, and for whoever has no seat, `pretend` makes up a city with bots only.
  Guests never ask the server for one, and nobody gets a seat without pressing on it.
- `lodging.ts` keeps where they live and whether they are seen, and only what the server has said. When an answer is lost nobody knows whether the thing was done, so it asks again before the page says anything, and until then it is not known.
- While somebody is there the page asks once a minute, and when it comes back into sight. `renew` in `world.ts` then changes only the houses that are not the same, and the camera stays where it is.
- `camera.ts` has one number for how close one is: 0 is the hill, 1 a street and more than 1 a house. Everything in between is a straight line towards what one looks at, so going down and coming up is a single movement.
- **Each house has two versions.** `far.ts` has the simple one, with the same colours and sizes, and `home.ts` joins either of them. Only the house in front and the two next to it have everything. Those are built while one is there, and six are kept at most.
- **There are no lamps.** `join.ts` works out what the lamps give to each corner, once, and leaves it in the fourth number of the colour. The materials of `skins.ts` add it when it is dark. The map of shadows is only drawn again when something that casts them changes.
- `world.ts` builds in steps of a few milliseconds, the street of whoever looks first, and writes one shader per frame before showing anything. The rest of the city comes up while one is already there.
- `monuments.ts` joins all that the city has built into one geometry, and its lights into another, so four take as many draw calls as one. The shapes are in `plot/monuments.ts`, because the small ones of the plots are the same. The camera goes there with one more number, `peak`. It is only built again when a stage ends.
- `land.ts` is the hill, the sea and what is on them, and `folk.ts` the bits, each in a single mesh.
- Measured with a processor 6 times slower, at 1280 × 720: 60 frames per second, 70 draw calls and 98,000 triangles for the hill, and about 45 and 120,000 for a street, below those of a match. With 13 plots full of everything there is in `garden.ts`, 77 and 134,000 for the hill and 49 and 163,000 for a street. With 13 of the fullest plots of the bots, 70 and 169,000, and 54 and 240,000. Four monuments add 7,000 triangles to the hill and no draw calls next to one that has just begun: as a phone of 390 × 844 with a processor 6 times slower, 60 frames per second with both. The longest stop is 0.1 s, on arriving. Leaving gives back all the memory of the graphics card.

## Without a server

`packages/client/showcase` is the page that shows the current state of the game, published after every change in `main` in the folder
`/demo/` of the [website on GitHub Pages](site.md#before-the-game-opens). It is the usual client with a stand-in for the network: a
`Room` with bots runs in the page, and `/api` has a few fixed answers. There are no accounts, ranking or other players, and nothing is saved. So `room.ts` must not need Node:
the build of the page fails if it does.

## Load

Measured with `npm run loadtest` on one fast core of a laptop (Ryzen AI 7 350, Node 22), in rooms of 40. A tick has 16.7 ms.

| Players | Time per tick | One core | Received per player | Gap between snapshots, p95 / p99 |
|---|---|---|---|---|
| 200 | 2.4 ms | 29% | 1.5 kB/s | 52 / 55 ms |
| 400 | 4.0 ms | 41% | 1.5 kB/s | 52 / 57 ms |
| 800 | 7.6 ms | 79% | 1.4 kB/s | 54 / 70 ms |
| 1,200 | 12.1 ms | 106% | 1.4 kB/s | 60 / 75 ms |
| 1,500 | 13.3 ms | 110% | 1.3 kB/s | 68 / 86 ms |

One core can go over 100% because the garbage collector and telemetry have threads of their own.

- **Since the island grew** from 300 × 210 m to 400 × 280 m, with more than twice as many bugs, that table has not been measured again. Side by side on a busy computer, with 160 players, a tick takes 3% longer than
  before. The simulation alone, with 40 bots, goes from 0.14 to 0.15 ms.
- **How many fit:** about 800 on a core like this one, which leaves room for busy moments. With 1,500 everybody still gets 20 snapshots
  per second, but unevenly and with nothing to spare. The cores of a small rented server are slower: measure yours before raising
  `MAX_ROOMS`.
- **Where the time goes:** a third is simulating, a little under a quarter is building the snapshots, a fifth is handing them to the
  network and a seventh is reading what players press.
- **Traffic:** a snapshot takes about 70 bytes. As JSON it took 900. Players send about 1.5 kB per second, still as JSON.
- Telemetry costs about 0.1 ms of work per second for each room of 40, too little to notice in those figures.

Run `npm run loadtest -- --local --players 200 --seconds 60` on a quiet computer. It starts a server in a separate process on a free
port on `127.0.0.1`, with the usual rooms of 40 and enough places for the simulated players. It ignores the host's server settings and
removes the temporary data when it finishes. Increase the players in steps and watch the gaps between snapshots and the time per tick.
Leave some room for busy moments.

After the players join, `--local` measures the server's average CPU use as a percentage of one core and the highest observed resident
memory in MiB. It samples RSS at the start, every second and at the end, so short peaks can be missed. With `--json` these are
`server.cpuPercent` and `server.peakRssMiB`. The tool builds the current server and its workers in a temporary directory before the
test. The figures exclude the build and the simulated players. Those players compete with the server for CPU, so check the tool's
own load before drawing conclusions about how many players fit.

To measure an existing server, start it with `MAX_PER_ADDRESS=1000` and run `npm run loadtest -- --players 200 --seconds 60`.
Use `--url` for another address. It only accepts servers on the same computer unless you say the server is yours.
Both modes report how evenly snapshots arrive and how much they weigh, and fail when a limit is exceeded. `--help` lists the options.

## Versions

`VERSION`, such as `0.1.0` and without a `v`, is a variable of the build and not of the server: client, server, demo and website write it into what they make, and without it they say `dev`. `packages/shared/src/version.ts` reads it.

- **Below 1.0.0, and in `dev`, the game is an alpha** (`isAlpha`). The menu, the form to create an account, the terms and the landing page say so because they ask there, so at 1.0.0 all of it goes with nothing else to change but the date of the legal pages.
- **The menu shows the version of the page,** not the one of the server, and opens what has changed (`ui/news.ts`). Those texts are `news` in the translation files, so they come with the page and nothing is asked of GitHub. A page that is older than the server is told to load again by `PROTOCOL`, which
  only changes when they would not understand each other. Most pages have loaded again [before that](#another-version).

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Port for HTTP and WebSocket |
| `DATA_DIR` | `./data` | Where the database lives |
| `SERVER_NAME` | `Bitlets` | Shown in the menu, under the title, unless it is `Bitlets`. 40 letters at most |
| `ROOM_SIZE` | `40` | Bits per room, bots included |
| `MAX_ROOMS` | `8` | Rooms open at once. A quarter of them, at least one, is kept for King of the island: neither private matches nor eliminations can take it |
| `ALLOW_PRIVATE_ROOMS` | `true` | Whether players can create matches |
| `ALLOW_SIGNUP` | `true` | Whether new accounts can be created |
| `SUGGESTIONS` | `false` | Whether the menu has a form where players [suggest improvements](#suggestions). Off by default, because ideas about the game are of little use to someone who only hosts it |
| `TRUST_PROXY` | `false` | Read the client address, host and protocol from the `X-Forwarded-*` headers. Turn it on behind a proxy, and only then |
| `MAX_PER_ADDRESS` | `12` | Connections allowed from one address |
| `SIGNUPS_PER_HOUR` | `5` | New accounts allowed from one address |
| `SECRET_KEY` | made on first start | At least 32 random characters that seal two-step verification, such as the output of `openssl rand -base64 32`. To move from the file to the variable, use what `secret.key` contains |
| `INACTIVE_ACCOUNT_DAYS` | `730` | Days without use after which an account is deleted, from 90 to 730. [What happens when you shorten it](#how-long-things-are-kept) |
| `TELEMETRY_DAYS` | `730` | Days that the match counters are kept, from 30 to 730 |
| `OPERATOR_NAME`, `OPERATOR_CONTACT` | none | Who is responsible for the server and how to reach them, in 200 characters each. Without them the server warns when it starts, unless nobody can sign up |
| `OPERATOR_DETAILS` | not said | Anything else the law asks of them, such as a tax number and an address |
| `HOSTING_PROVIDER`, `SERVER_COUNTRY` | not said | Who rents out the machine, and its country in two letters |
| `NETWORK_PROVIDER` | none | The company that the connections pass through before they get to the server, such as `Cloudflare`. The privacy page [names it](privacy.md#a-company-in-front-of-the-server) |
| `BACKUP_DAYS` | not said, `14` in the container | Days that each copy of the accounts is kept, up to 3,650. [The daily copy](self-hosting.md#back-up) deletes the older ones. `0` means that there are none |
| `LOG_DAYS` | not said | Days that logs with addresses are kept. `0` means that there are none |
| `MINIMUM_AGE` | `14` | Age to create an account without a parent's permission |
| `NOTICE_EN`, `NOTICE_ES` | none | One line for the menu, in 200 characters, such as the day of an update. With only one of them, everybody reads that one. Whoever puts it away does not see it again until the text is another |
| `SOURCE_URL` | this repository | Link to the source code. If you change the game, point it to your version: the licence asks for it |
| `GUIDE_URL` | none | Website with the guide of the game, such as `https://bitlets.io`. The menu links to `/guide/` there, or to `/es/guide/` in Spanish |

From `INACTIVE_ACCOUNT_DAYS` to `MINIMUM_AGE` they are also what the pages at `/legal` say, and so is `SUGGESTIONS`. [Privacy](privacy.md) explains each one.

`GET /healthz` answers `200` with the version, the number of rooms and players, and the seconds until an [update](#another-version), if there is one. The process saves and exits on `SIGTERM`, and on `SIGUSR2` it ends the matches in a minute.
