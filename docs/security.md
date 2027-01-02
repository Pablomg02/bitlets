# Security

How this server protects accounts and matches, what whoever runs it has to do, and what it does not do. To report a hole, see
[SECURITY.md](../SECURITY.md). How each thing works inside is in [Architecture](architecture.md#accounts).

## What you have to do

If you follow [Run your own server](self-hosting.md) or [A server behind a Cloudflare Tunnel](cloudflare-tunnel.md), all of this is already done except the last two.

- **Put it behind HTTPS.** Without it anyone on the way can read passwords and cookies. From the first visit over HTTPS, browsers refuse to open that domain without it
  for a year. Its subdomains are left alone.
- **`TRUST_PROXY=true` with a proxy in front, and only then.** With it, the server believes what the headers say about who is asking. Without a proxy anyone could write
  them, and would have no limits. If the server is behind a proxy, nobody should be able to reach it in any other way: with a [tunnel](cloudflare-tunnel.md#the-firewall), its port is only open on `127.0.0.1`, and there is a firewall for the rest of the
  programs of that computer. What a visitor writes in `X-Forwarded-For` does not count, because only the last address does, which is the one the proxy adds.
- **Make the proxy say `X-Forwarded-Proto: https`.** The strict cookie and the header that asks for HTTPS depend on it. The
  [list](self-hosting.md#use-another-proxy) has the rest of what it has to send.
- **Listen to the log.** It says when players cannot be [told apart](cloudflare-tunnel.md#check-that-players-are-told-apart), and never who they are.
- **Keep the key apart from the backups**, as [The key](self-hosting.md#the-key) says.
- **Update often.** Security fixes only go to the latest version.
- **Close the computer.** Whoever gets into it, or into the backups, has everything the game knows. Nothing here can help with that.

## Accounts

| What | How |
|---|---|
| Passwords | At least 10 characters, neither common nor the name. Only a scrypt hash is kept |
| Second step | Optional: codes from an app, each good once, and ten backup codes. The secrets are encrypted with a key that is not in the database |
| Recovery | A code of 99 random bits, for whoever asks for it, shown once. It does not skip the second step |
| A stolen password | It is not enough to keep an account that had a recovery code: the one from before still works for a week after somebody replaces it |
| Sessions | A random cookie that scripts cannot read. It ends a day after its last use, or 60 days after signing in if they asked to stay. The database only has its hash. At most 50 for each account: then the least used is closed |
| Changes | A new password or a change in the second step closes every session. Anything that could take the account away asks for the password, and for a code if there is a second step |
| Names | Nobody can take one that looks like another: `EIvio`, with a capital i, is `Elvio`. Guests cannot use them either |

## Limits

For each address. An IPv6 /64 counts as one address. The /56 around it has four times as much and the /48 sixteen, because one person can have a whole one.

| What | How many |
|---|---|
| Wrong passwords for a name | 10 in 5 minutes |
| Passwords and codes of any kind | 40 in 5 minutes, and 4 at once. A /56 has 8 at once and a /48, 16 |
| Wrong codes from the app | 5 in a row for each account, from anywhere. Then a wait of 5 minutes, which doubles up to a day |
| New accounts | `SIGNUPS_PER_HOUR` |
| Requests to the API | 600 a minute |
| Connections to matches | `MAX_PER_ADDRESS`, and five times as many entries a minute |
| Bits in matches, those that wait for somebody who has lost the connection included | `MAX_PER_ADDRESS`. Coming back to one is never refused |
| Looking at the city | 60 a minute |
| Looking at one's league, or at the board of the firing range | 60 a minute |
| Rounds of the firing range | 10 started and 10 sent a minute. 12 wait for their turn to be played again, and the rest are told to come back |
| Private rooms, the waiting rooms of eliminations included | 2 open. Also 2 for a /56, and 4 for a /48 |

When too many passwords arrive at once, those who have asked for least go first. **Nobody can lock another player out by failing on purpose**, and so there is no limit for a name from all
addresses together: guessing from thousands of them is slowed down and not stopped. A good password or the second step do stop it.

## Matches

The server decides everything. A changed browser can only say which keys are pressed, where it aims and what it wants to buy or use.

- **Speed, walls, rate of fire, bullets, prices and damage** are worked out in the server. Sending more, or faster, does nothing.
- **What cannot be seen is not sent:** whoever is hidden, and whatever is over 1,500 units away. That is further than the screen shows, so a changed browser can see a little more around. The place of the
  five richest is for everybody, and so is where The Monolith is. Friends who play together always get each other's.
- **Aim cannot be checked.** A program that aims for somebody looks like somebody who aims well.
- **The firing range** is played in the browser. The server gives the seed, takes only what was pressed, and plays the round again to count the points. It has to arrive between 2 seconds early and 30 late, once, and for the last round that the account has started. A program can still aim for somebody, or
  slow the game down by those 30 seconds: that is why a record gives nothing but a place on a board.
- **What goes into a match leaves the account at that moment,** in one step with everything else, so there are never two of anything.
- **Messages** are 4 KB at most and 90 a second. Whoever sends many more, or does not read the answers, is cut.
- **Whoever is out of an elimination** is sent what the bit that they watch could see. They could tell somebody outside the game, as in any other.
- **People can agree to help each other** in a public match, or play with several accounts. The game does not try to find out.

## What a neighbour can find out

Somebody may want to follow one person. In a [city](design.md#the-city):

- **They only see their own city,** and cannot choose it or ask for another. With many new accounts they could end up in the right one, sooner on a small server. `SIGNUPS_PER_HOUR` slows that down.
- **They can notice changes.** If a plot changes while they look, its owner is there at that moment. If they look every day, they know on which days it changes. The number of each thing says in which order they were put.
- **A new name does not hide anybody:** the same plot is still in the same seat. Hiding does.
- **A best round on the board says that they have been here this week,** and not when. But somebody who looks often sees it change.
- **Whoever turns into a bot** has hidden, has deleted the account or has been away for about a month. The answers do not say which, but it can be worked out: a new person never gets the seat of whoever hides, so somebody who fills the city with new accounts learns which seats are really free.
- **The names on a [monument](design.md#the-monuments) say who has helped with it,** from the midnight after the first time. So they say that somebody has played since it began, and whoever looks every day knows which was the first day. Not how much, nor on which days after that: nobody is sent it.
- **What the hidden ones bring cannot be told from what bots bring.** The sum only moves at midnight, in hundredths, and how much the bots bring is drawn by the server and not told. In a city with two people, what one does not bring may be from the other or from the bots. Only somebody who brings about as much as all the bots together,
  day after day, makes a monument go faster than bots ever do, and then the rest know that there is somebody, and not who.
- **Nobody is there without asking for it.** Only a request that another site cannot make gives a seat. Whoever has none is not told about any city.

## What others in a league can find out

A [league](design.md#weekly-leagues) shows a name, a look, points and a place to the other 13 of the group. Nobody chooses the group or can ask for another.

- **Not when somebody plays.** What is won on the island, what is built and the first time in a week only show up at midnight (UTC).
- **On which days they played can be worked out.** Points go up evenly with the servers, and jump at midnight after a day with uploads. Somebody who looks every hour can also tell the two apart, and so about how big the plot is.
- **Hiding works at once,** and the answers do not say it: the seat has the same bot that would be there anyway. Somebody who sees a name turn into a bot knows that they have hidden or deleted the account. A new person never gets that seat.
- **That somebody hides in a full group can be found out.** New people go to the last group until it is full. So whoever has a second account in a later group of the same league knows that theirs was full, and that each bot left in it is somebody who hides, who came today or who has
  deleted the account. The answers do not say which of the three, nor who, but on the next day only the first and the last are left. With one account alone it cannot be known.

## Against the OWASP standard

Compared in December 2026 with the chapters on authentication (6), sessions (7) and authorization (8) of
[ASVS 5.0](https://github.com/OWASP/ASVS/tree/master/5.0/en). It meets the requirements of level 1 that apply, except where this says so. We checked it ourselves: it is not a certificate.

**What it does not meet, or meets in another way:**

| Requirement | What happens here |
|---|---|
| 6.2.4 and 6.2.12: compare with lists of common and leaked passwords | Common ones are recognised by their pattern, without a list of 3,000. Leaked ones are not checked: it would take a huge file or asking another company |
| 6.2.8: check the password exactly as typed | It is only put in one of the ways in which the same letters can be written (NFKC), so that it works on every keyboard |
| 6.3.3: a second step for everybody (level 2) | It is up to each player |
| 6.3.5 and 6.3.7: warn about strange sign-ins and changes (level 3) | There is no email to write to. Only a request to end the second step leaves a notice, inside the game |
| 6.3.8: not to tell whether a name exists (level 3) | Signing up says that a name is taken, and names are public in matches. Signing in and recovering do not tell |
| 6.5.2: slow hashes for backup codes | They have 74 random bits, and are hashed with a key that is not in the database |
| 6.5.5: codes from the app last 30 seconds | The one before and the one after are good too, for clocks that are not on time. None works twice |
| 7.2.4: a new cookie each time that somebody proves who they are | Not after changing the name or asking for new recovery or backup codes, which ask for the password and leave the session as it was. Signing in, recovering, a new password and a change of the second step do give another |
| 7.5.2: ask for the password to see and close sessions (level 2) | An open session is enough. Closing one can only leave a thief out |

**What does not apply:** sending codes by mail, phone or notification (6.6), because there are none. Certificates and security keys (6.7), other companies that say who somebody
is (6.8, 7.1.3, 7.6.1) and biometrics (6.5.7), because they are not used. Passwords given by somebody else (6.4.1) and default accounts (6.3.2), because there are none. Several customers
in one server (8.4.1), because each server is one. The web page for administrators (8.4.2), because the [tool for hosts](architecture.md#the-tool-for-hosts) only works from inside the computer.

**Who can do what** (8.1): anybody can read the settings of the server, the ranking and the legal pages, sign up, and play. An open session can read and change its own account and no other, except that it sees what its [neighbours](#what-a-neighbour-can-find-out) and the others of its [league](#what-others-in-a-league-can-find-out) show: the account always comes from
the cookie, never from what is asked. What it asks for by number, such as a session or a stored weapon, is looked for among its own things. Only whoever runs the computer can touch the accounts of others.
