# Game design

Numbers here are starting points. The live values are in `packages/shared/src/content.ts` and `economy.ts`.

## Premise

The first conscious AIs, the bits, have woken up and there is not enough compute for all of them. Root, a higher AI, dropped them
on an island: whoever proves strongest keeps the resources.

| In the game | What it is |
|---|---|
| Bit | Every character, whether a person or a bot |
| Bug | The creatures of the island |
| Token | The currency, and also your score |
| Patches / Hardware | The two vending machines: consumables, and weapons and vests |
| Upload to the cloud | Leaving the match with what you carry |

## A match

1. **Prepare.** Choose a basic weapon, two abilities and how many of your saved tokens to bring in: 0, 100, 250 or 500.
2. **Spawn on the coast**, away from everyone, with a short shield.
3. **Hunt bugs** for tokens and the odd ability.
4. **Spend or save.** Spending makes you stronger and lowers your score.
5. **Meet other bits.** Fight, run, or offer a pact.
6. **Upload.** Stand still for 8 seconds, plus 1 for every 100 tokens you carry. A beam gives you away. Moving or being hit cancels.

If you are deleted you lose everything you carry and come back with your basic weapon and abilities.

## Tokens

| Situation | What happens |
|---|---|
| You delete a bug | Tokens drop on the ground; anyone can take them |
| You delete a bit | Half of theirs drops; the other half disappears |
| You buy from a machine | Your score goes down by the price |
| You upload | All of them go to your account, plus half the price of the weapon in your hands |
| You are deleted | You lose what you carried; saved tokens are safe |

You also take the victim's patches and choose **one** thing: their weapon or one of their abilities.

### Bringing tokens in

Weapons are never sold before a match. What you can do is bring tokens and spend them at a machine once inside, where others can
stop you. The amount is capped at 500 because it buys power. Simulated over 8 rooms of one hour with bots:

| Tokens brought in | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| 0 | 3.1 | 4.8 |
| 250 | 4.6 | 5.8 |
| 500 | 4.8 | 4.8 |
| 1,000 | 6.4 | 3.7 |
| 2,000 | 5.9 | 3.8 |

These figures and those of the basic weapons, further down, come from the first bots, before they had levels.

With 500 you hit harder but are no harder to delete. From 1,000 you would do both. Entering with nothing is the only option that
came out ahead on average, so newcomers are never forced to bet.

### Idle compute

Existing costs compute. While you are away, saved tokens above 1,000 shrink by 1% a day, starting one day after your last match and
never by more than 30% in one absence. It keeps old fortunes from piling up without punishing a holiday. The first 1,000 are safe.

## Weapons

| Class | How you get it | If you are deleted |
|---|---|---|
| Basic: pistol, knife, katana | Always yours. Some are won in permanent challenges | Kept |
| Protected | Weekly and monthly challenges (not built yet) | Kept for 7 days, and nobody can steal it; then it becomes normal |
| Normal | Bought in a machine or taken from someone | Lost |

Better weapons weigh more and slow you down. Once a challenge weapon's week is over it starts changing hands, so weapons from past
seasons keep circulating. Each weapon has several skins; you discover a weapon or a skin the first time you hold it.

Basic weapons are different, never better. Simulated over 10 rooms of half an hour, with bots choosing one of the three at random:

| Basic weapon | Deletions per 10 min | Times deleted per 10 min |
|---|---|---|
| Pistol | 2.9 | 6.5 |
| Knife | 6.0 | 5.7 |
| Katana | 6.4 | 6.6 |

Bots aim worse with a pistol than people do, so compare the katana with the knife.

### Rarity

Basic, common, rare, ultra rare and legendary. It says how hard something is to come by, not how strong it is.

- **Weapons:** the ones that are never lost are basic. The rest go by their price, and what only The Firewall and The Goose carry is legendary.
- **Abilities:** all six can be chosen before a match, whatever their rarity. Bugs drop a common one four times as often as an ultra rare one, and a rare
  one twice as often.

## Challenges

| Challenge | What it gives | How long |
|---|---|---|
| Permanent | Bodies, eyes and skins for your bit, and basic weapons | For ever, with no deadline |
| Weekly and monthly (not built yet) | Protected weapons and their skins | Protected for 7 days, then they can be lost |

- Permanent ones only look at what the account counts anyway, so each asks for a different way to play: riding, making pacts, hunting The Goose.
- What is locked is always in sight, with what it takes and how far along you are. It can be tried on in the menu.
- Everything a guest needs to look good is free: four bodies, two kinds of eyes, two skins and every colour. The rest needs an account.
- Rewards are never stronger, and nothing random is ever paid for.
- Starting your statistics over keeps what you have unlocked.

## Inventory

What is yours, in one place: the basic and protected weapons you can start with, the abilities, the collection of everything you have ever held, and the
challenges. Abilities and weapons have a card with a demonstration, played with the real rules of the game.

## Pacts

A team is one boss and up to four allies. The boss buys a bomb vest and offers it to another bit, who has 10 seconds to accept.

- The ally takes 25% less damage and shares what the team earns.
- The vest explodes only on betrayal: attacking the boss, or running more than 25 m away while the boss is under attack. The first
  hit on the boss only brings a warning, so a stray bullet is forgiven.
- The boss cannot trigger it and gains nothing from it: the blast destroys everything the ally carried.
- Earnings are split evenly between members nearby, and each vest costs twice the previous one.

## The island

Up to 300 × 210 m for 40 bits, bots included. Rooms fill with [bots](#bots) when people are missing.

| Bug | Behaviour |
|---|---|
| Leak | Slow and nearly harmless |
| Daemon | Hunts in packs; senses you from further away at night |
| The Firewall | One, in the ruins. Paints the ground red before it strikes |
| The Goose | One, always loose. Faster than you. Nobody knows who wrote it |

Vehicles: electric scooters run out of battery and recharge next to a machine. Motorbikes are faster and carry a passenger, who can
shoot; the driver cannot.

## Bots

They follow the same rules as people and know nothing that a person could not see: a cloaked bit is lost to them too. All of them think
alike. What changes is how soon they react, how well they aim, dodge and judge a fight, and how often they see the right moment for an ability.

| Level | How it plays | Face next to its name |
|---|---|---|
| Easy | It knows what everything is for, but reacts late, aims so-so and does not dodge | Wide open eyes |
| Normal | It dodges now and then, carries a patch and keeps out of fights that it would lose | Half closed eyes |
| Hard | It keeps the distance that suits its weapon, uses each ability for what it is good for, buys armour and patches, and uploads before it gets greedy | A frown |

- **Public matches** have 4 easy ones, 4 normal and 2 hard out of every 10, so there is always somebody to beat and somebody to fear.
- **Whoever creates a match** chooses that mix or a single level.
- A better bot is not worth more: what it drops is what it carries, as with everybody.
- Some look for trouble and others leave you alone, whatever their level.
- They do not ride or offer pacts. They accept them, defend their boss and, now and then, betray.

`npm run arena` makes them compete. In 2,500 duels between each two, with the same basic weapon and abilities, normal beats easy 77% of the time,
hard beats normal 78% and hard beats easy 90%. In 12 matches of 15 minutes with the mix of the public ones:

| Every 10 minutes | Deletes | Is deleted | Tokens uploaded |
|---|---|---|---|
| Easy | 1.8 | 4.8 | 5 |
| Normal | 4.3 | 5.4 | 75 |
| Hard | 11.2 | 3.2 | 380 |

On average a bit is deleted as often as with the first bots, so the island is no more violent than before. It is with hard ones only: 6.5 times.
Not even the easy ones are the first bots: they beat them in 73% of the duels.

## Look

Low-poly 3D in pastel colours without textures: warm light, cool shadows. The world is pastel and the bits are vivid. Low camera by
default, tilted as an option. The day moves through morning, sunset and night. Bits are simple shapes with dot eyes. In-world labels
have no boxes: an icon and an outlined number.

## Accounts and guests

Guests can play straight away and lose everything when they leave. When a guest uploads, the exit screen offers to create an account
and keep that haul. Accounts keep tokens, protected weapons, what challenges unlock, statistics and the collection. The collection shows what you have
never held as a dark silhouette.
