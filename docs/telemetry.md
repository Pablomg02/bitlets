# Match telemetry

We record what is needed to balance the game, not what each person did.

## Principles

- **Counters, not recordings.** The room adds to counters in memory as things happen. Every 30 seconds they are written in one
  transaction from a separate worker thread, so a slow disk never delays a match.
- **No personal data.** No names, account ids or addresses.
- **People and bots apart.** Bots would drown out how people really play.
- **Public rooms only.**
- **Not for ever.** Days older than `TELEMETRY_DAYS`, two years unless the host chooses less, are deleted once a day.

## Tables

All rows are grouped by `day` (UTC) and `version` (the balance version).

| Table | Key | Values |
|---|---|---|
| `t_weapon` | weapon, bot | `seconds` held, `shots`, `hits`, `damage` and `kills` made with it, `deaths` while holding it. A blow without bullets is a hit but not a shot |
| `t_duel` | weapon, victim weapon, bot | `kills` |
| `t_ability` | ability, bot | `uses`, `kills` within 3 s of using it. The ones that last longer, like the helper, delete more than that |
| `t_zone` | zone, bot | `seconds`, `kills`, `deaths` |
| `t_heat` | cell x, cell y (10 m cells), bot | `seconds`, `deaths` |
| `t_buy` | item, bot | `count`, `tokens` |
| `t_flow` | source (`bug`, `entry`, `machine`, `vanished`, `upload`, `idle`, `gear`) | `tokens` |
| `t_life` | tokens brought in, ending (`deleted`, `uploaded`, `left`), bot | `count`, `seconds`, `kills`, `tokens` |

## Questions it answers

- Is a weapon too strong? `kills / seconds` and `kills / deaths` in `t_weapon`, and who it beats in `t_duel`.
- Which parts of the island are empty? `t_zone` and `t_heat`.
- Are there too many tokens? `t_flow`, created against destroyed, and what people take home in `t_life`.
- Does bringing tokens in pay off too well? `t_life`.

## The balance report

`npm run report` answers them with the telemetry in `DATA_DIR`. Each section starts with the answer, and the figures come after it. It only
reads, so it works while the server runs. Inside the container of a server there is no npm: use
`node packages/server/dist/reports/main.js`, with the same options.

| Option | Meaning |
|---|---|
| `--days 7` | Only the last 7 days with data. 30 by default |
| `--version 1` | Another version of the balance. By default the latest with data. Two versions are never added together |
| `--json` | Everything as JSON, with the time and the deletions of each square of the heat map |

### How it decides

Deletions come in streaks, because one good player or one busy match makes many: every four count as one, or more if the days disagree by
more than that, and for people a figure never counts as more than a hundred. Two weapons are only called different when the ranges that this
gives, wide enough to hold the truth 99 times out of 100, do not touch, and one is at least 25% above the other.

- **What is pointed out:** a weapon that beats another of the same price or dearer, in deletions per time held, deletions per time deleted or
  direct fights, unless it is clearly worse in another of the three. Also a dearer weapon that is surely no better in any of them.
- **What is not:** a dear weapon that beats a cheap one. It is meant to, and the design does not say by how much.
- An empty zone gets less than half the time that its size would give.

### How far to trust it

Tried on made-up people whose skill varies a lot, with weapons that are all equal. 4 times out of 5 they use their favourite one. This is how
often a report points out some weapon without reason:

| Different people | 100 hours played | 300 hours | 1,000 hours |
|---|---|---|---|
| 10 | 10% | 22% | 30% |
| 30 | 3% | 4% | 12% |
| 100 or more | under 1% | under 1% | 1% |

If people change weapons often it practically never happens, however few they are. The opposite, finding a weapon that is too strong, takes
this many hours of people playing, added up, to work about 8 times out of 10, at 3.5 deletions per 10 minutes each:

| It deletes | Knife or pistol | From a machine |
|---|---|---|
| 3 times as much as it should | 30 | 50 |
| Twice as much | 150 | 200 to 500, more the rarer it is |

There are things that telemetry leaves out on purpose, and the report cannot make up for them:

- **Who plays, and how many they are.** A weapon loved by a few good players looks strong. More hours do not fix it, only more people.
- **Whether the victim was a person.** What people do is mostly measured against bots.
- **Whose tokens they are**, in `t_flow`. The accounts of people come from `t_life`, `entry`, `gear` and `idle`, which bots never touch.
- **Two small sources of tokens:** what bots carry when a room opens, and the weapon and the ability that are uploaded, which count as what they would
  sell for. That is why a little more leaves the island than enters it.
- **Stored weapons and abilities,** which count for the same when they are brought into a match: `brought` in `t_life` is the tokens plus that value, so there are more
  values than the ones of the menu. In `t_flow` they are apart, as `gear`, because it says nothing about where they end.
- **How each weapon was obtained**, and what deleted those who held it. Most of those who have a raygun have already survived long enough to pay for it, and the rest brought it from their inventory.

Bots help to find gross mistakes, but they are not small people. Those of all levels are added together. They aim equally well with everything and avoid whoever carries a better
weapon, so dear weapons look safer than they are.
