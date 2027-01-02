# Match telemetry

We record what is needed to balance the game, not what each person did.

## Principles

- **Counters, not recordings.** The room adds to counters in memory as things happen. Every 30 seconds, and at midnight, they are written in one
  transaction from a separate worker thread, so a slow disk never delays a match.
- **No personal data.** No names, account ids or addresses. How many people there were, but [never who](#counting-people).
- **People and bots apart.** Bots would drown out how people really play.
- **Public rooms only.**
- **Not for ever.** Days older than `TELEMETRY_DAYS`, two years unless the host chooses less, are deleted once a day.

## Tables

All rows are grouped by `day` (UTC) and `version` (the balance version). In `t_haul`, `t_visit` and `t_round` the day is the Monday of the week: they say how people take to the game, and with few of them the total of one day would nearly say who. In `bot` and `victim_bot`, 0 is a person and 1 a bot.

| Table | Key | Values |
|---|---|---|
| `t_weapon` | `weapon`, `bot` | `seconds` held, `shots`, `hits`, `damage` and `kills` made with it, `deaths` while holding it, and `people`, how many different ones held it. A blow without bullets is a hit but not a shot |
| `t_duel` | `weapon`, `victim` (the weapon of whoever was deleted), `bot`, `victim_bot` | `kills` |
| `t_ability` | `ability`, `bot` | `uses`, `kills` within 3 s of using it. The ones that last longer, like the helper, delete more than that |
| `t_zone` | `zone`, `bot` | `seconds`, `kills`, `deaths` |
| `t_heat` | `x`, `y` (10 m cells), `bot` | `seconds`, `deaths` |
| `t_buy` | `item`, `bot` | `count`, `tokens` |
| `t_flow` | `source`, `bot` | `tokens` |
| `t_life` | `brought` (tokens and what the things from the inventory would sell for), `ending` (`deleted`, `uploaded`, `left`, or `stopped` if the match ended first), `bot` | `count`, `seconds`, `kills`, `tokens` |
| `t_haul` | `won` (tokens won in that life and carried at the end, as the least of its step: 0, 100 and then those of the bonus), `ending`, `bot` | `count` |
| `t_round` | `place` in an elimination, as the last one of its step (1, 2, 3, 5, 12 or 100, and 0 for whoever left before the end), `bot` | `count`, `seconds`, `kills`, `tokens` that went home without the prize, `prize` |
| `t_visit` | `life` (which one of the visit it was, and 4 for that one and all the later ones), `uploaded` (1 if one before had got something out), `ending` | `count`. Only of people |

Eliminations count in every table but `t_zone` and `t_heat`: the edge pushes everybody to the same place, so they say nothing about the island.

### Counting people

A few good players who love a weapon look just like a strong weapon. How many different people held it is what tells them apart, so it is
counted for each day and weapon. To count them the server has to know them for a while (`packages/server/src/telemetry/people.ts`):

- **An account is one person all day.** Its number stays in memory with the weapons it has held.
- **A guest is a new person each time they come in.** Nothing of theirs lasts, and an address or a name would be more than we want to know. The
  mark is on their bit and goes with it.
- **Only in memory, and only until midnight (UTC).** The number of an account goes before if the account is deleted. Neither the writer nor the
  log ever get anything but the count.
- **Fewer than five is written as 0.** "One person used the raygun on 3 January", next to the last use of each account, could say who.

So `people` is not exact:

| | Counts as | |
|---|---|---|
| A guest who leaves and comes back, or reloads the page | One each time | Too many |
| A guest who then creates an account, or someone with two accounts | Two | Too many |
| Several people with one account | One | Too few |
| Everybody, when the server restarts during the day | The most that one run has counted. Adding the runs up would count again whoever was in both | Too few |
| Someone who picks a weapon up for a second | One, like someone who uses it all day | |

**The people of different days cannot be added up,** because they may be the same. Of a month, all that is known is that there were at least as
many as on its best day.

### Whether they stay and come back

- **A visit is a connection.** How many lives it has had, and whether it has uploaded, is next to the bit, only in memory, and goes when it leaves. Whoever goes through the menu starts another visit, so people play again somewhat more than it says.
- **How many accounts come back is not counted: it is worked out** by the report, from when the accounts that there are were created and last used. Nothing else is kept for it. It looks at those created in the last 60 days and at least two days old, or eight for
  the ones that come back after a week, and gives no share with fewer than 20. Another day is another date (UTC) and at least eight hours later, so playing once past midnight is not coming back. Accounts that have been deleted are not there, and guests cannot be known.
- **Lives that were cut short say nothing:** when the server stops, `ending` is `stopped`, and the report leaves those out. When the host puts everybody back to zero, they are not even counted here.
- **What is left out on purpose:** the days and hours in which each account plays, what each one has done, where they play from or with what, and anything that would tell a guest who comes back.

### Where tokens come from and where they go

| `source` | What it is | Whose |
|---|---|---|
| `bug` | Dropped by bugs. What a miner has found counts when it drops, not before | Whoever deletes it |
| `entry` | Brought in | People: bots never do |
| `start` | What bots carry when a match opens | Bots |
| `sale` | Half the price of the weapon it has found, when a bot uploads | Bots |
| `machine` | Spent in machines and in the portable shop, which are not told apart | Whoever buys |
| `vanished` | The half that is lost with each deletion, and what nobody picks up | Whoever is deleted, or left it on the ground |
| `removed` | What goes with the bots that make room for people and with matches that end | Whoever carried it or left it on the ground |
| `upload` | Taken out of the island | Whoever uploads |
| `looks` | Spent in the shop of the menu | People |
| `plot` | Put into plots: houses, servers, stations and decoration | People |
| `plot_sale` | Given back by selling in a plot, or because a change of the rules took something away | People |
| `bench` | Spent on putting traits on weapons at the workbench. Buying it and improving it is in `plot` | People |
| `daily` | For the first upload of the day. The same as `bonus` in everything else | People |
| `tip` | Collected from the servers of a plot. They stopped giving tokens in balance version 30 | People |
| `armory` | Spent in the armoury. Half of it is what those things would sell for, and counts again as `gear` when they go to a match, so the report only takes the other half | People |
| `bonus` | Added to an upload for winning a lot in one life. It never touches the island, and `t_life` does not have it | People |
| `prize` | For the place in an elimination. The same as `bonus` in everything else | People |
| `refund` | Given back for the upgrades of the weapons that somebody uploads with. The same as `bonus` in everything else | People |
| `gear` | What the weapons, abilities, armour, bullets and consumables that they bring from the inventory would sell for. Nobody buys the last two, so they count as half of what they are worth, like the rest. Not what a challenge has given and is still protected, which never leaves the account | People |

The first four less the next four are the tokens on the island at that moment, exactly. What The Ransomware has taken is still on the island: it only counts as `removed` if the match ends with it. For people alone, or for bots, they are not: each pick
up what the others drop. A deleted bit drops 5 tokens even if it had none, and `vanished` is that much lower.

Nothing below `upload` touches the island, and neither do the things that a person uploads: they go to their inventory. `t_life` does count them, as what
they would sell for, in `brought` and in `tokens`. So `brought` has more values than the ones of the menu, and the report puts each life in the first of those that
covers it.

### Days from before

The server brings older databases up to date when it starts, and no day is lost. Until then people were not counted, so `people` is empty, and
`victim_bot` and the `bot` of `t_flow` are -1. The report leaves those days out of these figures and says until when. If it only has days
like that, it does not judge what people do.

## Questions it answers

- Is a weapon too strong? `kills / seconds` and `kills / deaths` in `t_weapon`, and who it beats in `t_duel`.
- Which parts of the island are empty? `t_zone` and `t_heat`.
- Are there too many tokens? `t_flow`, created against destroyed, and what people take home in `t_life`.
- Does bringing tokens in pay off too well? `t_life`.
- Do they stay with a good haul? `t_haul`.
- Do people play again, and do they get something out in their first lives? `t_visit`.
- Do they come back? The dates of the accounts.

## The balance report

`npm run report` answers them with the telemetry in `DATA_DIR`, and the last one with the accounts next to it. Each section starts with the answer, and the figures come after it. It only
reads, so it works while the server runs. Inside the container of a server there is no npm: use
`node packages/server/dist/reports/main.js`, with the same options.

| Option | Meaning |
|---|---|
| `--days 7` | Only the last 7 days with data. 30 by default |
| `--version 1` | Another version of the balance. By default the latest with data. Two versions are never added together |
| `--json` | Everything as JSON, with the time and the deletions of each square of the heat map |

### How it decides

Deletions come in streaks, because one good player or one busy match makes many: every four count as one, or more if the days disagree by
more than that. And for people **a figure never counts as more deletions than the different people behind it**, on the best day of the period.
Two weapons are only called different when the ranges that this gives, wide enough to hold the truth 99 times out of 100, do not touch, and one
is at least 25% above the other.

- **What is pointed out:** a weapon that beats another of the same price or dearer, in deletions per time held, deletions per time deleted or
  direct fights, unless it is clearly worse in another of the three. Also a dearer weapon that is surely no better in any of them.
- **What is not:** a dear weapon that beats a cheap one. It is meant to, and the design does not say by how much.
- An empty zone gets less than half the time that its size would give.

How many people go to each zone, upload or bring tokens is not counted. There it takes the people of the most used weapon, up to a hundred.

### How far to trust it

Tried on made-up people whose skill varies a lot, with weapons that are all equal. 4 times out of 5 they use their favourite one. This is how
often a report on a month points out some weapon without reason. Before, it took any figure as if a hundred people were behind it:

| Different people | 100 hours played | 300 hours | 1,000 hours |
|---|---|---|---|
| 10 | under 1%, before 10% | under 1%, before 22% | under 1%, before 30% |
| 30 | under 1%, before 3% | under 1%, before 4% | under 1%, before 12% |
| 100 or more | under 1% | under 1% | under 1%, before 1% |
| 10, all of them guests | under 1%, before 10% | under 1%, before 22% | 7%, before 30% |
| 30, whose skill varies even more | under 1%, before 15% | under 1%, before 25% | 3%, before 39% |

Guests count once for each visit. To play 1,000 hours in a month, those ten come in 4 or 5 times a day each.

**The price is that it finds much less.** What it takes now is not so much hours as different people on one same day, with each of the two weapons.
To find a weapon that is too strong about 8 times out of 10:

| It deletes | Different people with each, on the best day | With 100 people in a month | Before |
|---|---|---|---|
| 5 times as much as it should | 15 | 300 hours | 10 to 20 hours |
| 3 times as much | 30 | 700 hours | 30 to 50 hours |
| Twice as much | 60 | 2,000 to 3,000 hours | 150 to 500 hours |

With fewer people the report says how many it would take. More hours do not make up for them: ten regulars who play for a year are still
ten.

There are things that telemetry leaves out on purpose, and the report cannot make up for them:

- **Who plays.** Neither the people of different days nor those with different weapons can be put together. If everybody used both weapons,
  comparing each person with themselves would need far fewer.
- **How each weapon was obtained**, and what deleted those who held it. Most of those who
  have a raygun have already survived long enough to pay for it, and the rest brought it from their inventory.

What people do is mostly measured against bots. `Of people` says how many of the deletions were of people.

Bots help to find gross mistakes, but they are not small people. Those of all levels are added together. They aim equally well with everything and avoid whoever carries a better
weapon, so dear weapons look safer than they are.
