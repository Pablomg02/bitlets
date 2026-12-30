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

1. **Prepare.** Choose a base weapon, two abilities and how many of your saved tokens to bring in: 0, 100, 250 or 500.
2. **Spawn on the coast**, away from everyone, with a short shield.
3. **Hunt bugs** for tokens and the odd ability.
4. **Spend or save.** Spending makes you stronger and lowers your score.
5. **Meet other bits.** Fight, run, or offer a pact.
6. **Upload.** Stand still for 8 seconds, plus 1 for every 100 tokens you carry. A beam gives you away. Moving or being hit cancels.

If you are deleted you lose everything you carry and come back with your base weapon and abilities.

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

With 500 you hit harder but are no harder to delete. From 1,000 you would do both. Entering with nothing is the only option that
came out ahead on average, so newcomers are never forced to bet.

### Idle compute

Existing costs compute. While you are away, saved tokens above 1,000 shrink by 1% a day, starting one day after your last match and
never by more than 30% in one absence. It keeps old fortunes from piling up without punishing a holiday. The first 1,000 are safe.

## Weapons

| Class | How you get it | If you are deleted |
|---|---|---|
| Base: pistol or knife | Always yours, never improves | Kept |
| Protected | Weekly and monthly challenges | Kept for 7 days, and nobody can steal it; then it becomes normal |
| Normal | Bought in a machine or taken from someone | Lost |

Better weapons weigh more and slow you down. Once a challenge weapon's week is over it starts changing hands, so weapons from past
seasons keep circulating. Each weapon has several skins; you discover a weapon or a skin the first time you hold it.

## Pacts

A team is one boss and up to four allies. The boss buys a bomb vest and offers it to another bit, who has 10 seconds to accept.

- The ally takes 25% less damage and shares what the team earns.
- The vest explodes only on betrayal: attacking the boss, or running more than 25 m away while the boss is under attack. The first
  hit on the boss only brings a warning, so a stray bullet is forgiven.
- The boss cannot trigger it and gains nothing from it: the blast destroys everything the ally carried.
- Earnings are split evenly between members nearby, and each vest costs twice the previous one.

## The island

Up to 300 × 210 m for 40 bits, bots included. Rooms fill with bots, marked with a small icon, when people are missing.

| Bug | Behaviour |
|---|---|
| Leak | Slow and nearly harmless |
| Daemon | Hunts in packs; senses you from further away at night |
| The Firewall | One, in the ruins. Paints the ground red before it strikes |
| The Goose | One, always loose. Faster than you. Nobody knows who wrote it |

Vehicles: electric scooters run out of battery and recharge next to a machine. Motorbikes are faster and carry a passenger, who can
shoot; the driver cannot.

## Look

Low-poly 3D in pastel colours without textures: warm light, cool shadows. The world is pastel and the bits are vivid. Low camera by
default, tilted as an option. The day moves through morning, sunset and night. Bits are simple shapes with dot eyes. In-world labels
have no boxes: an icon and an outlined number.

## Accounts and guests

Guests can play straight away and lose everything when they leave. When a guest uploads, the exit screen offers to create an account
and keep that haul. Accounts keep tokens, protected weapons, skins, statistics and the collection. The collection shows what you have
never held as a dark silhouette.
