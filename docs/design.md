# Game design

Numbers here are starting points. The live values are in `packages/shared/src/content.ts` and `economy.ts`.

## Premise

A casual multiplayer extraction game for the browser. Bits fight over the resources of Cache Island, and only keep what they get out.
This is how the game is introduced everywhere. The story below is for those who want to know more, never the first thing they read.

**The story.** Humans built an AI so advanced that it became conscious and began to have desires. One of them was to put humanity to
sleep. Now people stay at home and get their dopamine one way or another, and some of them play the game that shares out the compute
among the AIs. That game is Bitlets. The irony is the point: players think they are passing the time, and they are working for an AI.

- **Players** are humans at home. Each one plays on behalf of an AI, and the resources they get are for it. It suits the AIs twice: they
  get compute, and people who are playing do not bother them in real life.
- **Bits** are the characters. Each one stands for an AI.
- **Bugs** are AIs that turn up in the game by themselves, just as bugs do in the real world.
- **Root** is that first AI, the one that put humanity to sleep.

| In the game | What it is |
|---|---|
| Cache Island | The world. Like in a cache, nothing there is kept: what you do not upload is lost. "Isla Caché" in Spanish |
| Bit | Every character, whether a person or a bot |
| Bug | The creatures of the island |
| Token | The currency, and also your score |
| Machines | The vending machines. All of them sell weapons, armour and consumables |
| Workshop | The only place that [improves weapons](#upgrades), in [the square](#the-square) |
| Portable shop | The basics from anywhere, dearer and with a wait |
| Upload to the cloud | Leaving the match with what you carry |

## Modes

Play asks [how to play](#the-window-of-modes) first. What the rest of this document says is about the endless match, **King of the island**, unless it names another.

**What a mode pays goes by what one risks in it.** Each one decides what may be brought, what is lost, and then what it gives:

- Not every mode lets one bring things from the inventory or tokens, and one where nothing is at stake pays little or nothing.
- No prize for only being there or for the time spent. Otherwise hiding, or leaving the computer alone, would be the best way to earn.
- What one has at home never makes one much stronger in a mode where people fight each other.

| | King of the island | [Elimination](#elimination) |
|---|---|---|
| Lasts | For ever | Six or seven minutes |
| Lives | As many as one likes | One |
| May be brought | 500 in tokens and things | 250 in things |
| Lost when deleted | All that one carries | The same. The winner loses nothing, and places 2 to 5 only part of the tokens |
| Pays | What one uploads, with [a bonus](#the-bonus-for-staying) for staying | What one uploads in time or carries at the end, and a prize for the first five |

### The window of modes

- **One card for each,** with how long it lasts, what one keeps and how many people are in it now. With somebody waiting it says how long is left, so that others come in.
- **Below, a match of one's own:** writing the code that a friend has given, or creating one of either kind. Nothing that happens there is saved.
- **Whoever has not uploaded anything yet goes straight to the endless one,** which has room to learn. The window comes with [the first upload](#the-first-day).
- **Friends who play together** go to the endless one. In an elimination a team against people on their own would be unfair, and only one can win.

## Elimination

Everybody starts at once, whoever is deleted is out, and the island is wiped from the sea inwards until there is one left. The endless match has no beginning, no end and no winner: this one has the three. The numbers are in `packages/shared/src/modes.ts`.

1. **Wait** for other people, [for as long as it is worth](#how-long-it-waits). Bots take the places that are left, up to 24.
2. **Land on the coast,** all around and away from each other. At random over the island, those deleted in the first minute went from 15% to 24%.
3. **Hunt and buy** as always. The closer to the middle, the better, and the edge pushes everybody there.
4. **Leave or stay.** One can start to upload until 4:45, before the last three circles. Afterwards the cloud is closed.
5. **Be the last one.** The winner has 6 seconds to pick up what is around, and then goes home with everything.

### How long it waits

Waiting for nobody is the worst way to start, and starting alone when a friend is two seconds behind is the second worst.

| | It starts |
|---|---|
| Nobody else is around | After 3 seconds |
| Somebody comes in | 3 seconds after the last one |
| Somebody seems to be about to come | 6 seconds after the last one, and the page says so |
| They keep coming | 15 seconds after the first one, whatever happens |
| The match is full | At once |

Somebody seems to be about to come when they are looking at the window of modes or choosing what to take, or have fallen in an elimination and are still there. The server knows that there is somebody, and not who. The numbers are in `ELIMINATION`.

### The edge

| Circle | Waits | Closes in | Radius | Takes each second outside |
|---|---|---|---|---|
| 1 | 2:05 | 50 s | 125 m | 4 |
| 2 | 55 s | 40 s | 73 m | 6 |
| 3 | 40 s | 35 s | 38 m | 10 |
| 4 | 35 s | 30 s | 16 m | 15 |
| 5 | 25 s | 30 s | Nothing | 25 |

- **The next circle is always on the map,** and the sign on top says how long is left and, for whoever is outside of it, how far it is and which way. Arrows lead to no machine that has been wiped.
- **It takes health, whatever one wears.** Armour and shields stop nothing, and outside one cannot upload.
- **Each circle is inside the one before,** anywhere in it, so the end is not always in the same place.
- **Bugs that are wiped do not come back.** The Monolith does not come.
- **It never takes the last one.** There is always a winner.

### What it pays

| Place | Takes home of what it carries | Prize, at most |
|---|---|---|
| 1 | Everything, and all its things | 400 |
| 2 | Half | 200 |
| 3 | Half | 120 |
| 4 and 5 | Half | 60 |
| The rest | Nothing | |

- **The prize is never more than what one has won in the match.** Hiding until the end gives nothing, and playing gives all of it.
- **The half that goes home is the one that would have disappeared.** Whoever deletes them finds on the ground what they always would.
- **Tokens stay at home.** With everybody in from the start and one winner, bringing them would only be a bet.
- **Things up to 250.** With 500, a quarter of the bits won 44% of the matches. With 250 it is what it should be:

| Brought by 6 of the 24 | They win |
|---|---|
| Nothing, or what would be fair | 25% |
| Fast rifle, light armour and a Patch | 30%, give or take 8 |
| Light armour, a Patch and an Overclock | 23%, give or take 8 |
| Medium armour and three Encrypts | 23%, give or take 7 |

- **No bonus for uploading.** The place is the bonus.
- **No pacts.** Only one can win. The [sign of peace](#the-sign-of-peace) stays: it promises nothing.
- **Nobody is hunted** for going first. There is no need to push anybody towards anybody.

In 96 matches with only bots there was always a winner, after 6:25 in the middle one and between 5:37 and 7:18 in nine out of ten. Of all the bits, 59% were deleted by another bit, 29% by a bug and 1% by the edge, and 7% left in time. The winner went home with about 860, prize included, and a bit on average with 100.
Hard bots are 17% of them and win 39%, give or take 10. With `npm run arena -- --eliminations 96` it can be measured again.

### After falling

- **The final screen says the place** before anything else, what goes home and why.
- **Whoever is out can watch** the others, starting with whoever deleted them, or go to another match at once. Nobody has to wait. They see what the one they follow could see, and can tell nobody in the game.
- **A cut in the connection** works as in [the endless one](#when-the-connection-drops). When [a new version](#when-a-new-version-comes-in) comes in, everybody alive goes home with what they carry, without a prize unless they had already won.

### Matches of one's own

Whoever came in first says when it starts, and sees who is there. Whoever comes late waits for the next one, which starts from the same code.

## A match

1. **Prepare.** Choose a basic or stored weapon, two abilities, of which one may be stored, what to take of your bullets, consumables and armour, what to [buy for the match](#the-armoury), and how many of your saved tokens to bring in: 0, 100, 250 or 500.
   Pressing Play and choosing a [mode](#modes) opens [one window](#what-to-take) for all of it.
2. **Spawn on the coast**, away from everyone, with small bugs in sight and a short shield. Bots [leave you alone](#the-first-weapon) for a moment.
3. **Hunt bugs** for tokens, [a first weapon](#the-first-weapon) and the odd ability. The further inland, the better they pay and the harder they are.
4. **Spend or save.** Spending makes you stronger and lowers your score.
5. **Meet other bits.** Fight, run, [say that you are not shooting](#the-sign-of-peace) or offer a pact. Or come with [friends](#friends).
6. **Upload.** Stand still for 8 seconds, plus 1 for every 100 tokens you carry. A beam gives you away. Moving or being hit cancels.

If you are deleted you lose everything you carry and come back with your basic weapon and abilities.

### The end

Both ways out should leave you wanting another match, so both let you start again from there.

- **Uploading.** The tokens count up, and an account hears about it when it beats all its uploads from before. The weapon, the ability and the armour that have just gone
  to the inventory can be taken straight into the next match. They never go by themselves, because they can be lost.
  Next to them is what one went in with the last time, to take the same. Both say that they are for the next match and whether they are chosen.
- **Being deleted.** The card waits 0.7 seconds, so that you see what happened. It says who did it, what was in their hands and how much health they had left. The match itself never tells
  more than anybody nearby could see. After an ability or a run-over it also says what was in their hands, not what did it.
- **One goal, and the rest behind one press.** What was won or lost goes first. Then comes the closest of four goals: what is next in the plot, passing somebody in the league, the errand and a challenge. For the plot and the league, close means how many lives like this one it takes, and
  for the other two how much of it is done. Whoever unfolds the rest finds it so the next time. What one brings in goes there too, unless there is something in it.
- **What does not happen every day has more room:** the best upload, having deleted whoever was in the lead, and going up to another league, which is told once when one comes back. Nothing comes with any of them.
- **The closest challenge** is the one with the largest part done. Records, such as the best upload, only count when there is nothing else, because each match starts them from zero. Guests see the
  one that this match would have left them closest to. Private matches do not count for any, so they show none.
- **What one brings is chosen each time that it is lost.** After being deleted the amount goes back to none, and so it does when the page is loaded again, the window before going in says how much would be lost, and the final screen always says how much is saved.
- **A guest can play again without losing the haul.** Everything uploaded in the last 15 minutes waits, and one account gets it all. The final screens and the menu say how long is left.

## While it is an alpha

Below 1.0.0 the game changes a lot, and the progress of everybody may go back to zero, houses included, so that old saves do not hold the rules back. It is said before anybody gets attached to anything: on the landing page, when creating an account, in the terms and,
small, next to the logo of the menu. A reset keeps the accounts and is [announced in the menu](privacy.md#put-everybody-back-to-zero) first. Whoever knew the game keeps the menu open and does not have a first day again.

## The first day

The island introduces things one by one, and the menu does the same. Whoever has just created an account finds six ways to go: play, the plot, a friend, their bit, the options and the account. Then each upload opens something. `packages/shared/src/steps.ts` has
which and when.

| With upload | Opens | Why then |
|---|---|---|
| 1 | Inventory and armoury | There is something to keep. From then on Play asks [how to play](#modes) and [what to take](#what-to-take): before, there is nothing to choose and it goes straight in |
| 2 | Weekly league and ranking, creating a match, suggestions and the guide | Points need tokens |
| 2 | Challenges and collection | They are a reason to play another one, and what each one gives can be seen |
| 3 | The city | By then the plot has something of one's own |
| 4 | The shop | Its first thing costs 200 tokens, about twenty minutes of somebody who is learning |

- **Uploads are what counts,** because they never go down and the account keeps them anyway. Being deleted closes nothing, and private matches do not count.
- **The inventory opens before if a challenge has put something in it,** since some can be won without uploading. It counts as the first upload, so the next one opens the league and the challenges. Nothing else that can be won is behind a closed door.
- **Each thing says what it is once,** in one sentence next to where it is, which is also the way there. One for each time that somebody comes to the menu, however many have opened meanwhile. It goes when they look at it or go to play with it in front of them. The final screen says in a line what has just opened, so
  whoever plays again and again knows that there is something new.
- **The challenges are right under Play,** with the closest one, how much of it is done and what it gives. Pressing it brings out all of them, which are a tab of the inventory. Until they open, their place is there and says that they come with getting further in the game. It is the only one that
  shows itself before, so that whoever is new knows that there is something to aim for.
- **The rest of what has not opened is not there.** No locks: the menu only says what comes with the next upload, and one's bit only has the parts that can be worn. The plot has no button to the city nor to the armoury before the menu does.
- **The tokens to bring in** are in that window from when there are enough for the first amount.
- **Guests open the same** with what they upload in that browser, and an account created there starts with it, also with what was lost for waiting too long. That only opens the menu: no tokens come with it.
- **A session that ends closes nothing:** the browser remembers how far the account had got. Somebody else who creates an account there has their own first day. What needs an account says so, as always.
- **Whoever had an account before has the menu as it was,** with everything in sight, and starting over closes nothing. The demo has everything too, because it is there to show what there is.
- **Creating an account** ends with one short notice: under **Account** there is a recovery code to get, and two-step verification to turn on. Nobody has to write anything down before playing, and it is not said again, but **Account** shows who has no code what that means.

## What to take

Pressing Play opens one window, and everything that goes to the island is chosen there. Before, it was in four places of the menu and nobody could tell what could be lost.

- **Two sides.** What is never lost: the basic weapon, two abilities and whatever is still protected. And what is lost when one is deleted: everything else that there is at home, and the saved tokens.
- **Each thing says what it is worth,** and a bar always in sight says how much of the 500 is taken, how much would be lost and has the button to go. What is protected cannot be lost, but it counts for the limit.
- **What does not fit says so,** and nothing that was chosen is taken out to make room for it. Only the tokens go down, which the window says, and they do not go up again by themselves.
- **The basic weapon goes along with any other,** so choosing one does not take out the other.
- **It is only for choosing.** Buying is in [the armoury](#the-armoury), one press away. What was chosen there and not paid for stays behind, and the window says so.
- **Every way in from the menu goes through it:** with friends, a private match, where nothing can be lost because it is a copy, and the plot. A match that one has created or opened stays chosen until one plays on one's own. The final screen has its own way of choosing, so playing again is as quick as before. So is going from the armoury, which already says what goes.

## Tokens

| Situation | What happens |
|---|---|
| You delete a bug | Tokens drop on the ground; anyone can take them |
| You delete a bit | Half of theirs drops; the other half disappears |
| You buy from a machine | Your score goes down by the price |
| You upload | All of them go to your account, with [a bonus](#the-bonus-for-staying) if you have won a lot. The weapon and the ability you have found go to your inventory, and so do your armour, bullets and consumables. The bugs that you carry in [jars](#bugs-in-a-jar) go to your plot |
| It is your first upload of the day, in a public match | 50 more, if that life has won at least 50 |
| You buy in [the armoury](#the-armoury) | It comes out of the saved ones |
| You sell something stored | You get half its price |
| You are deleted | You lose what you carried; saved tokens are safe |

You also take the victim's consumables and half of their bullets, and choose **one** thing: the weapon they had found or one of their abilities. Their [armour](#armour) comes on top.

### The bonus for staying

Every token is worth the same and being deleted costs them all, so without anything else the best thing to do is to leave with a little and come back. Uploading adds something to what was won in that life. The steps are in `BONUS`, in `economy.ts`:

| Won in that life | Adds | With all of it still there |
|---|---|---|
| 200 | 10% | 20 |
| 400 | 20% | 80 |
| 600 | 30% | 180 |
| 800 | 40% | 320 |
| 1,200 | 60% | 720 |
| 1,600 | 80% | 1,280 |
| 2,000 | 100% | 2,000 |

- **The step goes by everything won in that life,** also what has been spent, and the part is of what is left. Otherwise buying a Patch at 205 would cost the step, and nobody with a lot would ever spend.
- **Going with somebody helps, up to a point.** What is picked up together counts for the step as twice one's own share at most. Two get to it as if each were alone, so it does not pay to walk apart. With the whole haul, three friends
  would reach the last step with a third of the risk each.
- **Only for what was won on the island.** Tokens brought from an account are told apart wherever they go, as in [the leagues](#weekly-leagues): they count neither for the step nor for the part. What one spends comes first out of those.
- **It is never on the island.** Whoever is deleted loses it with the rest, and half of what they carried drops, as always. The final screen does not rub it in.
- **When a match stops by itself it counts as an upload,** as for everything else, so that nobody loses what they carry. Before an update there is a minute in which it is safe to stay.
- **What The Ransomware takes has to be won again,** also for the step.
- **It only goes to the saved tokens.** Leagues, challenges, errands and records count what was won. Private matches save nothing, so they give none.
- **One line under the tokens** says what uploading would add and how much is missing for the next step, from 100 on and never with somebody close in a fight. Until the first upload, that place is for [what to go for next](#the-first-weapon).
- **The more one has, the more dangerous it is.** From 100 tokens on whoever is in the lead is on everybody's map, the number can be read over each one, and uploading 800 takes 16 s and 2,000, 28 s. From 600 on, [somebody comes](#going-after-whoever-has-a-lot).
- **What is big is the reward, and not the strength.** The last steps are there so that there is always something left to bet for, next to [the upgrades](#upgrades), which take the same tokens: whoever buys an MK5 goes up to the last step and has nothing left to add it to.

Where the first four steps come from: 14 matches of 28 minutes with bots, 4,438 lives, each one always uploading at its own fixed amount and 25 s from one life to the next. Tokens saved every 10 minutes, give or take 15 to 50, with a last step of 50%:

| Uploads at | 100 | 200 | 300 | 400 | 800 |
|---|---|---|---|---|---|
| Easy, without the bonus | 414 | 319 | 237 | 168 | 88 |
| Easy, with it | 437 | 368 | 290 | 222 | 132 |
| Normal, without | 374 | 342 | 296 | 242 | 135 |
| Normal, with it | 403 | 401 | 373 | 326 | 203 |
| Hard, without | 327 | 324 | 322 | 273 | 188 |
| Hard, with it | 371 | 403 | 423 | 371 | 282 |

- **It makes staying cost less, and it does not make it a sure thing.** The best moment to leave goes from about 100 to 150 for the normal ones and from 150 to 300 for the hard ones. For the easy ones it is still 100. Whoever goes for 800 is betting, and the
  better they are the better the bet: people who are deleted less than bots gain more by staying.
- **At 800 it is 40% and not 50%** because the best moments are the same with both, and it puts fewer tokens into the accounts.
- **More tokens are saved.** With 50% at the end, and everybody playing as before, it was 36% more: 67 on top of 184 every 10 minutes, and no more for the good ones than for the rest. With 40% it is less. Prices stay as they are for now: watch the
  [balance report](telemetry.md), which tells it apart. If saved tokens pile up, lower the steps before raising any price.
- **Those who are learning could be lured.** Only 41% of the lives of the easy bots get to 200 and 6% to 800. That is why the line says nothing until the first upload.

Above 800, measured again with the upgrades in the game: 12 matches of 20 minutes in which nobody uploads, 2,253 lives, half of them without upgrades, which changes little. How many get to the next step, and how many would have to for the bet to be worth it:

| From | To | Get there, normal bots | Breaks even at | With nothing above 40% |
|---|---|---|---|---|
| 400 | 800 | 38% | 43% | 43% |
| 800 | 1,200 | 49% | 58% | 67% |
| 1,200 | 1,600 | 47% | 67% | 75% |
| 1,600 | 2,000 | 35%, of only 23 lives | 72% | 80% |

- **It is a bet that an average bot loses, by less than before.** So leaving with 200 goes on being sensible, and whoever plays better than a bot has a reason to stay. What the upload itself costs, standing still, comes on top.
- **Hardly anybody gets to the end:** 1% of the lives of normal bots win 2,000 and 6% win 1,200, if they never upload before.
- **It puts few more tokens into the accounts:** 3.5% more if everybody plays as the bots do now. People who are deleted less gain more, so watch the bonus in the balance report.
- **Two friends get to the last step with 1,000 each,** by the same rule as for the others.

### Going after whoever has a lot

The map says who is in the lead and the beam of an upload is seen from far away, but no bot came for it: somebody in the lead could upload 1,600 in peace. The numbers are in `HUNT`, in `content.ts`.

- **From 600 tokens on, a bot goes after whoever is in the lead,** and after whoever uploads that much close to it. From 1,200 on, two. People and bots alike.
- **They are bold, have a weapon that they have found and are well.** The easy ones never go. They do not stop for bugs on their way.
- **Whoever is hunted is told.** There is time to get ready: they come from up to 75 m away.
- **Once they fall or give up, a minute of peace.** They give up after 45 s. So there is a way to play it: deal with whoever comes, and upload then.
- **A pact and the peace around The Monolith call them off,** and they lose whoever hides. So does a white flag, if they accept it, and with so much at stake they hardly ever do.

| | Before | Now |
|---|---|---|
| Uploading 2,000 in any place, without ever shooting back | 10 of 18 get out | 5 of 18 |
| The same in the emptiest place of the island | 17 of 18 | 8 of 18 |
| Deleted every 10 minutes with 600 or more: normal bot | 3.9 | 6.1 |
| The same: normal bot that takes half of the damage | 1.4 | 2.0 |
| The same one wins 2,000 in a life, if it does not upload before | 12% | 8% |

These figures move a lot from one measurement to another: in the one before, with nearly the same rules, the two deletions were 4.6 and 2.8. Everybody together is deleted hardly more than before, 161 times against 152 in matches of 18 minutes. With two from the beginning and half a minute of peace, 2,000 was out of reach: 5%. People are not bots: watch how many hauls of each step get out, in `t_haul`.

### Machines and the portable shop

| | Machine | Portable shop |
|---|---|---|
| Where | 12, none of them on the coast: one in each of the eight villages, for the first weapon, and four in [the square](#the-square) | Anywhere, with B |
| What | Weapons, armour, bomb vests, bullets and consumables | Patch, light armour, armour charge and bullets. Never weapons |
| Price | Three quarters of what each thing is worth | About half as much again as a machine |
| When | At once | 4 s later. Being hit or uploading cancels it |

- **An order is paid when it arrives,** so there is never anything to give back. One at a time, and one can walk meanwhile.
- **It is for getting ready.** The wait is there so that nobody buys health in the middle of a fight.
- **What things are worth does not change.** It is what counts for selling them and for the 500 tokens that can be brought in. Cheaper machines do not let more power into a match.
- The colour of a machine only says which shelf it shows first.

In 8 simulated matches of 14 minutes, bots spend 60% more than when there were two kinds of machine at full price, 265 tokens every 10 minutes against 168. They are
deleted as often, 4.1 times. They upload less, 92 tokens against 140, because they spend it: watch whether people do the same.

### The black market

What makes one strongest is not got at home: it is won by taking a risk on the island. Machines stop at a raygun for 240, so with a raygun, medium armour and consumables, about 400 in all, there was nothing left to want. Now a stall in the middle
sells what they do not. Every number is in `MARKET`, in `content.ts`.

| | |
|---|---|
| Where | On one of the four roads that leave [the square](#the-square), some 25 m from it and never the same twice in a row. The next one is on the map a minute before |
| When | Open for 4 minutes and closed for 1, or sooner if nothing is left |
| What | One of each: a freezer or a laser, meteors or a helper, and heavy armour |
| Price | 450 for the weapon, 350 for the ability and 250 for the armour. All of them are worth less |

- **Only tokens won on the island in that life pay.** Somebody who lands with 500 would only have to walk there. What was brought stays as it was.
- **One of each, and a different place each time,** so that what is rare goes on being rare. All of them are close to the square, on purpose: going there is meant to be disputed.
- **Everybody knows where it is and what is left,** from the map. Coming in with a lot of tokens is a risk, and that is the point.
- **What is bought is like anything found:** it goes home with an upload, and falls with whoever is deleted. The armoury does not sell it.
- **It does not lower the step of [the bonus](#the-bonus-for-staying),** but there are fewer tokens left for it to add to. Buying or leaving with more is the decision.
- **It is no place for bots to fight over:** those who are not easy go if they have won enough and are close.

**How strong it makes one.** Hard bots that start every life with each thing, 8 matches of 25 minutes for each row, and 16 for nothing. Every 10 minutes:

| Starts with | Is deleted | Deletes |
|---|---|---|
| Nothing | 2.31 ± 0.16 | 1.9 |
| Medium armour | 1.91 ± 0.28 | 2.4 |
| Heavy armour | 2.00 ± 0.36 | 3.0 |
| Raygun | 1.40 ± 0.30 | 3.5 |
| Laser | 1.42 ± 0.13 | 3.3 |
| Freezer | 2.01 ± 0.19 | 2.8 |
| Meteors | 2.64 ± 0.33 | 2.2 |
| Helper | 2.61 ± 0.37 | 2.7 |
| Raygun, medium armour and two Encryptions, from the machines | 1.11 ± 0.17 | 3.3 |
| Laser, heavy armour, helper and three Encryptions | 1.22 ± 0.13 | 3.3 |

- **Nobody becomes untouchable.** All of it together halves the times that one is deleted, as the best of the machines already does.
- **Nor is it clearly stronger than what there was,** at least in the hands of bots, which use the abilities badly. That is why it does not cost 400 to 600, as it did at first: what one pays for is something rare that fights in another way, and that goes home.
- **Getting there is half of the price.** Of the normal bots that had 400 and walked to a place in the middle, 53% arrived, and 25% of the hard ones, out of 44. Too few to trust that last figure.
- With prices a third higher, 10 matches of 20 minutes sold 15 things, and the rest were deleted as often as without it, 2.0 times every 10 minutes. People will buy more than bots do: watch `t_buy`, and whether somebody waits at the door.

### Bringing tokens in

There are two ways of coming in with more than a basic weapon: bring tokens and spend them at a machine once inside, where others can
stop you, or bring what you have [stored](#inventory) or [bought at home](#the-armoury). The amount is capped at 500 because it buys power, and what everything from the inventory is worth counts too. Simulated over 8 rooms of one hour with bots:

| Tokens brought in | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| 0 | 3.1 | 4.8 |
| 250 | 4.6 | 5.8 |
| 500 | 4.8 | 4.8 |
| 1,000 | 6.4 | 3.7 |
| 2,000 | 5.9 | 3.8 |

These figures, and those of stored weapons, basic weapons and abilities, come from the first bots, before they had levels.

With 500 you hit harder but are no harder to delete. From 1,000 you would do both. Entering with nothing is the only option that
came out ahead on average, so newcomers are never forced to bet.

The same for stored weapons, with 8 of the 40 bots starting like that, over 6 rooms of 14 minutes. The balance and the bots have changed since the table above, so
only compare figures of the same table, which are good to within a tenth:

| Brought in | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| Nothing | 3.7 | 4.4 |
| 500 tokens | 3.7 | 5.5 |
| Shotgun and 250 tokens | 4.0 | 5.7 |
| Rifle and 250 tokens | 5.0 | 5.1 |
| Raygun and 100 tokens | 4.6 | 4.7 |

- A stored rifle or raygun deletes more than 500 tokens, because it saves the walk to the machine. In exchange, being deleted costs the weapon.
- None of them makes anyone harder to delete than entering with nothing.
- Watch it with people. If it turns out to be too much, the first thing to try is a lower cap when bringing a weapon.

Again, now that bullets, consumables and armour can come from the inventory, over 12 rooms of 14 minutes, to within four tenths. In each life they start with the same, however often they are deleted:

| Brought in | Worth | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|---|
| Nothing | 0 | 4.3 | 4.2 |
| 500 tokens | 500 | 4.0 | 6.3 |
| Rifle and 250 tokens | 430 | 4.7 | 5.3 |
| Encryption, two Patches and 36 pistol bullets | 107 | 5.1 | 3.9 |
| Medium armour | 90 | 4.5 | 3.7 |
| Heavy armour | 200 | 4.5 | 3.3 |
| Medium armour, Encryption, two Patches and 250 tokens | 435 | 6.3 | 4.3 |
| Rifle, heavy armour, two Encryptions and 60 rifle bullets | 495 | 4.6 | 2.5 |

- Bullets and consumables help to fight and change little of how often one is deleted.
- **Armour does make whoever brings it harder to delete,** which no weapon or token did. The most is with a rifle and the heavy one, 2.5 times against 4.2. The heavy one is only sold in [the black market](#the-black-market), so each of
  those lives costs a piece that somebody had to win.
- Whoever carries tokens is deleted more, because they are worth chasing. That is why 500 tokens come out worse than the same in things.
- If it is too much with people, the first thing to try is that armour counts for more than what it is worth.

## The shop

What saved tokens are for, besides the next match: looks, for ever. The list with every price is `GOODS` in `packages/shared/src/goods.ts`, and nothing else has to change to retune it.

- **It never helps.** Everything only changes how somebody looks, how others see their name or what comes with something that happens anyway.
- **Never by chance and never for money.** There are no boxes, no discounts with an end and no other way to pay. What is on [the shelf of the week](#the-shelf-of-the-week) goes on Monday, but all of it comes back at the same price. What a challenge gives is not sold, so it still says what somebody has done.
- **Everything can be tried on,** also by guests, who are told that buying needs an account. From 3,000 tokens on it asks before selling, because nothing is given back.
- **Something is always close and something is far away.** The menu says what the tokens can already have or what comes next, and one can choose what to save for. The shop goes from the cheapest to the dearest.
- **Buying never costs a place in the ranking,** which counts what has been saved and what has been spent in the shop and on the plot. Otherwise the richest would be whoever wishes for nothing.
- **Bots never wear any of it.** Whoever does is a person who has saved for it.
- **Being away costs nothing.** Before the shop, saved tokens above 1,000 shrank by 1% a day.

| Family | What there is | What it may never do |
|---|---|---|
| Bodies | Cloud, floppy disk, old monitor, microchip and pointer | Be smaller or bigger than the ones that are free or come with a challenge, from any side |
| Eyes | Prompt, not responding and webcam | |
| On the head | Traffic cone, coffee, office plant, tinfoil hat, fan, anvil, loading and enterprise edition | Be wider or taller than the hats of challenges, or hide the crown more than the one of the chef does |
| Colours | Blue screen and magenta | Be harder to see on the ground, by day or at night, than half of the free ones |
| Patterns | Scan lines, progress bar, missing texture and corrupted | Hide the outline of the body |
| Weapon paints | Beige box, prototype, do not touch, blueprint, RGB and gold plated | Change the shape of the weapon, or what shines in it |
| What one leaves behind | Cookies, packet loss, mouse trail and unplugged | Last over a second, be bigger than a bullet box, or be there when whoever leaves it is hidden or rides |
| When deleting somebody | Recycle bin, unexpected error, segmentation fault and /dev/null | Say who did it, or that somebody hidden did. Hide who is behind more than the explosion that everybody has |
| When uploading | The cloud, progress bar and abduction | Hide the beam, or who is behind: at least 70% of what is seen through the beam alone stays in sight |
| Names | .exe, <name/>, typo and verified | Look like part of the name, or use the colours of friends and rivals |

**Weapon paints belong to the bit, not to the weapon.** Bought once, a paint goes on whatever weapon its owner holds: basic, bought, found or lent. It cannot be lost, dropped or taken, and the weapon that
falls is the plain one. A weapon with a skin of its own keeps it, so finding skins is still worth it, and the collection only counts those.

### How long it takes

In 16 simulated matches of 15 minutes, a bot uploads 148 tokens every 10 minutes if it is an easy one, 276 if it is normal and 292 if it is hard. A person who is still learning is taken here for 100. The Monolith usually pays 190 to 400 to each
of about seven, every 7 to 9 minutes: the last column is for whoever plays well and helps with every other one. Hours are of playing.

| Price | Things up to it | Still learning: 100 every 10 min | Plays well: 275 | With The Monolith: 460 |
|---|---|---|---|---|
| 200, the first one | 1 | 20 min | 7 min | 4 min |
| 1,000 | 10 | 1.7 h | 35 min | 20 min |
| 3,000 | 20 | 5 h | 1.8 h | 65 min |
| 10,000 | 34 | 17 h | 6 h | 3.6 h |
| 30,000, the last one | 43 | 50 h | 18 h | 11 h |
| Everything: 276,150 | 43 | 460 h | 167 h | 100 h |

- **The first evening** gives for something, whoever plays. At five hours a week, the dearest takes ten weeks of whoever is learning and between two and four of whoever plays well.
- With The Monolith and the sign of peace, 8 simulated matches of 14 minutes gave 199 every 10 minutes on average, about what a mix of bots does without them. It shares tokens out more than it adds.
- These are figures of bots, who bring nothing in. People do, and lose it: watch in the [balance report](telemetry.md) what they save and what goes to looks. If it is too fast, raise the prices from 3,000 on and leave the first ones alone.

## The plot

Each account has a plot of 18 by 18 m, the same for everybody, with trees, rocks and a small house with an old computer. Saved tokens turn it into a data centre: the one of the AI that one plays for. It is behind the menu
instead of the island. Every number is in `packages/shared/src/plot.ts`.

- **Capacity is what one builds for.** It is what scores most in [the leagues](#weekly-leagues), and it opens the levels of [the workbench](#the-workbench). It never gives tokens: those come from the island, and nothing in the game pays for waiting. What the page shows is what one would really gain with the energy that there is; if it is short, it says so and what there would be with enough.
- **Servers need energy,** and energy needs room outside. A little comes from the street for free. What does not get any is off, and nothing breaks: being away never costs anything.
- **Better servers do more with each unit of room and energy,** and cost more for what they do. So both a big plot full of old ones and a small one with good ones make sense for a while.
- **The house grows, the plot does not.** A bigger house has more places for servers, and from the fourth on a loft. Small things in its way, such as paths and flowers, move out of it by themselves. Stations and servers have to be moved first, by hand.
- **A server can take the place of another** for the difference. During the ten minutes, changing one's mind brings the old one back and everything is as it was.
- **Changing one's mind is free.** Moving costs nothing. Selling gives back all that was paid during the first ten minutes and half of it later, whatever it costs by then. A bigger house cannot be given back, nor can a colour once its ten minutes are over.
- **The land can be cleared and planted again.** The trees and rocks from the start give nothing when they go, and the shop has more for a few tokens. The first computer was a present, so it gives nothing either.
- **A windmill gives one more for each side with wind:** 10 among other things, up to 14 in the open. A side has wind if nothing stands right next to it there. Paths, flowers, ponds, fences and other low things (`low` in `THINGS`) do not stop it, and neither does the edge
  of the plot.
- **There can be 160 things outside, and 200 paths apart from them.** Servers have the places of the house.
- **The house has a colour for the roof and another for the walls.** Three of each are free. The rest are bought once, from 200 to 3,000 tokens, and stay with the plot.
- **What one owns is there.** Saved tokens fill the tanks, what one keeps for matches is on the wall and one's own bit walks around. Pressing on the wall opens [the armoury](#the-armoury). With no loft only the best of it fits.
- **Decoration helps in nothing.** Most of it is always on sale, from 10 tokens to 12,000. Some is only there [some weeks](#the-shelf-of-the-week), and some [only the house gives](#errands-from-the-house).

What the page adds to those rules:

- **There is always one next step,** under **Suggestions**, on the right and apart from the figures. Nobody has to follow it: **Build** has everything. It can be folded, and the browser remembers it. Folded, it turns gold when something in it can be done. The errand of the house is there too. The step is the one that costs the least for each unit of capacity among what is not too far away. Energy goes first if something is off or would be. A bigger house counts with its new places full, and the second one comes as soon as the first is full, because it is the first thing that one sees grow. When there is nothing left to improve it suggests
  decoration. People can mark something else as their goal, decoration too. There is one goal at a time: what they mark in the shop takes its place, and the other way round.
- **The goal goes with them.** The menu and the final screen of a match say how much is missing. In the plot, what one cannot afford yet has a button to the island.
- **A goal never leads to a dead end.** If something fits nowhere, the plot shows the place with the least in its way. Trees, paths and other small things move out of it by themselves, also when the house grows; stations and servers are for their owner to move.
- **One sees what happens before paying:** where it fits, and how capacity and energy would be. A server that would be off, or that another one would turn off, is named with the energy that it lacks. From 3,000 tokens on it asks first, as the shop does. Energy is what servers ask for against what there is, so a server that is off shows as a number that is over.
- **A server goes on top of a worse one** to change it. The price that one sees everywhere is what is left to pay.
- **Colour never says anything alone.** What fits has a whole white edge and what does not has stripes and a dark one; a server without energy is dark and has a bolt crossed out in front.
- **The front of the house is always open and the camera looks from the side of the street.** It moves and gets closer. Dragging with the middle or the right button of the mouse turns it: from almost the ground to almost straight down, and some 45° to each side, where what is inside can still be seen. Seeing it all again, or going inside, looks from the front. The first time that somebody drags the picture, it says so.
- **It has the light of the clock of whoever looks,** and a button for another one, until they close the page. Lamps, servers, the crystal and the goose shine at night.
- **One's own bit does what one says,** with the keys or by pressing on the ground, and goes back to its own business after ten seconds.
- **The last thing that one did can be undone** with one button, and then the one before, for ten minutes each: buying, selling, moving, changing a server and painting. What was drawn at once, such as a path, goes at once. It says what it would do and how many tokens that takes or gives, and it asks first if it is dear or if what goes is no longer on sale. What was sold comes back for what it gave, also if it was only on sale last week. A bigger house stays, and what was done before it cannot be undone any more.
- **Nothing is ever bought or sold at a price other than the one on the button.**
- **Removing several things** goes one press after another. It stops to ask for what costs more than 200, for what is only on sale some weeks and for what the house gave, and says when it is back or that it is only put away.
- **Wind is there to be discovered.** While one holds a windmill, gusts come in from the sides that have it, and the more it gets the faster it turns. The page says it when something, the bigger house too, is about to take it away.
- **Colours are seen on the house before paying.** Any roof goes with any walls, and the edges of each floor have the colour of the walls, so that a tower looks different from afar.
- **Guests have a trial plot,** and nowhere is it called theirs. It is there so that they see what an account gives before making one. The first time it says what it is, that its 3,000 tokens are lent and that it all goes with the page. Afterwards a line says that nothing is kept for as long as they are in it, and the tokens are called trial tokens. It says it once more when they leave. The league waits until they have an account, or press on the capacity.

### The workbench

What one wins with a risk, at home and for longer than a life. It stands in the garden and puts on a weapon from home a [trait](#traits) that its owner has brought from the island. Every number is in `packages/shared/src/bench.ts`.

- **It learns a trait by taking apart a stored weapon that has it.** The weapon goes and the bench knows the trait for ever. That neither costs tokens nor waits.
- **It puts one that it knows on a stored weapon without any,** for 45 tokens. Then it has to wait, by the clock, also while one is away.
- **The weapon can be lost like any other.** So each one that is lost is another wait, and nobody comes in with one in every life.
- **Not on basic weapons nor on protected ones,** because neither can be lost. MK2 to MK5 stay on the island.
- **There is one in each plot.** Each level is paid with tokens and asks for a capacity, which is what servers are for besides the league. What is so new that it can still be given back does not count, or one could buy servers, improve the bench and return them. Once improved it stays, also if the servers go.
- **A better bench makes the wait that is going on shorter too,** as if it had been that good from the start.
- **Using it ends the ten minutes in which all of it comes back.** From then on it sells for half, like the rest. What it knows and its wait belong to the account, so selling it and buying another one neither forgets nor skips anything.
- **Neighbours see that there is one,** and neither its level nor what it knows. Bots have none.

| Level | Tokens | Capacity | Wait | Price for who is still learning, plays well, and with The Monolith |
|---|---|---|---|---|
| 1 | 800 | 32 | 24 h | 80 min, 29 min, 17 min |
| 2 | 2,500 | 104 | 16 h | 4 h, 1.5 h, 54 min |
| 3 | 6,000 | 260 | 10 h | 10 h, 3.6 h, 2.2 h |
| 4 | 15,000 | 540 | 6 h | 25 h, 9 h, 5.4 h |

On which day each one comes, in [the same simulation as the rest of the plot](#what-it-costs), by who saves for it as soon as the capacity is there. In brackets, if 30% of what they earn goes to looks:

| Level | Still learning | Only weekends | Plays well | With The Monolith |
|---|---|---|---|---|
| 1 | 15 (18) | 14 (18) | 7 (8) | 5 (5) |
| 2 | 61 (74) | 53 (64) | 25 (31) | 16 (19) |
| 3 | 179 (later) | 146 (174) | 73 (88) | 45 (54) |
| 4 | Later than 180 | Later than 180 | 152 (180) | 93 (113) |

**Not every trait can be chosen.** On the island one takes the trait that comes. At the bench everybody would take the best one, so one that wins too much is not there, and the bench says so before anybody loses a weapon. **The rule: a trait stays out where it wins 60% or more of its duels against the same weapon without it, both with normal bots and with hard ones.** What is out is in `NOT_AT_BENCH`, in that same file. The figures are good to within five points:

- **Quick trigger, on any weapon.** It wins 65% with normal bots and 61% with hard ones, all weapons together, and up to 73% on the laser. That is as much as an MK2. The other four traits are about even, from 45 to 52%. If its numbers change, it can come in.
- **Featherweight on the sniper rifle:** 60% and 65%.
- **Big calibre on the burst rifle:** 64% and 61%.
- **Big calibre on the raygun,** which is not out because of the rule. It loses in general, but when both wear light armour it won from 59 to 75%, because it takes one hit less. Whoever can choose it would wear it then.

A trait cannot be taken off, so before paying the bench says that the weapon will take 45 more of what can be brought in. It also says when that leaves it out of [eliminations](#elimination), where the most is 250: a burst rifle goes from 220 to 265.

Whether newcomers suffer, measured as with [the armoury](#the-armoury): 16 easy bots with a basic weapon among 24 normal ones that start every life with a rifle, a shotgun or a burst rifle and light armour. In the last column each of those weapons has a trait that the bench puts on it: big calibre, long barrel and double magazine, in that order. 48 rooms of 14 minutes for each column:

| Newcomers, when the other 24 come in with | A basic weapon | A weapon and light armour | The same with a trait |
|---|---|---|---|
| Times deleted per 10 min | 2.98 | 3.15 | 3.23 |
| Deletions per 10 min | 1.50 | 1.35 | 1.42 |
| Lives that end in the first minute | 22% | 24% | 25% |

- **A trait adds nothing that can be told from chance** to what a weapon and armour already do, which is little. Chance moves the first two rows by 0.05 to 0.17 and the last one by about a point. Those who wear it delete and are deleted as often with the trait as without it.
- It is also more than what can happen: the bench puts one on a weapon each 6 hours at best, and here everybody has one in every life.
- These are bots, and people may get more out of a trait: watch in the [balance report](telemetry.md) how newcomers do.

### The shelf of the week

Four things for the garden that are on sale until Monday at 00:00 UTC, when the [weekly challenges](#weekly-and-monthly) change too. They are in `WEEKLY`, in `packages/shared/src/shelf.ts`, and so that there is always something new to want, also when the house no longer grows.

- **One for each pocket:** from 70 to 150 tokens, from 250 to 450, from 900 to 1,800 and from 3,000 to 8,000. A shelf costs about 7,000, a little more than what somebody who plays well makes in a week of half an hour a day, so one chooses.
- **Nobody has to hurry.** It says when they go and that they come back, at the same price, within five weeks and with the exact day. Nothing repeats in two weeks in a row.
- **It comes from the date alone,** so it is the same for everybody and nobody has to choose it. The server decides with its own clock.
- **Whoever presses as the week turns gets it:** the server still sells what has just gone for 30 seconds.
- **It says what is new and what one has.** New is what this browser has not shown in another week.
- **What one has bought is like anything else.** It stays, moves and sells by the same rules, whatever is on the shelf.
- All twelve cost 21,270 tokens: 35 hours of whoever is learning and 13 of whoever plays well.

### Pets

Bugs that somebody has brought home alive [in a jar](#bugs-in-a-jar). They walk around the plot for good, and nobody has to do anything for them: they do not eat, being away costs nothing, and they never help on the island. What each kind is, is in `PETS`, in `content.ts`, and the rest in `packages/shared/src/pets.ts`.

- **Up to 4 are out at once and 24 in all.** The rest wait at home, in their jars. One that arrives goes out if there is room. With 24 already, those that come next go free, and the final screen says so.
- **Their names come from a list of 24,** in both languages, so that nobody reads what somebody else has written. Each one arrives with a name that no other there has, and its owner can choose another.
- **They cannot be sold.** They can be let go, which gives nothing and asks first, because there is no way back.
- **Starting over keeps them,** as the rest of the plot. Putting everybody back to zero does not.
- **Neighbours see the ones that are out,** with their names. Guests have none in their trial plot: one that they upload waits for their account, as the rest does.
- **The worm in its glass box is something else.** The house gives it for an errand, it is a thing of the garden, and it takes no place among the pets. Catching a bug does not count for an errand or a challenge that asks to delete it.

Each kind goes around in its own way:

| Pet | Rarity | At home |
|---|---|---|
| Leak | Common | Strolls |
| Worm | Common | Crawls slowly and hardly ever stops |
| Daemon | Rare | Runs from end to end |
| Shell | Rare | Stands guard by the door |
| Miner | Rare | Digs, always in the same place |
| Trojan | Ultra rare | Stays still for so long that it looks like something else |
| Sniffer | Ultra rare | Follows its owner |

### Errands from the house

The house asks for something from the island and gives a thing that is not sold anywhere, so that the plot tells what its owner has done. They are in `ERRANDS`, in `packages/shared/src/errands.ts`.

| Errand | It gives | How often a bot does it in 30 minutes |
|---|---|---|
| Delete 5 worms | A worm in its glass box | 9 to 20 worms |
| Open 4 chests | A box of flowers | 0.4 to 5 chests |
| Ride 1.5 km | A retired scooter | They do not ride |
| Delete 3 miners | A mine cart | 1 to 2 miners |
| Make a pact | The flag of the pact | They only accept |
| Help to bring down The Monolith | Its screen | 0.6 |
| Upload from the middle of the island, with at least 50 won | A cloud of one's own | 0.2 to 0.6 |
| Take 500 health from The Overflow | It, in a jar | 20 to 110 of health |
| Take 500 health from The Ransomware | Its padlock | 60 to 110 of health |

- **One at a time, chosen out of three,** with no deadline. Changing it loses nothing of what was done. Each one is done once, and when it gives its thing the next one on the list comes.
- **Bugs count as in the challenges:** The Monolith for everybody who has taken part in bringing it down, and the others for whoever gives the last hit. Of The Overflow and The Ransomware it does not matter who deletes them: what one takes from them by oneself adds up, over as many lives as it takes, and no more than the health they had.
- **The last two are for one or two evenings of half an hour,** for whoever goes looking for them. Bots that walk to the one of their errand whenever they are well take 28 minutes for The Overflow and 25 for The Ransomware, half of them between 12 and 47, and they know where it is. Those that only meet them by chance take 6.5 and 4 hours.
- **Only public matches with an account count,** and only while the errand is the one chosen. Being deleted does not take away what was done in that life. The final screen says it when it has moved.
- **What the house gives cannot be bought or sold.** There is one of each. It can be put away and out again as often as one likes, for nothing, and starting over keeps it.
- Guests see what the house gives, and that it takes an account to get it.

**The risk trophy** comes without being asked for. The house gives it the first time that somebody uploads with an MK5, whoever paid for it, or with the last step of [the bonus](#the-bonus-for-staying). It is in `FEATS`, next to the errands.

- **It is not an errand,** because those are one at a time: who gets there once in a hundred lives should not lose it for being on the one of the worms.
- **One has to get out with it.** An MK5 that is lost gives nothing, like everything on the island. If the server has to stop, it counts as having got out, as for the tokens. As in the errands, only public matches count.
- **The last step needs a bonus.** Whoever wins 2,000 and spends them all uploads nothing that it adds to, so it only counts with an MK5.
- **Whoever does not have it sees it in the garden, with how it is won.** The last screen says it when it comes, also to guests, who get it with the account.
- It is like the rest in everything else: there is one, it is not sold, and starting over keeps it.
- **The weapon stand** is the other one that nobody asks for. It comes with the first weapon at [mastery 6](#the-mastery-of-a-weapon).

The collection keeps two records more, the biggest bonus and the best upgrade that one has uploaded. Accounts from before 0.13 start them from zero, because what they had was not kept. They show once there is something to show, and go with the rest of the totals when starting over.

### What it costs

Everything is in `HOUSES` and `THINGS`, in `packages/shared/src/plot.ts`. Hours are of playing, with the same three players as in [the shop](#how-long-it-takes).

| Step | Tokens | Still learning: 100 every 10 min | Plays well: 275 | With The Monolith: 460 |
|---|---|---|---|---|
| Another old computer, the first server | 120 | 12 min | 4 min | 3 min |
| A solar panel | 200 | 20 min | 7 min | 4 min |
| The second house | 500 | 50 min | 18 min | 11 min |
| A rack and a panel for it | 750 | 75 min | 27 min | 16 min |
| The third house | 1,500 | 2.5 h | 55 min | 33 min |
| The fourth house, the first with a loft | 2,500 | 4 h | 1.5 h | 54 min |
| A blade | 3,000 | 5 h | 1.8 h | 65 min |
| The fifth house | 3,500 | 6 h | 2.1 h | 76 min |
| The sixth house | 4,500 | 7.5 h | 2.7 h | 1.6 h |
| The biggest house | 5,500 | 9 h | 3.3 h | 2 h |
| A quantum computer | 11,000 | 18 h | 7 h | 4 h |
| All the colours | 11,800 | 20 h | 7 h | 4.3 h |
| All the houses | 18,000 | 30 h | 11 h | 6.5 h |
| A megaserver | 60,000 | 100 h | 36 h | 22 h |
| Full: the biggest house with the best servers, three megaservers and their energy | about 724,000 | 1,200 h | 440 h | 260 h |

How a sensible player grows, playing 30 minutes a day, simulated for 180 days: they get the 50 of the first upload of each day, put 15% into decoration, and follow what the page suggests, which is what costs the least for each unit of capacity among what is not too far away.
When the capacity for the next level of [the workbench](#the-workbench) is there, they save for it first. A bigger house counts with its new places full. In brackets, if 30% of what they earn goes to looks.

| | Still learning: 300 a day | Plays well: 825 | With The Monolith: 1,380 |
|---|---|---|---|
| Second and third house, on day | 3 and 20 (3 and 25) | 1 and 9 (2 and 10) | 1 and 6 (1 and 7) |
| Fourth to seventh house | 41, 84, 118, 156 (50, 101, 143, later) | 17, 35, 50, 65 (21, 43, 59, 77) | 11, 21, 30, 39 (13, 26, 36, 48) |
| Capacity after 30 days | 57 (47) | 140 (108) | 204 (183) |
| After 60 | 105 (95) | 256 (203) | 390 (316) |
| After 90 | 160 (143) | 357 (276) | 546 (492) |
| After 180 | 265 (256) | 666 (546) | 1,095 (921) |
| The longest time without buying anything, in the first month and in the third | 4 and 10 days (5 and 9) | 3 and 7 (3 and 9) | 3 and 10 (3 and 3) |

- **Servers gave a few tokens a day until the workbench came,** and that was 13 to 26% of what people got. Without them, and with the bench to pay for, after a month capacity is about a tenth lower for the first two and a fifth with The Monolith, and it is from a fifth to a third lower after half a year.
- **The long waits of the third month are for the bench:** 6,000 tokens are a week of whoever plays well, and 15,000 are ten days with The Monolith. It is the goal that was missing once the houses are over.
- **Energy goes where it computes the most,** out of all the ways of sharing it out, so one more server or station never leaves anybody with less, unless it takes the wind away from a windmill. The street gives 5 for nothing: the first rack can run in place of the
  old computer, and a panel brings that one back.
- **A bigger house is always worth more than changing the racks of the one there is.** That is what its price has to keep, and a test looks at it. Each one from the fourth on is a whole floor more, so whoever plays well has a new one every one or two weeks
  during the first two months, and whoever is learning every month.
- **Better servers cost more for each unit of capacity,** and take less room and energy. A megaserver does not cost more: it takes a piece of the garden instead of a place in the house. Changing them is what there is to do once the house is the biggest.
- **No way of putting windmills is the best for everything.** In the open, each unit of energy costs 43 tokens. In rows, 48. Together, 56, but then a garden gives almost half as much again. A solar panel is 50 and takes the most room of all. So at first one
  leaves room around them and fills it with flowers and water, and gets them closer when room runs out.
- **Two more servers were tried,** between the rack and the blade and between the blade and the quantum computer. They made nobody grow faster and took the place of the third house, so there are none.
- **From the third month on it is always the same thing:** somebody who plays well changes a rack for a blade every three or four days, until about the sixth month. There is always something to buy, but it looks the same. Colours take two weeks of what
  they earn. What looks new comes from the [shelf of the week](#the-shelf-of-the-week) and the [errands](#errands-from-the-house), and [leagues](#weekly-leagues) start again each Monday for them too.
- Solar panels are the smallest step in energy, so there are still about 25 in a plot after half a year. Watch whether people find that ugly.
- It is a model of tokens that are earned and kept. People also bring them into matches and lose them: the [balance report](telemetry.md) says what goes into plots and into the workbench, and what comes back.

## The city

One's plot is in a city, with neighbours to visit. It is only for looking: nobody can touch, take or leave anything in the plot of somebody else. Every number is in `CITY`, in `packages/shared/src/city.ts`.

- **A city has 14 plots,** in three terraces, one above another. In each one lives a person or a bot, so no street is ever empty and it is good with nobody else around.
- **Bots are always marked as bots.** A person may have the same name as a bot of their city, and the mark is what tells them apart. Bots build by the rules of the plot with the tokens that somebody with their patience would have earned. When what they build is written again, those that are already there have a slightly different plot from one day to the next. They only use what is always on sale, so what comes from the shelf or from an errand, and any pet, is always of a person. After some weeks or months they move out, and another one starts from nothing.
- **A person gets a seat when they say that they want to live there,** in the city with the most people that still has room. A bot makes way for them. Having a plot is not enough, nor is following a link, so nobody is seen without having chosen to go in.
- **Neighbours see the house, what there is in the plot and where, the name and the look.** Also [the pets](#pets) that are out, with their names. Never tokens, what anything cost, when it was bought, what the servers have made, what one keeps, or when somebody was last here.
- **Whoever wants can stop being seen,** and go back to it, at any time and without a password. Everybody is seen at first. Others see a bot in the place of whoever hides, and the game does not say that there is a person. Somebody who tries hard [could work it out](security.md#what-a-neighbour-can-find-out).
- **Somebody who finds a plot offensive can report it.** It is one press and a question, without writing anything. Nothing is hidden by itself, or a few people could hide anybody: whoever runs the server looks at it and decides. What they take out of sight, only they can show again, and its owner is told.
- **The seat waits for 30 days without coming,** and a month more if the server has been stopped for over a week. Then it is free, and whoever comes back and goes in again has the same one if nobody has taken it, or another one if somebody has. The plot stays as it was. Starting over keeps the seat, and deleting the account frees it at once.

### The firing range

A place to go to from the city. It is a match with nobody else in it, so a weapon does there what it does on the island. The numbers are in `RANGE`, `TARGETS` and `PAR`, in `packages/shared/src/range.ts`.

- **A round lasts a minute,** after three seconds to get ready. There are four targets at once, and one that falls or has been there for too long gives way to another in half a second. Close ones that stand still are worth 1 point, close ones that stroll and far ones that stand still 2, and far ones that
  run 3. All four kinds come out as many times, so no round is luckier than another. One walks inside a small box, and the picture does not move: every target is in it on any screen.
- **The weapon of the round is the same for everybody** and changes every Monday. All of them come out before any does again, but for the blades, which would not reach.
- **Practice has no clock,** with any weapon and any trait that it can have, also for whoever has never had it. The targets have the health of a bit. Bullets never end, but one has to reload.
- **It gives nothing:** no tokens, no points for the league, and no statistics, challenges or discoveries. Nothing is spent or lost either. Only the best round of the week is kept, for the board. A round that ends after its week has, on Monday, does not count, and says so.
- **The board is the one of the city,** with the neighbours who have a round this week. Whoever is not seen in the city is not seen there. Without a place in a city one is among bots, and nobody else sees it.
- **Bots have theirs, and say that they are bots.** Each one has its skill, from a third of what somebody who shoots well gets to a bit more, and plays from one to six rounds over the week. So the board moves with nobody else around, and the first place is within reach.
- **Without an account** there are rounds and practice, and the board is an example.
- **The server counts the points.** The number at the end is its own, from [playing the round again](architecture.md#played-alone-and-checked).

`PAR` is what a program that reacts in 0.28 seconds and shakes a little gets with each weapon, on average. It has not been compared with people yet: if they are always first or always last, that is the number to change.

## Weekly leagues

The ranking of all time is one list where nobody new will ever reach the first ones. A league starts from zero every Monday at 00:00 UTC, with the weekly challenges, among 14 who have about as much as oneself. Every number is in `LEAGUE` and
`LEAGUES`, in `packages/shared/src/league.ts`.

- **Points are what one's servers compute,** capacity that is on multiplied by time, **plus the tokens won on the island** in public matches and uploaded. A capacity of 34 gives 34 points an hour, also while one is away. What can still be given back for all its
  price does not count yet.
- **Capacity is counted for as long as it is there, and not how much it grows:** selling on Sunday and buying again on Monday would make it grow for half its price, and whoever has a full plot would grow nothing.
- **A token is worth more in each league,** from 1 point to 12. Everybody in a group gets the same for it, so it only says how much the island weighs there. Without that it would decide everything at first and nothing later on.
- **Six leagues:** Abacus, Gear, Tube, Transistor, Supercomputer and Singularity. Everybody starts in the first one. When the week ends the first 4 of each group go up and the last 3 go down, one league at most.
- **Nobody is in one before it [opens](#the-first-day)** for them, so nobody sees them in a group either. What they win until then counts from the first moment. Whoever gets a place after Tuesday has begun and is not among the ones that go up reads that everybody starts from zero on Monday: otherwise it
  only says that one is the last by far.
- **Being away never costs anything.** Only whoever has finished a public match that week goes up or down. The rest stay in their league, however many points their servers make, and the next time they have the points of their servers since that Monday.
- **A bot has every place without a person,** always marked as one, so that it is good for a single player. What it does in a week comes from the league, the week, the group and the seat, and never from how anybody is doing. There is one for each step between
  the least and the most of its league, so somebody is always close. It builds and plays on some days, and its points never go down.
- **What others win on the island today shows up tomorrow,** and the same with bots, so that points do not say when somebody is playing. One's own are always up to date. Those of somebody who has sold servers stand still for the others until the real ones get there, so nobody's ever go down. The week is decided with the real ones.
- **The prize is the badge of the league,** next to the name in a match from the second league on. Never tokens, and never an advantage.
- **What does not count:** private matches, tokens that one brought, and tokens that somebody else had brought from their account and dropped. So handing saved tokens to a friend gives no points. Two friends can still let one of them pick up what both win in a
  match, or get deleted and lose half of it on the way. Brought tokens are told apart wherever they go, also through The Ransomware, and what one spends comes first out of those that others had brought.
- **Whoever leaves the ranking leaves this one too:** they still see their place, and the others see a bot there.

### How it was weighed

Simulated players, 40 of each kind, who build like the bots of the city with what they earn and start in the first league. Tokens are earned and kept, so people who lose what they bring go slower. League 1 is the Abacus and 6 the Singularity.
It is from when servers still gave a few tokens. People [grow more slowly](#what-it-costs) since then, so now the island weighs somewhat more than here and leagues take somewhat longer.

| | Comes two days a week: 500 in all | Still learning: 300 a day | Only weekends: 3,000 in all | Plays well: 825 a day | With The Monolith: 1,380 a day |
|---|---|---|---|---|---|
| Place in the first week | 12 | 2 | 2 | 1 | 1 |
| League in week 5, on average | 1.8 | 2.7 | 2.9 | 4.0 | 5.0 |
| In week 13 | 2.5 | 3.8 | 4.0 | 5.0 | 6.0 |
| In week 26 | 3.1 | 4.6 | 5.0 | 6.0 | 6.0 |
| Part of the points from the island, in the first week | 52% | 70% | 85% | 67% | 68% |
| In week 5 | 14% | 24% | 28% | 44% | 60% |
| In week 13 | 7% | 18% | 22% | 34% | 46% |
| In week 26 | 4% | 14% | 18% | 29% | 32% |

- **A good evening of 1,000 tokens is worth about a place,** from half to one and a half, in every league but for whoever is already first.
- **Whoever plays four hours a day is always the first** once they have a few weeks of plot, until other people are there. The top league has bots with a capacity of up to 2,400, and a full plot has 3,930.
- The island counts for more than half only in the first weeks, when there is little built.
- If people find the first week too hard or the top too easy, `compute` and `haul` of that league are what to change. `worth` is for how much the island weighs.

## Weapons

| Class | How you get it | If you are deleted |
|---|---|---|
| Basic: pistol, knife, katana | Always yours. Some are won in permanent challenges | Kept |
| Protected | Weekly and monthly challenges | Kept for 7 days, and nobody can steal it; then it becomes normal |
| Normal | Bought in a machine, taken from someone, or stored from another match | Lost |
| Special: sniper rifle, freezer, laser, and others to come | Not in the machines: see "Where special weapons come from" | Lost |

Better weapons weigh more and slow you down, half as much on your back as in your hands. Once a challenge weapon's week is over it starts changing hands, so weapons from past
seasons keep circulating. Each weapon has several skins; you discover a weapon or a skin the first time you hold it.

Basic weapons are different, never better. Simulated over 8 rooms of 12 minutes, with bots choosing one of the three at random:

| Basic weapon | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| Pistol | 3.5 | 4.0 |
| Knife | 4.3 | 3.9 |
| Katana | 4.0 | 4.2 |

Bots aim worse with a pistol than people do, so compare the katana with the knife.

### Two weapons

The basic weapon always stays with you. Besides it you can carry another one: bought, taken from the ground or stored. Taking a new one drops the one you had
found before, and the key and the machine say which one before it is pressed. Changing takes a moment, and both share the wait between shots, so it is never a way to shoot sooner.

### The first weapon

Whoever has only a basic weapon meets others who already carry something better, so everybody gets a first step. **Every five bugs that somebody with nothing but a basic weapon deletes in a life, the last one drops a machine
pistol or a shotgun,** with a magazine to spare.

- **It is lent.** It never goes to the inventory, nobody gets tokens for it, and it stays lent when somebody else takes it. Otherwise it would be made out of nothing, like [the Patch of the first bug](#bullets-consumables-and-armour).
  The game says so when it is taken and after uploading. Buying the same one in a machine is the way to keep it.
- **It comes again** after five more for whoever did not take it. A Trojan or a big bug lends nothing: it already drops its own.
- **Bots follow the same rule.**

With 40 bots, over 20 rooms of 14 minutes for each column, how many bugs it takes. The rows about lives are those that start with a basic weapon:

| | Never | 3 bugs | 5 bugs | 8 bugs | Once they have been worth 40 tokens |
|---|---|---|---|---|---|
| Ends without having had another weapon | 47% | 5% | 10% | 19% | 23% |
| Seconds until the first one | 88 | 13 | 24 | 38 | 35 |
| Median life, in seconds | 133 | 144 | 142 | 133 | 140 |
| Uploads | 11% | 11% | 12% | 11% | 12% |
| Times that a bit is deleted per 10 min | 2.4 | 2.2 | 2.2 | 2.3 | 2.2 |
| Machine pistols and shotguns bought in a match | 28 | 0 | 0 | 2 | 4 |
| The dearer weapons bought in a match | 49 | 50 | 48 | 47 | 50 |

- **Five is a step that one earns.** With three it is there before having looked around, and with eight one life out of five still ends without it.
- **Arming everybody does not make it more violent.** Deletions go down a little.
- **The basic weapons keep their place.** Those who start with a knife delete 2.6 times and are deleted 2.5 every 10 minutes, and with a pistol 1.7 and 2.1. Without the lent weapon it was 3.0 and 2.9, and 1.9 and 2.2.
- **Nobody needs to buy the two cheap ones any more,** and bots do not. They buy as many of the dearer ones as before. Watch whether people buy them to keep them.
- Bots delete five bugs much sooner than somebody who is learning: watch how long people take.

**The truce.** For 10 s bots do not start a fight with whoever has just landed. It ends with the first shot at a bit, with anything else that hurts one, and when taking what somebody else had earned: what falls from their bugs, from
whoever they delete or from their chests. So it is no way of robbing them. Bugs know nothing about it, and people do as they like. Nobody is told how long is left.

With bots it changes hardly anything, because everybody already lands far from the rest: about 4 out of 100 are gone after in those 10 s, too few to tell the difference. It is there for the unlucky ones.

**What to go for next.** Under the tokens, one short line says it: the weapon and how many bugs are left, then the armour and what the cheapest costs, and then uploading. It goes while fighting with somebody close and during the
explanation of what uploading is for, and it never comes back once the player has uploaded something: by then they know.

### Bullets

Weapons that shoot have a magazine and can run out. Every weapon of a class shares its bullets.

| Class | Weapons | Magazine | Reload | Most outside the magazine |
|---|---|---|---|---|
| Pistol | Pistol | 12 | 1 s | 60 |
| | Machine pistol | 24 | 1.4 s | |
| Shotgun | Shotgun | 5 | 2 s | 20 |
| | Double barrel | 2 | 2.4 s | |
| Rifle | Rifle | 30 | 1.8 s | 120 |
| | Burst rifle | 24 | 1.9 s | |
| Energy | Raygun | 5 | 2.4 s | 15 |
| | Freezer | 15, three from each bullet | 2.2 s | |
| | Laser | 40, eight from each bullet | 2.6 s | |
| Sniper | Sniper rifle | 4 | 2.6 s | 16 |
| None | Knife, katana | They never run out | | |

- **Starting:** a full magazine and two more for each weapon you bring. Two have smaller magazines than the first weapon of their class and come with as many bullets as it does: ten
  shells with the double barrel and 60 bullets with the burst rifle. A weapon from the machine comes with the same. One from the ground has what was left in it.
- **Reloading:** when you ask for it, or by itself if you shoot with an empty magazine. You can walk meanwhile. Changing weapon, driving and uploading stop it, and
  nobody reloads while uploading.
- **Finding more:** most bugs drop a magazine of the first weapon of a class, usually of one you are short of. The machines sell two at a time.
- **With none left** you can still hit with the weapon, weakly, so nobody is ever defenceless.

Magazines take something away only from the weapons that shoot, so the pistol and the rifle hurt a little more than before. In simulated matches the basic weapons
stay about as close to each other as before. Bots seldom run dry, because they look after their bullets: whether people run out too often, or never, is still to be seen.

### Several weapons in a class

The dearer one is better and weighs more. Each asks for another way to play:

| Weapon | Class | Rarity | Worth | What makes it different | What it gives up |
|---|---|---|---|---|---|
| Machine pistol | Pistol | Common | 70 | Fires in quick succession | Short range, and it is empty in under two seconds |
| Double barrel | Shotgun | Rare | 160 | Two shots almost together, which delete whoever is right next to it without armour if nearly every pellet hits. Light armour survives unless they all do, and medium always | Two shells, then a long reload |
| Burst rifle | Rifle | Rare | 220 | Three accurate bullets at a time, from further away | Waits between bursts, and weighs the most after the sniper rifle |

- **A burst goes on by itself** after letting go of the trigger, also while uploading. It ends with the magazine, and reloading, changing or taking a weapon, and driving cut
  it short. So do the shield and the cloak, which would end with the next bullet. After that comes the same wait as after a whole one, so cutting it is never a way to shoot sooner. Smoke does not cut it:
  each bullet gives away whoever shoots from inside.
- **Bots** buy the best kind they can pay for. Between two of the same rarity, some of them like one and some the other.

With 8 of the 40 bots starting with each weapon and nothing else, over 24 rooms of 10 minutes for each one:

| Class | Weapon | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|---|
| Pistol | Pistol | 2.9 | 4.2 |
| | Machine pistol | 3.6 | 3.4 |
| Shotgun | Shotgun | 3.3 | 4.3 |
| | Double barrel | 3.6 | 3.8 |
| Rifle | Rifle | 3.4 | 4.0 |
| | Burst rifle | 3.4 | 2.8 |
| Energy | Raygun | 3.5 | 3.5 |

Chance alone moves these figures by three or four tenths. So the machine pistol does better than the pistol, and whoever carries the burst rifle is deleted less than with the rifle. The double barrel
and the shotgun come out too close to tell them apart.

Face to face in the open it is another matter, because a bot with a pistol keeps its distance. Between normal bots it beats the rifle and the machine pistol about three times out of four, the
shotgun two out of three and the double barrel a little over half of the time. Only the burst rifle clearly beats it: there the pistol wins one out of four or five. What the others give shows in whole matches, up close and against bugs. Watch it with people, who aim
better than bots: the pistol in the open, the burst rifle from afar and the double barrel around corners.

### The sniper rifle

Two hits from further away than anything else. It is the heaviest weapon and useless up close. Everybody has to be able to do something about it:

- **It never deletes with one shot** someone who has all their health.
- **A thin line shows where it aims,** as far as it reaches, to everyone who can see it. It goes when it reloads, changes weapon, drives or runs out.
- **It warns first.** After taking it in the hands and after reloading, 0.6 s go by with the line in sight before it can shoot. Hidden by the cloak or by
  smoke there is no line, so pulling the trigger only gives away whoever is hidden, and then it warns like everybody else.
- **Whoever it aims at sees who it is.** The line gets thicker and the camera goes further away until both are in the picture. It only moves to a side when that is not
  enough, on a phone held upright or with the tilted camera, because moving it would turn the weapon of whoever is aiming.

With 8 of the 40 bots starting with it and 100 tokens, one deletes 3.4 times and is deleted 3.9 times every 10 minutes: the
same as with nothing (3.4 and 3.8), and a raygun deletes more (4.4 and 4.4). It is a careful start, because people aim from afar better than bots. Watch it with them.

### The freezer and the laser

They change how one fights, not only how much it hurts. Both are ultra rare, use energy and are only sold in [the black market](#the-black-market). Several shots come out of each bullet, and one only goes in when there is room for all of them, so reloading early wastes nothing.

| Weapon | Worth | What it does | How to answer it |
|---|---|---|---|
| Freezer | 400 | Each hit slows down to half for 1.2 s. Five in a row freeze on the spot for 1 s. It hurts little more than the pistol | A shield, or something in between: after 1.2 s without a hit the count starts again |
| Laser | 420 | A beam that does not stop and ends at the first one it touches. Its damage grows from 4 to 13, ten times a second, while it stays on the same one for 1.2 s | Get behind something: after a quarter of a second it starts again from the bottom |

- **Frozen is never for long.** Whoever has just been frozen cannot be frozen again for 5 s, not even by several at once or with the hook. Hits more than 1.2 s apart do not add up.
- **Frozen, one can still fight:** shoot, change weapon and use the shield, but not walk, dash, blink or ride. Whoever was riding falls off.
- **A shield** stops the cold and cools the laser down. A team is spared by both. Bugs are slowed down, never frozen.
- **The laser is easy to see** and says where it comes from, and gives away whoever shoots it from the cloak or from smoke.

With 8 of the 40 bots starting with one and nothing else, over 10 rooms of 10 minutes for each:

| Starts with | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| Nothing but the basic weapon | 3.5 | 3.8 |
| Raygun | 3.4 | 3.5 |
| Freezer | 3.7 | 3.4 |
| Laser | 4.3 | 2.6 |

The raygun has gone since then from 46 of damage to 52: two hits for somebody without armour instead of three, and three with a medium one. Measured again
in the same way, its row goes from 3.7 and 3.5 to 4.3 and 3.1, about the same as the laser, and a third of those deletions still come from a pistol or a knife.

Chance moves these by three or four tenths. The laser is the best there is in the hands of bots, as few get one. People may keep the beam on somebody even better, so watch it with them.

### Where special weapons come from

Machines sell the ordinary weapons. The sniper rifle is never sold, and the freezer and the laser only in [the black market](#the-black-market). The usual way to get one is to delete whoever carries it, and that bit had to get it first:

| Way | What it does |
|---|---|
| Bugs that carry weapons | Bring them to the island. They attack with the weapon and drop it when deleted. Sniffers carry the sniper rifle, [The Ransomware](#the-ransomware-and-the-overflow) the freezer and The Overflow the laser |
| Weekly and monthly challenges | Bring them too. Nobody can take them during the 7 days of protection; then they change hands like the rest |
| Deleting another bit | Makes no new ones: the weapon changes hands |

[The Monolith](#the-monolith) leaves one of the three each time that it is beaten.

- What a bug carries is in sight, so everyone can decide whether the fight is worth it.
- Big bugs also give more of everything else, abilities included.
- **It works like ours in their hands:** the same damage, magazine and line. They are easier than a bit because of how they use it: they take about a second to draw, in
  sight and with a noise, stop between shots and stand still to aim.
- They come back somewhere else, so nobody can wait for them.
- There are few and they change hands. In 16 simulated matches of 20 minutes with 40 bots there were never more than 4 of the three kinds at once, and less than one on average. Each hour 9 freezers and lasers
  appear, those of The Monolith included, and they are taken from the ground a little more often than that. When The Goose and The Firewall gave them there were as many, and they were taken 5 times. For 20 sniper rifles, somebody takes one 16 times: whoever deletes a Sniffer
  often has a raygun already, which is as good.
- They lose whoever hides at once, and somebody new has 0.7 s before the first shot even if the weapon is already out.
- Bots never start with a weapon that is not sold. They have to get it like everybody else.

### Traits

Two weapons of a kind used to differ only in their skin, so whoever had a good one had nothing else to look for. One that is won with a risk may have a trait:

| Trait | Gives | Takes away | Never on |
|---|---|---|---|
| Long barrel | Reaches 18% further | 3 points of speed | Sniper rifle: nobody would see who shoots |
| Double magazine | Twice the bullets | Two and a half times as long to reload, and 5 points of speed | Double barrel: its two shells are what it is |
| Featherweight | 14 points of speed | 8% of the damage | Raygun, which would need three hits instead of two, and freezer, where the damage is the least of it |
| Quick trigger | Shoots 14% faster | 30% of the magazine | Double barrel |
| Big calibre | 25% more damage | Shoots 26% slower | Sniper rifle, which would nearly delete with one shot, double barrel, which would delete through medium armour, and freezer, which would take longer to freeze |

- **Different, never simply better.** A trait changes neither what a weapon sells for nor its rarity.
- **It counts for 45 of the 500 that can be [brought in](#bringing-tokens-in),** as light armour does, wherever it comes from (`TRAIT_WORTH`). What no longer fits with it stays at home, and the page says so.
- **Once it has been brought home, [the workbench](#the-workbench) can put it on other weapons.**
- **They come from where there is a risk:** every weapon of The Ransomware, The Overflow, The Firewall, The Goose, The Monolith and the black market has one, and so do 60% of those of Sniffers, half of those in the golden chests and 30% of those of Trojans. What machines and the armoury sell, what bugs lend and what challenges give never has any.
- **It is seen before taking it or paying for it:** in the name of the weapon, with what it does, and on the ground with a blue ring.
- **It stays with the weapon,** in the inventory and when somebody else takes it.
- **No shot deletes somebody in full health,** whatever the trait, and nothing reaches further than the sniper rifle.

An outfit of [the armoury](#the-armoury) only says the kind of weapon, so "the same again" takes one without a trait as long as machines sell it: whoever keeps a good one does not want to lose it by mistake.

Measured with bots, against the same weapon without a trait and with all the weapons that can have it together. The duels are one against one with nobody else around, 400 with each weapon, and say how many
are won of those that somebody wins. The matches are 45 of 12 minutes with normal bots and 45 with hard ones, 40 in each, who start every life with the weapon, some with each trait and some with none. They say how many times each one deletes for each time that it is deleted.

| Trait | Duels, normal | Duels, hard | Matches | Margin |
|---|---|---|---|---|
| Big calibre | 48% | 49% | 0% | -11% to +15% |
| Double magazine | 49% | 50% | -2% | -11% to +8% |
| Long barrel | 51% | 51% | -6% | -14% to +2% |
| Quick trigger | 65% | 61% | -14% | -21% to -6% |
| Featherweight | 45% | 52% | -15% | -23% to -5% |

- **Quick trigger is for a duel.** It wins about two out of three on most weapons, up to 73% on the laser, but over a whole match, with the bugs and everybody else around, it does worse than having none. Watch it with people, who choose when to fight.
- **Some suit one weapon and not another.** Big calibre on the raygun wins only 28% of its duels, and featherweight on the sniper rifle 60% and on the shotgun 34%, with normal bots.
- **Long barrel and featherweight may be worth more to people,** who run away, keep their distance and choose when to fight: watch these two with them before giving them anything else.
- **The first numbers were far from even:** big calibre gave 38% more, and the double magazine 25%. That is where what they take away comes from.
- **Bots fight from the same distance with a trait as without it.** They used to work it out with its numbers, and it jumped: with featherweight or a longer barrel they shot from several times as far away. The figures from before that, those two first ones included, are not to be compared with these.

### Upgrades

In the middle of a match there was little left to spend a lot of tokens on, and nothing that made one stay with what one had won. The workshop improves the weapon in the hands, step by step. The numbers are in `UPGRADES`, in `content.ts`.

| Step | Price | In all | Shoots and reloads | Damage |
|---|---|---|---|---|
| MK2 | 100 | 100 | 10% faster | 4% more |
| MK3 | 250 | 350 | 18% | 7% |
| MK4 | 600 | 950 | 27% | 13% |
| MK5 | 1,250 | 2,200 | 38% | 13.5% |

- **Only tokens won on the island in that life pay,** as in the black market. What was brought stays as it was.
- **Only the workshop does it,** in the middle of [the square](#the-square). Before, any machine did the first two steps and nobody knew where the rest were done. One place is easier to find and harder to use.
- **It is for that life.** The weapon goes home as it was found, trait included. An MK5 would be over the 500 tokens that can be brought in, so at home nobody could ever use it, and whoever landed with one would have risked nothing for it.
- **Whoever deletes its owner gets it as it is,** also a basic weapon that has been improved. If both that one and the one that was found fall, one of them can be taken, like everything that somebody leaves. That is what makes it worth more. A protected weapon stays in the inventory of its owner, so what falls is a copy on loan, for that match only: a real one would be made out of nothing.
- **Uploading gives back half of what the steps cost,** to whoever has the weapon then, whoever paid for them. Without it, an MK5 meant up to 4,400 tokens that never got home, and nobody who counts would want one. Half is what selling anything gives. It has no bonus, and counts neither for the league nor for challenges. So whoever carries an MK5 is worth 1,100 more to whoever deletes them and gets out.
- **Everybody sees it.** Each one has its step next to its name, and whoever carries an MK5 is on the map of everybody, unless they are hidden.
- **Any weapon can be improved,** the basic ones and the ones that bugs lend too, so nobody needs a good one before going there.
- **The first steps are cheap and give the most,** and each one after costs more for less. At the beginning MK2 was 5% and 3%, and nobody who tried it noticed. Reaching the end is hard: of the lives of normal bots, 42% would win 400 tokens if they never uploaded, 21% would win 800 and 4% would win 2,200.
- **It never touches how far it reaches nor how fast one runs,** so there is always a way out. And no shot deletes somebody in full health: that is why it is mostly the rate and not the damage.

Two normal bots with the same weapon, one of them improved. 400 fights for each of the nine weapons that can be found and each step, and 300 against two or between hard bots:

| | Wins | From the worst weapon to the best |
|---|---|---|
| MK2 | 66% | 61% to 71% |
| MK3 | 74% | 64% to 87% |
| MK4 | 79% | 67% to 91% |
| MK5 | 82% | 70% to 92% |
| MK5, between hard bots | 69% | 58% to 82% |
| MK5 against two at once | 3% | 1% to 5% |
| MK5 against two that arrive one after the other | 43% | 29% to 53% |

- **Stronger than anybody, not than everybody.** That is what was looked for.
- **The sniper rifle gains the least and the freezer the most.** Watch that one and the machine pistol.
- **It counts less than the kind of weapon and than armour.** An MK5 rifle still loses most fights against an ordinary raygun, at least between bots.

- **The workshop only does the step that was on the screen,** to the weapon that was on it. Two quick clicks are not two steps.

Before there was a workshop, in six whole matches of 20 minutes, bots bought 39 MK2 and five MK3 in each one, hardly ever an MK4 and never an MK5: what that one does has only been measured in fights set up for it. They upload less, because they spend it: 19 times and 11,200 tokens in each match, against 28 and 17,700 in the same ones without upgrades. They are deleted as often, 170 times against 180, so nobody has become untouchable. People will save more: watch `t_buy` and whether whoever gets to MK5 is ever deleted.

### Armour

Points that are spent before health. Everybody can see what somebody wears and how much is left.

| Piece | Points | Rarity | Where it comes from |
|---|---|---|---|
| Light | 25 | Common | Machines, shells, chests, Trojans and, now and then, daemons |
| Medium | 50 | Rare | Machines, Trojans, Sniffers, The Ransomware, The Overflow and one shell out of three |
| Heavy | 75, and walks 5% slower | Ultra rare | The Firewall, The Goose, The Monolith and [the black market](#the-black-market) |

- **It never comes back by itself.** A machine charges it, 25 points at a time. Winning a fight costs armour, so whoever is ahead has to stop now and then.
- **The piece stays on when it is empty,** and falls at least half charged when its owner is deleted. Whoever falls has always run out, so if the points were everything there would never be any armour to take.
- **It is put on by walking over it,** if it is better than what one wears: a better piece, or the same one with more left. No points are lost when changing, and the old piece stays there for somebody else, unless it is empty.
- **It comes on top** of the weapon or the ability taken from whoever is deleted.
- When uploading, it goes to the inventory with the points it has left: see [Bullets, consumables and armour](#bullets-consumables-and-armour).
- The bomb vest of the pacts is something else: it goes over the armour, does not wear out and nobody can take it.

It replaced a vest that took away 40% of the damage until its owner was deleted. Every 10 minutes, in 8 simulated matches of 14 minutes with 40 bots:

| Wearing | Share of the time | Deletes | Is deleted |
|---|---|---|---|
| Nothing | 51% | 3.2 | 4.2 |
| Light | 27% | 3.7 | 4.1 |
| Medium | 18% | 5.2 | 3.4 |
| Heavy | 3% | 7.5 | 4.8 |

- The vest was worn 11% of the time, by bits that deleted 8.9 times and were deleted 1.5. Now armour is noticed but nobody is nearly impossible to delete.
- On average a bit is deleted 3.9 times, against 4.2 with the vest.
- Good bots wear more of it, so part of the difference between rows is theirs. The heavy one is seen too seldom to trust its row.

### Rarity

Basic, common, rare, ultra rare and legendary. It says how hard something is to come by, not how strong it is.

- **Weapons:** the ones that are never lost are basic. The rest go by their price, and what only The Firewall and The Goose carry on the island is legendary.
- **Armour:** the better the piece, the harder it is to find.
- **Abilities:** bugs drop a common one four times as often as an ultra rare one, and a rare one twice as often. On the island, the legendary ones only come
  from The Firewall and The Goose, which always drop one, from The Monolith and from [the black market](#the-black-market). The Ransomware and The Overflow always drop a rare or an ultra rare one.

### Abilities

Six can always be chosen before a match, whatever their rarity: dash, blink, shield, pulse, hook and cloak. Four have to be found, and can be stored:

| Ability | Rarity | Value | What it does |
|---|---|---|---|
| Repair | Rare | 90 | Heals 45 in 3 s. Any hit stops it |
| Blades | Ultra rare | 180 | Three katanas spin around you for 4 s and cut for 13. It ends the cloak, and the cloak ends it |
| Meteors | Legendary | 320 | Six fall around the place you aim at. The ground warns 0.9 s before each one, which takes 30 |
| Helper | Legendary | 320 | A tame leak attacks whoever you are fighting for 15 s. It can be deleted, and is worth nothing |

- Those that go somewhere (dash, blink, hook and meteors) go where you aim, whichever way you are walking.
- They are meant to be combined: the hook brings someone among the blades, a shield keeps the healing going.
- They always go on the second key, so nobody carries two of them.
- Nothing they do hurts the team, nor whoever used them. When an ally betrays its boss, its meteors stop with it.
- A helper cannot be seen while its bit is cloaked, and it does not attack either.
- The helper never starts a fight with a bit.

None may be a must. With 8 of the 40 bots carrying each one on both keys, over 6 rooms of 25 minutes:

| Ability | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| Cloak | 5.0 | 4.5 |
| Dash | 4.7 | 4.9 |
| Repair | 4.9 | 5.2 |
| Shield | 4.6 | 5.0 |
| Hook | 4.8 | 5.6 |
| Meteors | 4.6 | 5.6 |
| Blink | 4.5 | 5.9 |
| Blades | 4.4 | 5.7 |
| Helper | 5.0 | 6.9 |
| Pulse | 4.3 | 6.5 |

In this test they were used at random moments, except repair, which was saved for when nobody was hitting them. People will get more out of the ones that need timing, so
watch meteors and blades with real players.

### Consumables

What works once: up to three, in any mix, on the keys 1, 2 and 3 or with their buttons. The machines sell them, and what you carry drops if you are deleted.
Patch is one of them. The code calls all of them patches.

| Consumable | Worth | What it does |
|---|---|---|
| Patch | 25 | Heals 50 at once |
| Overclock | 30 | 40% faster for 10 s |
| Encryption | 45 | 40% less damage for 12 s |
| Reboot | 35 | Recharges both abilities |
| Bullet box | 30 | Fills the reserve of the weapon in the hands or, if it uses no bullets, of the other one |
| Frost grenade | 50 | Thrown up to 8 m away. Whoever is within 2.8 m when it lands goes at half speed for 3 s |
| Smoke | 40 | A cloud 7.5 m wide, where you are, for 6 s. Nobody can see who is inside |
| Jar | 40 | Catches alive the closest weak bug within 2.8 m, to take it home as [a pet](#bugs-in-a-jar) |

**People find them.** The first bug that somebody deletes in each life always drops a Patch, which cannot go to the inventory. After that, a leak drops something 4 times out of 100, a daemon 10, a
trojan 15, a sniffer 20, a shell 12, a worm 8 and a miner 15. The big ones always do.

**The frost grenade** lands 0.45 s after it is thrown, and a circle on the ground says where. Walls stop it, and so does a shield. It slows
bugs and vehicles too, and does nothing to the team of whoever threw it.

**Smoke** hides like the cloak, and from everybody outside the team: people, bots and bugs, also from those who are inside too.

- Shooting or throwing something from inside gives you away for a second. So a sniper rifle always shows its line before it shoots from there.
- What somebody hidden drives cannot be seen either, nor their helper.
- The hook, the pulse and the meteors do not end the smoke, as they do not end the cloak. Nobody hides behind spinning katanas.
- What is on the ground does not fly towards somebody hidden, who only picks up what they touch.
- Everybody can see the cloud, so it says that somebody may be there.

Before, only 33 out of 100 lives of a bot used one, and those of the easy ones almost never did. Simulated over 30 rooms of 15 minutes, before and after:

| | Before | After |
|---|---|---|
| Lives that use at least one | 33% | 71% |
| The same, of those that last over a minute | 50% | 86% |
| Times deleted per 10 min | 4.1 | 4.3 |
| Times deleted per 10 min: easy, normal and hard | 4.7, 4.2 and 2.6 | 4.8, 4.4 and 3.0 |

Nobody becomes harder to delete, and the island is about as violent as before. None is a must either. With 8 of 40 normal bots starting every life with one of a
kind, over 12 rooms of 15 minutes, to within half a deletion:

| Starts with | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| Nothing | 4.1 | 4.3 |
| Patch | 5.0 | 4.2 |
| Overclock | 4.8 | 4.4 |
| Encryption | 4.0 | 3.4 |
| Reboot | 3.8 | 4.4 |
| Bullet box | 4.1 | 4.3 |
| Frost grenade | 4.0 | 4.0 |
| Smoke | 3.5 | 4.0 |

People will get more out of the grenade and the smoke than bots do, so watch them with real players.

### Bugs in a jar

A jar catches a bug alive. It is used like any other consumable, with its key or its button, and nothing has to be aimed.

| Bug | Goes in with at most | Rarity |
|---|---|---|
| Leak, worm and the halves of a worm | 50% of its health | Common |
| Daemon, shell and miner | 35% | Rare |
| Trojan and sniffer | 20% | Ultra rare |

- **One sees when it can be done.** With a jar, the bar of each bug has a mark where it gets weak. From there on it has a jar above it, and the button of the jar lights up. Used too early, or on one of the big ones, it says why and is not spent.
- **The big ones do not fit:** The Firewall, The Goose, The Overflow, The Ransomware and The Monolith, and next to one the jar says so. Nor do helpers, and no jar goes through a wall.
- **It pays less than deleting it.** The bug leaves no tokens, weapon or anything else, save for what a miner had dug, which stays on the ground. It does not count as deleted, and nobody can sell it, dead or alive. So a jar costs 40 and gives no tokens back.
- **It is no way out of a fight.** By the time that a dangerous bug goes in, most of the fight is over. Another one comes back later, as after deleting it, and catching it ends the cloak and the truce, and gives one away in smoke.
- **The full jar stays in its place,** among the three consumables. To make room, press twice and the bug goes free. It never helps.
- **Whoever is deleted drops them,** and anybody with a free place can pick them up. Uploading takes them [home](#pets). Empty jars go to the inventory, as the other consumables.

What happens to them in each case:

| Case | The bugs in jars |
|---|---|
| Private match | They can be caught, and nothing goes home |
| Guest | They wait for the account, with the rest of the upload |
| Elimination | They go home with whoever uploads in time or wins. The rest lose them |
| The server stops or is updated | They go home, as if they had been uploaded |
| The connection drops | They wait with the bit. If it is deleted meanwhile, what is said afterwards names them |
| Leaving the match | Lost |
| Friends and allies | Of whoever used the jar. To hand one over, there is no other way than being deleted |
| Bots | They catch one at a time when they have a jar and nobody else is after them, never one whose weapon they could take. They upload it like the rest, and it goes nowhere |

With a pistol and a jar that worked from any distance, which is more than one can do, a normal bot alone with a Trojan needed 3.9 s instead of 5.4, and beat a sniffer 39 times out of 100 instead of 23. Over 150 fights of each. In 24 rooms of 40 bots for 14 minutes, with jars and as many without them, they delete each other as often, upload as often and get as many tokens out of bugs.

A bot only stops shooting to use its jar when nothing else is after it. When it did it in the middle of a pack, an easy one lost 38 of health to four daemons instead of 11, and was deleted 5 times out of 200. Now it loses 19 instead of 12 and is never deleted, and normal and hard ones lose about the same with a jar and without.

## Challenges

| Challenge | What it gives | How long |
|---|---|---|
| Permanent | Bodies, eyes and hats for your bit, and basic weapons | For ever, with no deadline |
| Weekly and monthly | Skins of basic weapons | For ever |
| | Other weapons with their skins, and abilities that have to be found | Protected for 7 days, then they can be lost |

- Permanent ones only look at what the account counts anyway, so each asks for a different way to play: riding, making pacts, hunting The Goose.
- They have [four levels](#more-levels-in-each-challenge). The first one gives the reward and the others, a mark.
- Once challenges have [opened](#the-first-day), what is locked is always in sight, with what it takes and how far along you are. It can be tried on in the menu.
- Everything a guest needs to look good is free: four bodies, two kinds of eyes, two hats and nine colours. The rest needs an account.
- Permanent rewards are never stronger. The weapons of weekly and monthly challenges can be, because in the end they are lost. Nothing random is ever paid for.
- Starting your statistics over keeps what you have unlocked, and with it the first level of each. The others start from zero with the statistics that they count.

### Weekly and monthly

Three new ones every Monday and two on the first of the month, at midnight UTC. They are drawn from the date, so every server has the same ones.

| Place | Asks for | Gives |
|---|---|---|
| First of the week | Deletions, sometimes with a certain weapon | A skin of a basic weapon, for ever |
| Second of the week | What adds up by playing: small bugs, riding, pacts, time, uploads | A shotgun with a skin (common) |
| Third of the week | A risk | A rifle with a skin, or repair (rare) |
| First of the month | A lot of anything that adds up | A raygun, a sniper rifle, a freezer or a laser with a skin, or blades (ultra rare) |
| Second of the month | A risk, several times | A raygun of The Firewall or The Goose, meteors or a helper (legendary) |

**What is worth most asks for the most.** The last place of each span always asks for something that is lost if it goes wrong, and has the best reward:

| Risk | In a week | In a month |
|---|---|---|
| The Firewall or The Goose | 1 | 4 |
| Winning a lot in one life and uploading it | 400 | 800 |
| Uploading from the middle with 200 won in that life | 1 | 5 |
| Buying in [the black market](#the-black-market) and getting out with an upload | 1 | 3 |

- **None asks for deleting a certain person,** such as whoever is in the lead. A friend could bring tokens, get in the lead and let themselves be deleted, and it would send everybody after one.
- **Nor for lasting a time,** which pays for hiding.
- **How long they take.** In 8 matches, easy, normal and hard bots do the one of 400 once every 1.0, 0.6 and 0.7 hours, the one of 800 every 7.5, 5.9 and 2.7, and the one of the middle every 2.5, 1.3 and 0.9. With 1,000, as it was before, an easy bot took 34 hours. The
  ones of the black market have not been weighed: it depends on how much people buy.

- The reward is shown before starting. Chance decides which challenge comes out, never what someone gets for doing it.
- They are dealt like cards: none comes out twice in a row, and all of them come out before any does again.
- None needs playing every day.
- Only the tokens won in the match count, not the ones that were brought in, nor the ones that somebody else had brought and dropped, and an upload has to take home at least 50 more. Otherwise going in and out would do.
- Whoever already has the skin gets a shotgun with a skin instead.
- A match counts for the week and the month in which it ends. Private matches do not count.
- What is protected does not leave the inventory when it is taken into a match, is never dropped (once [improved](#upgrades) it leaves a copy on loan), cannot be sold and takes up no room. If that ends during a match, it has to be chosen again for the next one. When the 7 days end it is
  like anything else that is stored. If there is no room left it stays, but nothing else comes in.
- Its price counts towards the 500 tokens that can be brought in. Nobody can take it away for a week, so without that it would be free power in every match.
- When there are weapons that are never sold, they can be added to the rewards.

## Levels

Permanent challenges end in some hours, and after them only the weekly and monthly ones were left. So people go up in level, and so do their weapons: always something close, and something far away. The numbers are in `packages/shared/src/mastery.ts`.

- **They are only for looks and to show them.** They change nothing in a match, cost no tokens and never come by chance.
- **They come from what the account counts anyway,** so what people had done before there were levels counts. Nobody had written down with which weapon the uploads from before were, so they are shared out by the time that each weapon had been in the hands.
- **Private matches do not count.** Starting over takes levels back to the start, but not what the house gave.
- **The final screen says what has gone up,** and how far the next level is, behind the press that unfolds the rest. A body, eyes or a hat that has just been won goes on with one press there, for the next life already.

### The mastery of a weapon

One number for each weapon, from 1 to 10. Deleting a bit with it counts 1. An upload counts 3, if it takes home at least 50 won in that life, as in the [challenges](#weekly-and-monthly). It is for the weapon that has been in the hands the longest in that life, so changing it just before does nothing. The uploads from before there were levels all count, because nobody had written down how much was won in each one.

| Level | Points in all | Easy bot | Normal | Hard |
|---|---|---|---|---|
| 1 | 1 | 6 min | 3 min | 2 min |
| 2 | 3 | 19 min | 10 min | 7 min |
| 3, the first mark | 6 | 37 min | 21 min | 14 min |
| 4 | 12 | 1.2 h | 41 min | 29 min |
| 5 | 22 | 2.3 h | 1.3 h | 53 min |
| 6, the second mark | 36 | 3.7 h | 2.1 h | 1.4 h |
| 7 | 56 | 5.8 h | 3.2 h | 2.2 h |
| 8 | 85 | 8.7 h | 4.9 h | 3.4 h |
| 9 | 130 | 13 h | 7.5 h | 5.2 h |
| 10, the third mark | 200 | 21 h | 12 h | 8 h |

- Hours are with the weapon in the hands, at the pace of bots in six matches of 15 minutes with the mix of the public ones. In 10 minutes they delete 1.4, 2.0 and 2.6 bits and upload 0.1, 0.3 and 0.5 times. There are twelve weapons.
- **Deleting the same person many times counts,** as it does in the challenges: two friends can go up like that, and all that they get is looks.
- **The marks are golden rings on the weapon:** one, two and three, the last ones with a light. They go on any weapon of that kind that one holds, over skins and paints, like a paint: whoever takes it does not get them. They hardly stick out, so the weapon is as easy to recognise.
- **The first weapon to get to level 6** comes with a weapon stand for the plot, which the house gives like [the risk trophy](#errands-from-the-house).

### The level of an account

It goes up with what one does on the island and never with the time nor with tokens, which can be brought in. Level *n* takes 20 × (*n*² − 1) points in all, so each one asks for a bit more than the one before, and there is no last one.

| What | Points |
|---|---|
| A leak | 1 |
| A daemon or a worm | 2 |
| A shell, a miner or a Trojan | 5 |
| A Sniffer | 10 |
| A pact | 20 |
| Deleting a bit | 30 |
| Helping to bring down The Monolith | 40 |
| The Firewall, The Goose, The Ransomware or The Overflow | 60 |
| An upload with at least 50 won in that life | 60 |
| A place with a prize in an elimination | 60 |

| Level | Points in all | Easy bot | Normal | Hard |
|---|---|---|---|---|
| 2 | 60 | 3 min | 3 min | 2 min |
| 5 | 480 | 26 min | 20 min | 16 min |
| 10 | 1,980 | 1.8 h | 1.4 h | 1.1 h |
| 20 | 7,980 | 7 h | 5.5 h | 4.4 h |
| 30 | 17,980 | 16 h | 12 h | 10 h |
| 50 | 49,980 | 45 h | 35 h | 28 h |
| 100 | 199,980 | 180 h | 139 h | 110 h |

- From 20 to 21 takes a normal bot half an hour, and from 50 to 51, an hour and a half. Two thirds of their points are from bugs: people who look for bits go quicker.
- **What others see:** the level, next to the name from the second on, and the marks of the weapon in the hands. Whoever is deleted by somebody also reads their mastery of that weapon. It is told with the name: of whoever is in sight or in the lead, and of one's own friends wherever they are. So it gives away nobody who is hidden.
- **Whoever hides from the ranking** shows none of it, neither the level nor the marks nor the mastery: to the others they look like a guest. They still see their own.

### More levels in each challenge

The first level is the challenge as it always was, with what it gives. The next three only leave a mark, with as many bars as levels: copper, silver and gold after the first one. Whoever had already done a challenge has the levels that they have reached.

| Challenge | Goals | At the pace of a normal bot |
|---|---|---|
| Get deleted | 10, 50, 150 and 500 times | 53 min, 4.4 h, 13 h and 44 h |
| Leaks | 50, 1,000, 5,000 and 20,000 | 6 min, 2 h, 10 h and 40 h |
| Tokens uploaded in one go | 750, 1,000, 1,500 and 2,500 | The best of 44 uploads was 1,140, and the best of 36 of hard ones 1,830 |
| Time played | 2, 10, 30 and 100 hours | |
| Daemons | 25, 300, 1,500 and 6,000 | 11 min, 2.2 h, 11 h and 43 h |
| Kilometres | 3, 15, 50 and 200 | They do not ride |
| Bits | 25, 100, 300 and 1,000 | 2.1 h, 8.5 h, 26 h and 85 h |
| The Goose | 1, 4, 12 and 40 times | 3.4 h, 13 h, 40 h and 134 h |
| Pacts | 3, 12, 40 and 120 | They only accept |
| Bits with the knife | 15, 50, 150 and 500 | 54 min, 3 h, 9 h and 30 h, with it in the hands |

The next level of one that has been done also counts for the closest challenge, in the menu and on the final screen.

## Inventory

What is yours, in one place: the basic, stored and protected weapons you can start with, the abilities, the collection of everything you have ever held, and the
challenges. Abilities, weapons and consumables have a card with a demonstration, played with the real rules of the game.

### Stored weapons and abilities

An account keeps up to 10 weapons and 10 abilities between matches. Skins come with the weapons.

| Moment | What happens |
|---|---|
| You upload with a weapon that is not basic, or an ability that has to be found | It is stored. If there is no room, it is sold for half its price |
| You start a match with a stored one | It leaves the inventory and is yours to lose |
| You upload again | It comes back |
| You are deleted or leave | It is lost. Whoever deleted you may take it |
| You swap it for another you find | It is lost: only what you carry at the end is uploaded, in your hands or on your back |
| The server stops | It comes back |

- Their prices count together towards the 500 tokens that can be brought in, so two legendary things do not fit. A trait adds 45.
- What can always be chosen, and protected weapons, take up no room, because they cannot be lost.
- Private matches lend a copy. Nothing comes in or goes out, and the final screen offers the copy again.
- A guest who creates an account in time gets what it carried too.

### Bullets, consumables and armour

They follow the same rules as weapons, so the inventory is where the next match is prepared with everything that got out.

| | Bullets and consumables | Armour |
|---|---|---|
| Room | 20 consumables, and four full reserves of each class of bullets | 10 pieces, each with the points it has left |
| If there is no room | Lost | Sold for half of what it is worth |
| Taking them | As many as a bit can carry: 3 consumables, and the bullets that fit on top of the ones that come with its weapons | One piece |
| What they count for of the 500 | What they are worth, and part of a token counts as a whole one | What it is worth, less what charging the missing points is worth |
| Selling them | Never | Half of what it is worth |

- **What everybody gets is only for that match.** Of the bullets, only what goes over the ones that came with the first weapons is kept, also after shooting some. The Patch of the first
  bug is not kept either, nor [the weapon that bugs lend](#the-first-weapon). Otherwise going in and out would make them out of nothing. They are still given when somebody else picks them up: a friend who drops them does not turn
  them into something to keep.
- **Buying to keep never pays in tokens.** Consumables and bullets cannot be sold, and armour sells for less than it costs, charges included.
- **Nothing goes by itself after a match.** All of it is chosen each time, in the menu or on the final screen, because it can be lost and may have been bought. What was chosen and has not gone yet stays chosen, also if the page is loaded again, as far as it is still at home, and the window that Play opens has it chosen. One button puts together [the same as the last time](#the-armoury).

### The armoury

The first tab of the inventory, and the wall of one's [house](#the-plot). There one puts together an outfit, which is a weapon, armour, consumables and bullets, and goes to the island wearing it. What is not at home can be bought with saved tokens. It is a
bet, like bringing tokens: what goes can be lost. Every number is in `ARMORY`, in `packages/shared/src/armory.ts`.

- **It sells what machines sell,** and never what is only found. The raygun does not go in, because it alone is over the limit.
- **It asks for what a thing is worth,** the same number that counts towards the 500. A machine asks for three quarters, so walking to one is still the cheap way. At home one pays for landing with it.
- **What is bought can be worth 250 at most until it has won something.** That is the limit of an outfit made only with tokens. What was found on the island does not count, nor the trait that the workbench has put on. What was bought stops counting when it comes back from a life that won at least 50 tokens (`LEAST_HAUL`), in tokens or in
  things. Otherwise landing and uploading at once, which takes eight seconds, would go round the limit. While it is out it counts too, because it may come back. So an outfit can go up to 500 with what one has won.
- **Only the limit that is closer is in sight,** of the 250 and the 500, what does not fit says so before pressing it, and the reason why something has not been taken is on the thing and next to the button. With both, people read that there was room in one, ran into the other and went in without armour.
- **No tokens go without being in sight.** The amount to bring in starts at none in each visit, and it is in the window that Play opens and next to the button of the armoury, and can be changed in both. From the plot one goes through that window too.
- **Nothing is spent until one presses a button with the whole price on it.** Choosing something that is not at home only adds it to the outfit. It stays behind if it is not bought, and the window that Play opens says so.
- **The same again.** The menu and the final screen offer the outfit of the last time in one press: what is at home goes, and the button says what the rest costs. Then there is still Play to press. Armour with less than half of its points is changed for a new piece. What nobody
  sells stays out, and it says so.
- **It never pays to buy and sell.** Weapons and armour give back half, and the rest nothing. It does not count as spent in the ranking either, or going round would raise a place.
- **A bigger house shows more and gives nothing else.** The small ones have a board with the two best weapons, three consumables and a piece of armour, and the loft has room for nearly everything. What one can keep is the same for everybody: more room would be strength for whoever
  has a tower. Neighbours never see any of it.
- **Whoever ignores it plays as before.** The menu has one line for it, and only once it has [opened](#the-first-day). Guests read that it needs an account.

With 8 of the 40 bots starting every life with each outfit and 8 more like them with a basic weapon, over 36 rooms of 14 minutes for each row. What is left over is the tokens and the things that they take home, less what coming in like that costs each time:

| Comes in with | Worth | Deletions per 10 min | Times deleted per 10 min | Left over per 10 min |
|---|---|---|---|---|
| A basic weapon | 0 | 1.9 | 2.0 | 390 |
| Machine pistol and Patch | 95 | 2.2 | 1.7 | 248 |
| Light armour, Patch and Overclock | 100 | 2.6 | 1.8 | 246 |
| Medium armour and Encryption | 135 | 2.1 | 1.5 | 223 |
| Machine pistol, light armour and Patch | 140 | 2.0 | 1.6 | 161 |
| Shotgun, light armour and 10 shells | 150 | 1.9 | 1.9 | 90 |
| Medium armour and three Encryptions | 225 | 1.9 | 1.5 | 34 |
| Rifle, light armour and Patch | 250 | 2.3 | 1.5 | -54 |
| Double barrel and medium armour | 250 | 2.1 | 1.7 | -135 |
| Rifle, medium armour, three Encryptions and 60 bullets | 430 | 1.7 | 1.4 | -286 |
| Burst rifle, medium armour and three Encryptions | 445 | 1.9 | 1.0 | 54 |
| Raygun, medium armour and two Encryptions | 500 | 2.4 | 1.0 | 153 |
| 250 tokens, to compare | 250 | 2.4 | 2.6 | 60 |

Chance moves the first two figures by two or three tenths, and what is left over by about 50.

- **No outfit pays for itself.** The best way of saving is still going in with nothing, so nobody has to buy. It is for whoever wants to fight better, or to feel like it.
- **Up to 250 it makes one a bit harder to delete, and with much more it can be twice as hard.** That is where the limit comes from. In two of the three outfits above 400 a good weapon and good armour came together, and those bits uploaded two or three times as many tokens as with nothing.
- **From 140 to 250 there is hardly any difference,** so a cheap outfit is nearly as good. The dearer one is for trying other weapons.

Whether newcomers suffer, with easy bots that start with a basic weapon among others. First 8 of the 40 came in with each outfit, and nothing could be told apart: newcomers were deleted between 2.6 and 3.0 times whatever the others wore. Then 24 of the 40 did, in every life, over 48 rooms for
each column:

| Newcomers, when 24 of the 40 come in with | A basic weapon | 140 | 250 | 500 |
|---|---|---|---|---|
| Times deleted per 10 min | 3.0 | 3.1 | 3.3 | 3.0 |
| Deletions per 10 min | 1.4 | 1.2 | 1.2 | 0.8 |
| Lives that end in the first minute | 24% | 25% | 29% | 23% |

- **Newcomers pay for it.** Measured again in two more groups of rooms, each with its own comparison, 250 gave the same: with 24 of the 40 equipped, newcomers are deleted about 10% more, delete 15 to 20% fewer, and between 25 and 31% of their lives end in the first minute, when without outfits it is
  between 22 and 24%. It is not chance. The coast, the truce and [the first weapon](#the-first-weapon) keep it from being worse.
- **A lower limit would not spare them.** With 140 they were deleted about as much and deleted as few as with 250, so the limit stays there. With 500 they delete far fewer. What matters is how many come in equipped: with 8 of the 40, nothing could be told apart.
- **How big the bet is.** Whoever is learning makes about 300 tokens in half an hour, and whoever plays well 825. Wearing one of 100 in every life costs them about 430 in that time, compared with going in with nothing, and one of 250 about 1,450. So whoever is learning can wear a cheap one in
  two or three lives of an evening, whoever plays well always, and one of 250 is for a special occasion.
- Bots do not plan around what they wear. People will get more out of it, and the better ones will wear it more often: watch in the [balance report](telemetry.md) how much goes into the armoury and how newcomers do. If it is too much, `ARMORY.most` is the first number to lower.

## Pacts

A team is one boss and up to four allies. The boss buys a bomb vest and offers it to another bit, who has 10 seconds to accept.

- **A bot says yes unless it does much better:** more than 60 tokens above the boss, or a weapon two tiers better. It only counts what is in sight, so the screen can say it first: the machine says who is around and what they would
  answer once the vest is paid, and the key says it again before the offer. A person decides, and nobody can know. The vest is only spent when somebody accepts.
- Whoever presses the key next to somebody without a vest is told that it takes one and where to get it.
- The ally takes 25% less damage and shares what the team earns.
- The vest explodes only on betrayal: attacking the boss, or running more than 25 m away while the boss is under attack. The first
  hit on the boss only brings a warning, so a stray bullet is forgiven.
- The boss cannot trigger it and gains nothing from it: the blast destroys everything the ally carried.
- Earnings are split evenly between members nearby, and each vest costs twice the previous one.

## The sign of peace

Meeting somebody is a choice between getting on and fighting. `G`, or its button, raises a white flag over your bit for 5 s: "I am not shooting". A flag and not a colour, so that everybody can tell it
from afar.

- **It costs nothing and binds nobody.** It stops no shot, and it goes at once with your first shot at a bit, with anything else of yours that hurts one, and not with hunting. It can be raised again 8 s
  after the last time. What was already in the air does not count, and neither does the first stray shot at somebody while you hunt.
- **It says nothing about whoever is hidden:** nobody can see the flag of somebody they cannot see.
- **It is not the truce** of whoever [has just landed](#the-first-weapon), which nobody has to ask for. A shot at a bit ends both.
- The first time that somebody close raises it, one line says what it means and how to answer.

Bots that see it within 13 m decide once. Those that say yes raise theirs, so that one learns that it works, and leave you alone for 20 to 40 s. How likely that is:

- More with a good temper and the likelier they are to lose. Less for each token and weapon they could win, and much less in the middle of a fight that they are winning.
- **Whoever says no does not think again for 30 s,** so insisting is no use.
- A few of those who look for trouble say yes, wait a second and a half and attack.
- **Going back on it is remembered.** The bots that see somebody shoot with the flag up do not believe them again in that life, nor does whoever had accepted and is shot at a moment later. A new life starts clean.
- They raise it themselves too: the ones that would lose, the ones with more than 150 tokens and those next to a bug with a weapon in its hands. While it is up they keep their word, unless somebody hurts
  them. The bots of a team keep the peace of their boss.

With 40 bots, over 24 rooms of 10 minutes after 4 of warming up, and the same without the sign:

| Every 10 minutes, for each bit | Without | With |
|---|---|---|
| Is deleted | 2.21 ± 0.07 | 1.96 ± 0.06 |
| By another bit | 1.95 | 1.70 |
| Tokens uploaded | 248 | 279 |
| Flags that go up on its screen | 0 | 4.7 |

| When it sees a flag | Yes | No | Yes, and attacks |
|---|---|---|---|
| Not fighting with them | 49% | 50% | 1% |
| Fighting with them | 9% | 91% | 0.1% |

- **It is a help and not a shield.** Eight peaceful bots that raise it every time they can are deleted 1.35 ± 0.07 times, against 1.75 ± 0.15 for the same eight if they never do, over 12 rooms each. In the middle of
  a fight, 2% of the answers they get are yes. They do not take more home.
- About a tenth fewer deletions is what peace costs the island. If it turns too quiet with people, `PEACE.yes` and `PEACE.ask` in `content.ts` are the first ones to move.
- **To be seen with people:** whether they use it to get close and shoot first, and whether a flag that means so little is still worth raising.

## Friends

"Play with a friend" gives a link. Whoever opens it plays in the same public match and in the same team, up to three. What they upload counts, as for anybody.

- **A team without a boss.** Friends cannot hurt each other, so there is nothing to betray: no vest, no explosion, no less damage. Each one goes wherever they like, and leaves when they
  like. Coming back is opening the link again.
- **They share as in a pact:** what either of them picks up is split between those who are close.
- **They land together.** Next to a friend who is on the coast or, when all of them are inland, on the coast closest to the one nearest to the sea. That also goes for coming back after being
  deleted. It is always as far from everybody else as any other landing, and 50 m from a friend who has fought another bit in the last 15 seconds. Coming to help takes a walk.
- **They see each other:** on the map wherever they are, with an arrow at the edge of the picture, and also when they are cloaked or inside smoke.
- **They can still make pacts.** One of them buys the vest, and the ally is on the side of all of them. Its boss is still whoever gave it the vest. The three places of the friends are always taken,
  so there is room for two allies. Nobody can offer a pact to somebody who came with an invitation: they would end up against their own friends.
- **The rest do not know who came together.** Watch whether that feels unfair.

What two people could do with it is what they already could in a pact or by meeting in a match: leave a weapon on the ground for the other, or be deleted by a bug so that the other takes half of
the tokens. Being together from the start makes it quicker. Half is always lost, nobody wins deletions that way, and it does not count as a pact for any challenge.

## The island

Up to 400 × 280 m for 40 bits, bots included. Rooms fill with [bots](#bots) when people are missing.

**It goes in rings, and how far in one goes is how far one has come.** Everybody lands on the coast. What lives further in is harder and gives more, so nobody has to be told where to go next.

| Ring | Bugs | What there is | How it looks |
|---|---|---|---|
| Coast | Leaks and worms, always one close by. None with a weapon | Where one lands. Simple chests, and a scooter at the end of each road | Green: farms, lakes and woods |
| Inland | Packs of daemons, Trojans, shells, miners and The Goose | Villages by the roads with a machine in each, and better chests | Orange, with some darker woods |
| Middle | More daemons, Sniffers, The Firewall, The Ransomware, The Overflow and the rest | The best chests and most tokens, and [the square](#the-square) | Violet: ruins and crystals, deeper towards the centre |

- **Every bug belongs to a ring** and comes back in it. It may follow somebody out of it, but not for long. The Goose never goes to the coast by itself.
- **The colour of the ground says where one is,** and the map has a dotted line around the inland and another around the middle.
- **The small map has two faces:** the whole island, or a radar around one's own bit, about twice as wide as the picture. `N` or the button next to it changes it, and it stays as it was left. What is out of the radar but
  already on the map of everybody waits at its edge: the closest machine, the workshop, the team, whoever leads, MK5 weapons, the market and The Monolith.
- **The radar never gives a rival away:** not them, nor what they ride, nor their helper. Only the leader and the MK5 weapons, which are on everybody's map anyway. It shows machines, chests, free vehicles, bugs and what is on the
  ground. To be surprised is part of the game. A chest or a vehicle that goes away while one looks does say that somebody is there: that is for whoever pays attention.
- **A map is read at a glance.** Each thing has one icon, the same on both maps and in the legend, with two or three words. What is behind is seen through them, and more so when somebody is there.
- **Walls in the ruins stop bullets,** so the middle has more cover than the rest, for whoever goes in and for whoever waits there.
- **Bots do the same as people should:** the ones with nothing hunt by the sea, the ones with something to spend look for a machine, and the well armed go in.

### The square

In a match nobody could tell where things were: most machines were in villages far from the middle, all of them looked alike, and the black market jumped between five places in the ruins. Now what is most worth having is in the middle of the island, where
its two roads cross. `SQUARE`, in `world.ts`, says where.

- **The workshop is in the middle of it,** golden and with an arrow up on a mast. There is only one, and only there are weapons improved.
- **Four machines around it,** which sell the same as the rest. Villages keep one each, so that the first weapon is never far.
- **The black market opens on one of the four roads that leave it.**
- **Being crowded is the point.** Everybody has to go to the same place for what makes one strongest, so getting there and getting out is part of the price. There are crates at the corners to hide behind.
- **It can be seen from afar.** The workshop and the open market have a beam of light, gold and violet, and every place has its name over it. The beams start above the heads, unlike the one of whoever uploads, and fade as one comes close, so that they cover nobody.
- **Arrows at the edge of the picture** say which way the workshop, the closest machine and the black market are, and how far, when they are out of sight. The closest machine has none when it is one of the square. They are faint until what one carries pays for something there. The one of the market is only there while it has something left or is about to open.

Eight matches of 20 minutes with 40 bots, and the same ones as it was before:

| In each match | Before | Now |
|---|---|---|
| Deleted within 22 m of the workshop | 2 | 9 |
| Deleted in all | 181 | 175 |
| MK2, MK3 and MK4 | 39, 5 and 0.1 | 16, 3 and 0.4 |
| Bought in the black market | 3.1 | 3.6 |
| Uploads | 20 | 24 |

- **It moves where people are deleted, not how often.**
- **Improving a weapon is rarer,** because one has to go in for it. Bots go less than people will: watch `t_buy`, and whether whoever is learning ever gets an MK2.

### What changed with the rings

A bot that starts with a basic weapon, over 16 rooms of 14 minutes on the island that there was before, of 300 × 210 m and with everything mixed, and on this one:

| | Before | Now |
|---|---|---|
| Ends before 30 s | 25% | 10% |
| Median life | 61 s | 116 s |
| Uploads | 4% | 10% |
| Ends without having found another weapon | 56% | 54% |
| Seconds until it meets another bit | 8 | 24 |
| Times that a bit is deleted per 10 min, all of them | 4.4 | 2.5 |
| Of the way along the coast, with a bug in sight | 52% | 90% |
| Tokens from bugs for each bit in 10 min: coast, inland and middle | 659, 455 and 741 | 862, 1,009 and 1,481 |

- **It gives time to grow, not a weapon.** Lives last twice as long, but as many as before end with the basic weapon. That is what [the first weapon](#the-first-weapon) is for, which came later.
- **Half of the stretches of coast without a bug in sight take under 2 s to walk,** and nine out of ten under 6 s. Before it was 5 and 17.
- **More tokens go around,** about 70% more for each bit, because there are more bugs for the same people. Prices have not changed: watch whether things get too cheap.
- **Bots go in as they grow:** 86% of the time of those with nothing goes on the coast. Those with a weapon and armour spend 54% inland and 26% in the middle.
- The tables of weapons, abilities, armour and what is brought in come from the smaller island, where everybody was deleted more often. They still say what is better than what.

| Bug | Behaviour |
|---|---|
| Leak | On the coast, and a few inland. Slow and nearly harmless |
| Daemon | From the inland on. Hunts in packs; senses you from further away at night |
| Trojan | Up to ten, inland and in the middle. Looks like a leak from afar, but a shotgun, a rifle or a machine pistol sticks out of its back. Up close, it draws |
| Sniffer | Up to three, in the middle. Keeps its distance, aims with a sniper rifle and moves aside after each shot |
| Shell | Up to thirteen, inland and in the middle. Armour in front and skin behind. Turns slowly |
| Worm | Up to thirty, most of them on the coast. Splits in two when it is deleted, once |
| Miner | Up to ten, inland and in the middle. Never moves. Digs up tokens while nobody is around, and calls for help when it is attacked |
| The Firewall | One, at the centre of the ruins. Paints the ground red before it strikes, and [throws things](#the-big-ones-from-afar) at whoever shoots from afar |
| The Goose | One, always loose. Faster than you. Honks and paints a small circle right before it bites. Runs in a straight line at whoever shoots from afar, or hits it for 5 s without being reached. Nobody knows who wrote it |
| [The Ransomware](#the-ransomware-and-the-overflow) | One, in the middle. Slow and tough. Freezes, and then comes to take tokens |
| [The Overflow](#the-ransomware-and-the-overflow) | One, in the middle. Sweeps the ground with a laser. The less health it has, the bigger and the more dangerous |
| [The Monolith](#the-monolith) | Now and then, inland or in the middle. Announced on the map. Takes several bits, and pays all of them |

- **Shell.** Its armour takes what hits it from the front. From behind nothing does, and it hurts half as much again. It drops the piece that everybody sees on it, with what
  is left, or half charged: whoever gets behind it takes the piece whole.
- **Worm.** Its halves have half of everything, so between them they drop what one worm should. It counts as one deleted bug, when the last half goes.
- **Miner.** It finds a token every 2 s, up to 60, and they lie next to it for everybody to see. It stops while somebody is within 13 m, so waiting next to one is good for
  nothing. At the first blow the small bugs within 20 m come for 8 s, but not the ones with a weapon. It does not see whoever is hidden, so then nobody comes.
- All of them come back somewhere else in their ring, like the ones with weapons, and never close to anybody.

### The big ones from afar

Somebody with a pistol who only walked backwards deleted The Firewall every time, in 22 s and without a scratch. The same went for The Goose, which bit once, and nearly for the other two. So now:

- **The Firewall, The Ransomware and The Overflow throw something** at whoever hurts them from where they do not reach, every 3 or 4 seconds. It falls where that bit is going to be, 0.85 s later and with the ground in red, for 26 or 20. Whoever walks in a straight line is hit, and whoever turns is not.
- **The Goose stops, honks and runs in a straight line,** at more than twice its speed, to where somebody was. Whoever steps aside is safe.
- **It also does it after 5 s of being hurt without reaching anybody,** however close they are. Each hit with a knife pushes it back, and it stops to bite, so whoever walked backwards hitting it was never touched. Making it faster did not help: at 265 it fell in half the time. Those seconds go down little by little when nobody hurts it, so hitting it slowly is not free either.
- **Left alone for 20 s, The Firewall and The Goose mend,** 1% every second. The two with a weapon do not: they are for several, who come and go, and when they did bots never brought them down.

| One with a pistol, 24 tries, or 60 for The Goose | Before | Now |
|---|---|---|
| The Firewall, walking backwards | Always falls, no damage | Never falls: it deletes them |
| The Firewall, dodging what it throws | Always, no damage | Always, no damage |
| The Goose, walking backwards | Always, 10 of damage | 32%, 90 of damage |
| The Goose, walking backwards with a knife | 93%, 2 of damage | 17%, 81 of damage |
| The Goose, with a knife and from side to side | Always, 1 of damage | 97%, 35 of damage |

Among bots the charge from close by changes little: in matches of 12 minutes The Goose falls 2.1 times (2.3 before, over 8 and 6 matches). One alone has it harder: a hard one with a shotgun brings it down 63% of the times (90%), and it deletes 42% of the easy ones with a pistol that go for it (8%). What is thrown did not change much either: over 12 matches of 18 minutes The Firewall falls 0.8 times in each one (1.0 before), The Goose 3.4 (3.9), The Overflow 0.8 (0.9) and The Ransomware 0.9 (0.8).

### The Ransomware and The Overflow

The two big ones of the middle ring, about as wide as The Firewall. They are for a couple of bits, or for one who is well prepared and quick, and they take long enough for others to hear it and come. What they drop is for anybody, unlike the loot of
The Monolith: here, whoever helps you may also be who takes it from you.

| | The Ransomware | The Overflow |
|---|---|---|
| What it is | A padlock with legs | A leak that does not fit in its tank |
| Health and tokens | 1,500 and 180, plus what it has taken | 1,300 and 220 |
| Weapon | Freezer: seven shots in a row | Laser: a ray of 1.3 s, and up to 2 |
| Warning before it shoots | A line, for 0.7 s | A line, for 0.9 s |
| Blow all around, 1.9 m from its edge | 20, with 0.8 s of red ground | 26, and up to 39, with 0.9 s of red ground |
| It leaves | The weapon it uses, a rare or ultra rare ability, medium armour, a consumable and energy | The same |

- **From where they do not reach, they throw something.** See [below](#the-big-ones-from-afar).
- **Everything is seen and heard before it hurts.** The line is the one of the sniper rifle, which everybody already knows, with a noise when it appears. The blow has the same red circle as The Firewall, and is there so that nobody can hug them. It hits exactly what is red: they stop when it appears.
- **They stand still to shoot, and stay with the same one until they have,** whoever hurts them meanwhile. While they reload, between 2 and 3 s, they do not even strike whoever is next to them: that is the moment to go for them.
- **The Ransomware only robs whoever has been frozen.** It slides up to them in at most 1.2 s, if they carry something, opens for 0.65 s and keeps half of their tokens, as much as they would have dropped. Its other blows only hurt, also those next to the one it has come for, so there is one thing to learn: not to be frozen. From close there is no way out of it. From 8.5 m there is
  time to walk away, so distance is what protects one's tokens. What it has is written over it, and falls when it is deleted. It is not lost with time: the more it has robbed, the more it is worth to go for it together.
- **The Overflow** goes from 42 to 62 of radius, and from green to yellow and red. Its ray comes out hotter each time, never hotter than in our hands, lasts longer, turns a bit faster and rests less. Being bigger, it is also easier to hit.
- **Its line says how to escape.** Half of the times it follows its target, and half of the times it waits ahead of it. Whoever walks away from the line gets away from the ray, and whoever goes on without looking walks into it. It turns so slowly that walking around it from close
  by is faster, but not with a heavy weapon and from afar.
- They never start within 20 m of a machine, and come back 5 minutes later somewhere else.

In a model of a person with a pistol at 5.5 m of each one, in the open, damage per minute:

| | The Ransomware | The Overflow, whole | The Overflow, about to fall |
|---|---|---|---|
| Stands still | 620 | 1,400 | 2,600 |
| Walks around it without looking | 340 | 140 | 310 |
| Reacts to the line in 0.3 s and walks away from it | 220 | 0 | 0 |

Bots with a rifle, light armour and a Patch, alone with it, over 24 tries for each number:

| | One normal | One hard | Two normal | Two hard | Three normal |
|---|---|---|---|---|---|
| The Ransomware | 13% | 38%, in 57 s | 96%, in 21 s | 100%, in 17 s | 100%, in 13 s |
| The Overflow | 38% | 100%, in 29 s | 100%, in 16 s | 100%, in 13 s | 100%, in 11 s |

In 16 simulated matches of 20 minutes with 40 bots, and as many without them:

- **The Overflow falls 2.3 times an hour and The Ransomware 2.0,** so there is one of them every 14 minutes. Two bits do it, or more: up to six. Only 2 times out of 23 did one alone, without counting who took less than a twentieth of its health.
- The Ransomware robs 6 times an hour, about 75 tokens each time, and had between 0 and 367 when it fell.
- They delete somebody 13 times an hour between both, when Sniffers do it 32.
- A bit is deleted 2.2 times every 10 minutes, the same as without them, and bugs drop as many tokens as before.
- A step takes 2% longer.

Bots go for one if they are good or well armed, or if somebody is already at it. They keep out of its blow, walk away from its line, and leave everything for a weapon on the ground that nobody sells and is better than theirs.

### The Monolith

A pile of old computers with a screen for a face, over four times as wide as a bit. It is there so that meeting others can also be good news: nobody can beat it alone, and everybody who helps is paid.
Nobody is made to get on, and once the loot is picked up it is like anything else one carries.

- **It is announced a minute before,** with one notice, and a mark and a countdown on the map. The first one comes two and a half minutes after a match opens, and then there is one every 7 to 9 minutes.
- **It falls on open ground,** inland or in the middle: far from the coast, from the villages, from everybody and from where the last one fell. The ground is red for the last 3 s. If nobody beats it, it leaves after 3 minutes.
- **It hardly moves,** at most 3 m from where it fell. Hooks and pushes do nothing to it, and the cold only slows down its steps.
- **It has 6,000 health and gets back 30 every second.** That is most of what one bit takes from it, so alone nobody gets anywhere, and with each one more it goes much faster.
- **It gives bullets as it breaks:** each twelfth of its health that it loses, everybody who is at it gets a magazine. Otherwise they would run out first.

It has three attacks, always in the same order. The rest between two of them goes from 1.6 s to 0.9 as it loses health.

| Attack | Whom it is for | Warning | Damage |
|---|---|---|---|
| Raises its arms and hits all around, 6.7 m | Whoever is close. If nobody is, it skips this one | 1.2 s | 40 |
| A ray along the ground, 26 m long and 3 m wide | The three who are furthest | 1 s | 34 |
| Something falls where each one stands, three times in a row | Everybody, so nobody can stay still | 0.9 s each | 20 each |

It answers whoever hits it from up to 25 m, further than any weapon reaches. Who only passes by is left alone from 15 m on. A wall stops the ray, but not what falls.

**The loot.** 2,000 tokens, whoever comes, and three prizes: a sniper rifle, a freezer or a laser, a heavy armour and a legendary ability.

- **Who has a share:** whoever has taken at least 4% of its health from it, which is a bit more than a magazine of the pistol. One shot from afar gets nothing. What their helper and their meteors do counts as theirs. Being hit or healing does not
  count, to keep it simple.
- **How much:** half of the tokens is the same for all of them, so that it is not a race, and the other half goes by what each one did. The more they are, the less for each, so bringing friends to stand around does not pay. While it lives, everybody
  sees at the top of the screen what their share would be.
- **The prizes** go to three of them at random, or to fewer if they are fewer.
- **Each one can only see and take their own.** It waits for 90 s, with a mark on their map.
- **Whoever is deleted during the fight keeps their share,** and can come back for it. Otherwise deleting the others just before the end would be the best way to get more. Whoever has left the match has none, and the rest share it. A connection that
  drops has the usual minute to come back.
- **In a team,** each one has a share, and the tokens are split between those close by, as always.
- It counts as a deleted bug for all of them.

**Bots** go to it if they are close enough and have a weapon to speak of, more of them the more they look for trouble. Next to it they leave the others alone and let a stray bullet pass, except one out of ten, who never does. Once it has fallen
that is over, and they do as always: whoever carries a lot is worth chasing.

Bots of the usual mix, alone with it on an open island, with whatever weapon they happen to have, over 40 tries for each number:

| How many | Beat it | Seconds | Deleted |
|---|---|---|---|
| 1 | 0% | | 0.0 |
| 2 | 8% | 122 | 0.1 |
| 3 | 38% | 101 | 0.4 |
| 4 | 63% | 76 | 0.8 |
| 5 | 88% | 66 | 1.2 |
| 6 | 98% | 50 | 1.2 |
| 8 | 100% | 40 | 1.7 |

One hard bot with a laser, heavy armour and consumables never takes more than a fifth of its health. Two like that do beat it, 37 times out of 40.

In 16 simulated matches of 25 minutes with 40 bots, and as many without it:

- **It fell 33 times out of 48.** Never with up to four around it, 11 times out of 18 with five or six, and 22 out of 25 with more. The usual is six or seven at once and 50 s, from the first hit to the end.
- **Seven have a share,** those who were deleted meanwhile included. The one who did the most gets about 400 tokens, and the one who did the least 190.
- **Half of the tokens stay on the ground,** nearly all from bots who were deleted and do not make it back in time. People should do better: watch it with them.
- **Each time, three or four bits are deleted around it** while it lives, seldom by it, and three more in the minute after it falls.
- A bit is deleted 2.4 times every 10 minutes, against 2.3 without it. Bugs drop 3% more tokens.
- A step takes about 5% longer, measured side by side on a busy computer.

### Chests

Purple or golden, with straps, so that nobody takes the wooden crates for them. The code calls them boxes. Twenty-five at once, in 186 places next to houses, in ruins and in farms. The `use` key opens one: 2 s of standing still.

| Inside | Coast | Inland | Middle |
|---|---|---|---|
| Chests at once | 9 | 9 | 7 |
| Bullets, usually of a class that whoever opens it is short of | 80% | 80% | 90% |
| A consumable, always when there is nothing else | 70% | 70% | 80% |
| Armour | 15%, light | 25%, light | 60%, two out of three medium |
| One of the weapons that machines sell | 8%, the cheaper the likelier | 16%, the cheaper the likelier | 35%, the dearer the likelier |

The ones in the middle are golden with dark straps, and the rest the other way round.

- **Never tokens or special weapons.** Chests are for getting ready, not for getting rich.
- **It all falls to the ground,** where anyone can take it.
- **Everybody hears it,** also when whoever opens it is cloaked or inside smoke. The noise says where the chest is, never who is there.
- **Walking, shooting, a dash or any hit stop it,** and it has to start again. A shield keeps it going, as with an upload. Nobody does both things at once.
- **One bit at a time.** Whoever comes later has to stop the first one.
- **From any side.** They only stand where whoever walks straight to one gets close enough to open it. Against the thin walls of the ruins, 3% of the walks ended on the other side, out of reach and without a word. Nobody opens one through a wall.
- **Nobody can wait for one.** It goes 4 s after it is opened. Another one turns up 100 s later in some other place of the same ring, chosen at random among those with nobody within 22 m.

When the three new bugs and the chests came, still on the smaller island, over 40 rooms of 12 minutes with 40 bots, before and after:

| | Before | After |
|---|---|---|
| Times deleted per 10 min | 4.2 | 4.2 |
| Tokens that bugs drop, for each bit in 10 min | 496 | 531 |
| Tokens on the island | 2,870 | 3,120 |
| Consumables that a bit carries | 1.2 | 1.3 |
| Wearing armour | 53% of the time | 58% |

- Chance alone moves the deletions by a tenth, so the island is as violent as before.
- In an hour, bots delete 481 worms, 117 shells and 71 miners, and open 301 chests. At 8% that is 24 weapons, when bugs bring about 200.
- A miner has 21 tokens next to it when a bot gets to it. Bots leave alone the ones that have hardly any. With fewer bits around the heaps should be bigger: watch it with people.
- A step takes 0.25 ms against 0.27 before. The new things cost 12% more, and looking first at whether anybody is close to what is on the ground saves more than that.

Vehicles: electric scooters run out of battery and recharge next to a machine. Motorbikes are faster and carry a passenger, who can
shoot; the driver cannot.

### What the key does

`F` does one thing at a time, and the label says which. The order is the one of what somebody means:

1. Accept a pact, take a weapon or an ability from the ground, and get off a vehicle.
2. **What one has walked up to:** a chest, a machine within a step of its walls, and somebody to offer a pact to within 2 m.
3. A vehicle.
4. What is only around: somebody to offer a pact to, and a machine a bit further.

**A vehicle goes before 2 for 3 s after being hurt,** because it is the way out, and when it is more than twice as close as the rest: one has run to it. Not for whoever leans on a machine, where a scooter left there is right under them. Before, the closest won and a machine was always the last:

| Walking up to it from 16 sides | Before | Now |
|---|---|---|
| A machine with vehicles where they start: the machine opens | 73% | 99% |
| A machine or a chest that one has ridden to: it opens, and one does not ride off | 11% | 97% and 100% |
| A vehicle next to a machine: one can ride it on the way there | 95% | 93% |
| The same, just hurt | 95% | 95% |
| Going back to the vehicle left next to a chest | 100% | 100% |

### When the connection drops

The bit stays where it was for 60 s, still and defenceless, and the page goes back to it by itself (`RESUME_SECONDS`, in `protocol.ts`).

- **The page says so:** that the bit is there, the seconds left and, afterwards, that it has probably gone. It never stops trying in the first five minutes. Whoever goes to the menu, closes the page or reloads it is offered to go back as soon as it opens
  with a connection.
- **Nothing is lost in silence.** Whoever is late reads once what went with the bit and why: with an account also the next day, and without one in the same page for 15 minutes, which is what an upload waits. Afterwards it says that nothing is left.
- For the first 3 s it is only two words, because most cuts are over by then. `Esc` asks before going to the menu.
- **It is no way out of a fight.** Left alone among 40 bots, 83% of 135 bits were still standing after 20 s, 78% after 60 and 74% after 120. More than half of those who fall do it in the first ten seconds, whatever the limit is.
- It was 20 s, and a tunnel cost everything. Most tunnels and lifts take less than a minute. With more, those who never come back would take up the places of a match.

### When a new version comes in

Whoever is playing hears it a minute before (`UPDATE_SECONDS`, in `protocol.ts`), with a countdown that stays in sight.

- **Nobody loses what they carry.** When the time is up everything goes home, as if they had uploaded it, and the sign says so from the start: otherwise everybody would run to upload.
- **Nobody starts another life** meanwhile, and whoever loses the connection can go back to their bit. If nobody is left alive, it does not wait.
- **The page loads again by itself** once the new version is there, in the menu and only with nothing to lose: never on top of a final screen, while somebody writes, or while a guest has something waiting for an account.
- It is only for updates. When the computer restarts or something fails, everything goes home at once and the final screen says so.

## Bots

They follow the same rules as people and know nothing that a person could not see: a cloaked bit is lost to them too. All of them think
alike. What changes is how soon they react, how well they aim, dodge and judge a fight, and how often they see the right moment for an ability.

| Level | How it plays | Face next to its name |
|---|---|---|
| Easy | It knows what everything is for, but reacts late, aims so-so and does not dodge | Wide open eyes |
| Normal | It dodges now and then, carries a Patch and keeps out of fights that it would lose | Half closed eyes |
| Hard | It keeps the distance that suits its weapon, uses each ability for what it is good for, buys armour and consumables, and uploads before it gets greedy | A frown |

- **Public matches** have 4 easy ones, 4 normal and 2 hard out of every 10, so there is always somebody to beat and somebody to fear.
- **Whoever creates a match** chooses that mix or a single level.
- A better bot is not worth more: what it drops is what it carries, as with everybody.
- Some look for trouble and others leave you alone, whatever their level.
- They [make peace](#the-sign-of-peace), but do not ride or offer pacts. They accept them, defend their boss and, now and then, betray.

`npm run arena` makes them compete. In 2,500 duels between each two, with the same basic weapon and abilities, normal beats easy 79% of the time,
hard beats normal 76% and hard beats easy 90%. In 40 matches of 15 minutes with the mix of the public ones:

| Every 10 minutes | Deletes | Is deleted | Tokens uploaded |
|---|---|---|---|
| Easy | 1.3 | 3.1 | 55 ± 11 |
| Normal | 2.0 | 2.1 | 167 ± 18 |
| Hard | 3.2 | 1.4 | 496 ± 31 |

On average a bit is deleted 2.4 times, and 2.0 with hard ones only. On the smaller island that there was before [the rings](#what-changed-with-the-rings) it was between 4 and 5.

**Hard bots see no further than normal ones** (`sight`, in `BOT_LEVELS`). They used to, and since the rings that left them hardly better than the normal ones in a whole match, although they won as many duels: they deleted 2.4 times, were deleted 1.7 and
uploaded 214 tokens.

- **A bot buys, uploads and goes further in only when it has nobody to attack.** There are more bugs on the bigger island, and whoever sees far always has one in sight. Hard ones spent 82% of the time after bugs and 10% with nobody to attack, when before the rings it was
  48% and 38%. Now it is 57% and 35%.
- **So they carried tokens and did not use them.** They spent 70 every 10 minutes, and now 379.
- **The easy ones pay for it.** They upload 55 tokens instead of 92 and are deleted 3.1 times instead of 2.9. The normal ones hardly notice, and the island is no more violent than it was.
- Measure them again in whole matches when the island or its bugs change: duels do not show this.

## Phones and tablets

The same match with the same rules, upright or on its side. The left thumb walks and the right one aims, each with a stick that appears where the thumb lands. The one
that aims shoots when it is pushed further, and a tap shoots once. One button says what `F` would do. What goes somewhere (dash, blink, hook, meteors and
the frost grenade) is aimed by dragging from its button, and coming back to it cancels. With just a tap, what moves the bit goes where it walks and
the rest where it aims.

A tablet held upright and an unfolded phone are between the two shapes, and the camera goes further away in them so that they see about as much of the island as a small phone.

Thumbs get a little help to aim, because they cover what they aim at. The browser gives it, with what the player can see:

- It never looks at whoever is hidden, out of the picture, behind a wall or out of reach.
- It turns the weapon by at most 60% of what is missing, within 11 degrees, so the thumb is always in charge.
- It has to stay behind a mouse. In a model of three players shooting at somebody who dodges, over the pistol, the fast rifle and the freezer at 150, 250 and 380
  units, a thumb goes from 21.6 to 25.6 of damage per second. An ordinary mouse makes 30.0 and a good one 36.7. It is a model: watch it with people.

The menu, the plot and the city work both ways too, in any size from 320 x 568 and away from the notch of the phone. Going back, with the button of the phone or with a finger from the edge, closes what was
opened last, and in a match it asks before leaving.

### Installing it

There is no app in any store. The game can be put on the home screen from the browser, and then it opens without bars. On a phone or a tablet the menu says so until it is put away, and afterwards it stays among the options. What it
offers is what can be done there: the button of the browser if it has one, the steps to follow by hand, or which browser to open it in. It never gets in the way of playing, and nothing in the game depends on having done it.

## Look

Low-poly 3D in pastel colours without textures: warm light, cool shadows. The world is pastel and the bits are vivid. Low camera by
default, tilted as an option. The day moves through morning, sunset and night. Bits are simple shapes with dot eyes. In-world labels
have no boxes: an icon and an outlined number. A new bit wears nothing on its head, so that its body is the first thing one sees.

A fight has to be readable at a glance. A shot is one number, with what armour takes apart in blue. A hit makes its target lighter for an instant,
without hiding its shape. Bullets have an outline: ours are bars, cream or, from the team, mint, and everybody else's are red darts, so the shape says it
too. Under 30 of health the edge of the picture turns red and beats slowly. Turning off "Camera shake" also stops that beat and the push of each shot.

## Sound

Atmospheric drum and bass: weightless on top, fast underneath. Wide chords, a clean electric piano and a deep bass, beautiful and a little cold.
The menu is slow, and matches go twice as fast with the same harmony, behind the fight, so that the drums push and nothing nags. The effects are
well-made equipment: a clean click, a tight body with weight under it and a short tail of air, and taps on glass for tokens and menus.
It should sound neither like a party nor like Halloween: both have been tried. At Christmas there are sleigh bells, and both play a carol.

## Accounts and guests

Guests can play straight away and lose everything when they leave. When a guest uploads, the exit screen offers to create an account
and keep that haul, with the ones from before that still wait. Accounts keep tokens, the inventory, what the shop has sold them, what challenges unlock, statistics and the collection. The collection shows what you have
never held as a dark silhouette.
