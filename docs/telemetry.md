# Match telemetry

We record what is needed to balance the game, not what each person did.

## Principles

- **Counters, not recordings.** The room adds to counters in memory as things happen. Every 30 seconds they are written in one
  transaction from a separate worker thread, so a slow disk never delays a match.
- **No personal data.** No names, account ids or addresses.
- **People and bots apart.** Bots would drown out how people really play.
- **Public rooms only.**

## Tables

All rows are grouped by `day` (UTC) and `version` (the balance version).

| Table | Key | Values |
|---|---|---|
| `t_weapon` | weapon, bot | `seconds` held, `shots`, `hits`, `damage`, `kills`, `deaths` while holding it |
| `t_duel` | weapon, victim weapon, bot | `kills` |
| `t_ability` | ability, bot | `uses`, `kills` within 3 s of using it |
| `t_zone` | zone, bot | `seconds`, `kills`, `deaths` |
| `t_heat` | cell x, cell y (10 m cells), bot | `seconds`, `deaths` |
| `t_buy` | item, bot | `count`, `tokens` |
| `t_flow` | source (`bug`, `entry`, `machine`, `vanished`, `upload`, `idle`) | `tokens` |
| `t_life` | tokens brought in, ending (`deleted`, `uploaded`, `left`), bot | `count`, `seconds`, `kills`, `tokens` |

## Questions it answers

- Is a weapon too strong? `kills / seconds` and `kills / deaths` in `t_weapon`, and who it beats in `t_duel`.
- Which parts of the island are empty? `t_zone` and `t_heat`.
- Are there too many tokens? `t_flow`, created against destroyed.
- Does bringing tokens in pay off too well? `t_life`.
