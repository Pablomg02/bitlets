import { ELIMINATION, MAX_TEAM, METRE, WORLD_H, WORLD_W } from '@bitlets/shared';
import type { GuideTexts } from './index.ts';

export const en: GuideTexts = {
  site: { guide: 'Player guide', developers: 'Developers', play: 'Play', soon: 'Coming soon', suggest: 'Suggest improvements', otherLanguage: 'Español', menu: 'Chapters', chapters: 'Chapters of the guide', onThisPage: 'On this page', previous: 'Previous', next: 'Next', skip: 'Skip to the text', title: 'Bitlets guide', licence: 'Texts and pictures under the <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> licence.', basedOn: 'Based on', home: 'Go to the start', code: 'Code', lost: ['There is nothing here', 'This page does not exist, or somebody has deleted it.'] },
  groups: { begin: 'Getting started', survive: 'Surviving', fight: 'Fighting', explore: 'Exploring' },
  words: {
    weapon: 'Weapon', price: 'Price', free: 'Free', notSold: 'Not sold', points: 'Points', byWeapon: 'That of its weapon', damage: 'Damage', rate: 'Rate', reach: 'Range', walking: 'Walking', hits: 'hits', health: 'Health', drops: 'Drops', speed: 'Speed', recharge: 'Recharge', seconds: 'seconds', metres: 'metres', perSecond: 'per second', perShot: 'per shot',
    same: 'Same', faster: 'faster', slower: 'slower', carried: 'Passengers', time: 'Time', battery: 'Battery', ability: 'Drops ability', effect: 'Effect', keyMouse: 'Mouse', most: 'Spare bullets, at most', machinesHere: 'Machine', pellets: 'pellets', sold: 'Sale', zoom: 'Zoom',
    bugNames: { leak: 'Leak', daemon: 'Daemon', firewall: 'The Firewall', goose: 'The Goose', trojan: 'Trojan', sniffer: 'Sniffer', shell: 'Shell', worm: 'Worm', miner: 'Miner', monolith: 'The Monolith', ransomware: 'The Ransomware', overflow: 'The Overflow' },
  },
  chapters: {
    start: {
      title: 'Quick start', lead: 'What you need for your first match, in two minutes. The other chapters cover the rest.', alt: 'Seven bits by the town pond, with a few tokens on the ground',
      body: (p, to) => `
<p>You play as a <strong>bit</strong>, and you fight ${p.roomSize - 1} others for the resources of Cache Island: its tokens. Some of them are people and some are bots. Your first matches never end and nobody wins: you join one that is already running, get what you can and leave when you like. The hard part is leaving with it. Later you can also play ${to('modes', 'eliminations')}, where only one is left.</p>
<p>What you get out is yours. With an account, it builds ${to('plot', 'the house')} of the AI you play for, which starts with one old computer.</p>
<h2>Your first match</h2>
${p.steps([
  { picture: 'leak', alt: 'Three colourful leaks on the grass', title: 'Hunt leaks', text: `They are the slow, colourful blobs. They do little damage and drop ${p.tokens(p.BUGS.leak.tokens)} each. Walk over the tokens to pick them up. The first bug you delete also drops a ${p.t.patch.patch.toLowerCase()}, and after ${p.n(p.FIRST_WEAPON.bugs)} you get a weapon for that match.` },
  { picture: 'scooter', alt: 'A bit next to two vending machines and two scooters', title: 'Go to a machine', text: `They are on the minimap. A ${p.t.patch.patch.toLowerCase()} costs ${p.cost('patch')} and gives you back ${p.PATCHES.patch.heal} health. ${p.cost('shotgun')} already buys a shotgun.` },
  { picture: 'hook', alt: 'A cowboy bit catches another one with a hook', title: 'Watch out for the others', text: `Above a bit you see how many tokens it carries, from ${p.facts.shownFrom} up. If you delete one, half of them drop. If you get deleted, the same happens to you.` },
  { picture: 'cloak', alt: 'A bit half hidden in a cloud of smoke by the forest', title: 'Find a quiet spot', text: 'Once you carry an amount you would hate to lose, get away from the roads and the machines.' },
  { picture: 'uploaded-en', alt: 'Game screen: safe in the cloud, with 340 tokens', title: 'Upload to the cloud', text: `Press <kbd>T</kbd> and stay still for ${p.uploadSeconds(0)} seconds, plus one for every ${p.uploadStep} tokens you carry. When it finishes, you no longer lose them if you are deleted.` },
])}
<h2>Controls</h2>
${p.keys()}
<h2>Four tips</h2>
<ul class="plain">
<li><strong>Upload before it is too late.</strong> At first, several small uploads beat a big one that never makes it. Once you hold your own, ${to('upload', 'staying pays')}.</li>
<li><strong>Stay off the road when you carry a lot.</strong> Everybody uses it.</li>
<li><strong>Save an ability for running away.</strong> ${p.t.ability.dash}, ${p.t.ability.blink} or ${p.t.ability.cloak} get you out of almost anything.</li>
<li><strong>Leave the big bugs alone</strong> while you only have a pistol. Come back with something better, or with company.</li>
</ul>
<p>Want to know more? Start with ${to('bugs', 'bugs')}, where tokens come from, or with ${to('upload', 'how to upload')} without getting caught.</p>`,
    },
    modes: {
      title: 'Ways to play', lead: 'An endless match, or one that ends when a single bit is left. You choose each time you press Play.', alt: '',
      body: (p, to) => `
${p.figure('modes-en', 'Window to choose how to play', 'The two ways to play. Below, a match of your own.')}
<p>This window is there from your first upload on. Before that, <strong>${p.t.play}</strong> takes you straight to king of the island, where there is more room to learn.</p>
<h2>${p.t.modes.king.name}</h2>
<p>The match never ends and is already running when you come in. Win tokens, ${to('upload', 'upload them')} whenever you want and come back as many times as you like. The other chapters are about this one, and nearly all of it is true in an elimination too.</p>
<h2>${p.t.modes.elimination.name}</h2>
${p.figure('elimination-en', 'Game screen during an elimination: a wall of light crosses the island', 'The edge. What is behind it has been wiped.')}
<p>${p.n(ELIMINATION.size)} bits start at the same time, with one life each, and the last one left wins. It takes six or seven minutes. First you wait a few seconds for other people, up to ${p.n(ELIMINATION.wait)} if they keep coming, and bots take the empty places.</p>
<ul class="plain">
<li><strong>The island gets wiped</strong> from the sea inwards, in ${p.n(ELIMINATION.edge.length)} steps. The white circle on the map is where the edge stops next, and an arrow takes you there. Outside you lose health, more with each step, and no armour helps.</li>
<li><strong>You bring less:</strong> things worth up to ${p.n(ELIMINATION.most)} tokens. Your saved tokens stay at home.</li>
<li><strong>You can upload and leave</strong> only during the first ${p.n(Math.floor(ELIMINATION.uploads / 60))} minutes and ${p.n(ELIMINATION.uploads % 60)} seconds, and without the ${to('upload', 'bonus for staying')}. Your match ends there. Afterwards the cloud is closed.</li>
<li><strong>Everybody is on their own.</strong> There are no ${to('pacts', 'pacts')} and no teams of friends. The Monolith does not come either.</li>
</ul>
<h3>What the last ones take home</h3>
${p.table(['Place', 'What you carried', 'Prize, up to'], ELIMINATION.prizes.map((v, i) => [p.n(i + 1), i ? `${p.percent(ELIMINATION.keeps)} of the tokens you had won` : 'All of it, things too', p.tokens(v)]))}
<p>The prize is never more than what you have won yourself in that match, so hiding until the end gives you nothing. From place ${p.n(ELIMINATION.prizes.length + 1)} down you lose what you carried, as always.</p>
<p>If you are out, you can stay and see how it ends, or go and play another one.</p>
<h2>A match of your own</h2>
<p>Both can also be played in ${to('friends', 'a private match')}, with your friends or only with bots. Nothing is saved there, so it is a good place to practise.</p>`,
    },
    screen: {
      title: 'Screen and controls', lead: 'What everything on the screen is, and what every key does.', alt: 'Two bits face to face by a lake',
      body: (p, to) => `
<h2>What you see while playing</h2>
${p.tour('hud-en', 'Game screen during a match', [
  { x: 14.5, y: 4.5, title: 'Your tokens', text: 'What you are carrying. It is your money and also your score, and you lose it if you get deleted. Until your first upload, a line below says what to go for next. Later, what you would get for staying.' },
  { x: 82.5, y: 15, title: 'Map and ranking', text: `The red arrow is you, the small green faces are your friends and the allies nearby, and the crown is whoever is in the lead, once they carry ${p.facts.leaderFrom} tokens. The machines are there too, and a golden arrow marks the workshop. The button next to it or <kbd>N</kbd> turns it into a radar that follows you and shows what is close, but not your rivals, except whoever leads or carries an MK5. Click the map or press <kbd>M</kbd> to see it bigger, with names and a legend. Below is who carries the most tokens right now, and your place.` },
  { x: 42, y: 34, title: 'Your bit', text: 'It has a white ring on the ground. Above it is its health and, if you wear armour, a blue bar. The crown goes to whoever is in the lead.' },
  { x: 14, y: 31, title: 'Other bits', text: 'Above each one you see its name, its health, its armour in blue and the tokens it carries, if it has more than a few. The small face next to the name marks a bot.' },
  { x: 18.8, y: 91.5, title: 'Health and armour', text: `The blue bar is your armour, and it is spent first. You start with ${p.facts.health} health. After ${p.facts.healAfter} seconds without taking damage you begin to heal.` },
  { x: 36.5, y: 88.5, title: 'Bullets', text: 'The ones in the magazine and the ones you have left. They turn red when they are about to run out.' },
  { x: 43.6, y: 88.5, title: 'The other weapon', text: 'The one on your back. X changes between them.' },
  { x: 51, y: 88.5, title: 'Abilities', text: 'The two you chose. They go dark while they recharge.' },
  { x: 69, y: 88.5, title: 'Consumables', text: `Up to ${p.MAX_PATCHES}. Each one says what it does. Use them with the number keys or by pressing on them.` },
  { x: 91, y: 88.5, title: 'Peace, shop, upload and menu', text: 'Peace says that you are not shooting. The shop opens anywhere, but it is dearer than the machines. Uploading saves what you carry. Leaving through the menu loses it.' },
])}
<h2>The keys</h2>
${p.keys()}
<p>You can also move with the arrow keys and shoot with the space bar. Keys go by position, so they work the same on every keyboard.</p>
<h3>On a phone or a tablet</h3>
<p>The left thumb walks and the right one aims, wherever you put them. Push the right one further to shoot, or tap to shoot once. A yellow button says what F would do. Tap an ability or a consumable to use it, or drag from the ones that go somewhere to aim them; go back to the button to change your mind.</p>
<h3>F does what makes sense</h3>
<p><kbd>F</kbd> does almost everything, and the game shows what it will do next to whatever you would use. When several things are at hand, this is the order: accept a pact, take something from the ground, get off a vehicle, what you have walked up to (a chest, a machine or somebody to offer a pact to), a vehicle, and last what is only around. Just after being hurt, the vehicle goes before the chest, the machine and the pact, so that you can get away.</p>
<h2>Before you go in</h2>
${p.figure('menu-en', 'Main menu of the game', 'The menu: playing, the challenges, your plot and the city.')}
<p>Pressing <strong>${p.t.play}</strong> asks you ${to('modes', 'how you want to play')} and then what you take to the island. Both windows are there from your first upload on: before that there is nothing to choose and you go straight in.</p>
${p.figure('prepare-en', 'Window to choose what to take to the island', 'On the left, what you keep. On the right, what you can lose and what it is worth.')}
<p>On one side is what you keep, and on the other what you lose if you get deleted. Each thing says what it is worth, and up to ${p.n(p.ENTRY.at(-1)!)} tokens fit in all, or ${p.n(ELIMINATION.most)} in an elimination:</p>
<ul class="plain">
<li><strong>A basic weapon:</strong> pistol or knife, or the katana once you win it. It always goes with you, and you keep it even if you get deleted. ${to('weapons', 'Weapons')} compares them. You can also take one of the weapons ${to('collection', 'you have stored')}, and the bullets, consumables and armour you kept from other matches.</li>
<li><strong>Two abilities</strong> out of the six that are always there, or one that you have found instead of the second. They are all in ${to('abilities', 'Abilities')}.</li>
<li><strong>Tokens to spend:</strong> with an account you can bring some of the ones you saved, except to an elimination. Read first ${to('tokens', 'when it is worth it')}.</li>
</ul>
<p>Along the top are how your bit looks, ${to('tokens', 'the shop')}, ${to('collection', 'your inventory')} and the ranking. At first there is less: each of your first ${p.ALL_OPEN} uploads opens something new, and the menu tells you what comes next.</p>
<p>In <strong>Options</strong> you can change the volume of the sound and the music, lower the picture quality if the game stutters, tilt the camera further, turn off the shake or hide the names.</p>`,
    },
    account: {
      title: 'Guest or account', lead: 'You can play without signing up. With an account, whatever you upload stays with you.', alt: 'An astronaut bit in front of a pile of tokens, at sunset',
      body: (p, to) => `
<h2>The difference</h2>
${p.table(['', 'Guest', 'Account'], [
  ['Play', 'Yes', 'Yes'], ['Keep the tokens you upload', 'No', 'Yes'], ['Start a match with tokens', 'No', `Up to ${p.n(p.ENTRY.at(-1)!)}`], ['Keep the weapons, armour and the rest that you get out', 'No', 'Yes'], [to('plot', 'Build your house'), 'No', 'Yes'], ['Buy looks', 'No', 'Yes'], ['Win challenges', 'No', 'Yes'], ['Collection and statistics', 'No', 'Yes'], ['Appear in the server ranking', 'No', 'Yes'],
])}
<p>Did you have a great match as a guest? When you upload, the game offers to create an account and keep what you were carrying. You have ${p.CLAIM_MINUTES} minutes.</p>
<h2>Creating an account</h2>
<p>All it takes is a name and a password (${p.t.account.passwordHelp.toLowerCase()}). We do not ask for your email.</p>
<p>Instead, you can get a <strong>recovery code</strong> under <strong>Account</strong>. It is the only way back in if you forget your password and it is shown only once, so keep it.</p>
<p>There you can also turn on two-step verification, which we recommend, and leave the ranking.</p>
<h2>Every server is its own world</h2>
<p>Your account and your tokens belong to the server you play on. If you join somebody else's tomorrow, you start from zero there.</p>
<h2>If the connection drops</h2>
<p>Your bit stays on the island for ${p.RESUME_SECONDS} seconds, still and defenceless. The game says how many are left and goes back by itself as soon as there is a connection. If you close or reload the page, it offers to go back when you open it again. Come back in time and you carry on where you were. Otherwise you lose everything, and the game tells you what, so disconnecting is no way out of a fight.</p>
<p>If it is the server that stops, the tokens you were carrying go straight to your account, and the rest to your inventory. As a guest, keep the page open: you have ${p.CLAIM_MINUTES} minutes from when it comes back to create one and keep them.</p>
<p>Next you will want to know ${to('tokens', 'what to do with saved tokens')}.</p>`,
    },
    friends: {
      title: 'Playing with friends', lead: 'Send a link and play on the same team. There is no need to set up a server.', alt: 'Five colourful bits in a row, on the shore of the island',
      body: (p, to) => `
<h2>On the same team</h2>
<ol class="plain">
<li>In the menu, press <strong>${p.t.withFriend}</strong>. The link is copied: send it.</li>
<li>Go in whenever you like, before or after your friends. Whoever opens the link lands as close to you as possible.</li>
</ol>
<p>There can be up to ${p.FRIENDS.most} of you, in a public match of king of the island. You cannot hurt each other, you share the tokens you pick up close together, and you always see where the others are. What you upload is saved, as always.</p>
<p>Everybody lands on the coast, also when the others are further in. If you have just been fighting another bit, your friends land about ${p.metres(p.FRIENDS.away)} away: coming to help takes a walk.</p>
<p>If you are deleted or you upload, you can come back to your friends. The link works while any of you is playing, and for ${p.FRIENDS.minutes} minutes more.</p>
<h2>A private match</h2>
<ol class="plain">
<li>Press <strong>${p.t.play}</strong> and, below the ${to('modes', 'ways to play')}, <strong>${p.t.createRoom}</strong>. It is there after your first uploads. Choose how you will play and how well the bots do.</li>
<li>Copy the link and send it to your friends. They can also write its code in that same window.</li>
<li>Go in yourself: an empty match closes after a minute. Whoever opens the link only has to press <strong>Join</strong>. An elimination starts when the first one who went in says so.</li>
</ol>
<p>It is the same island with the same bugs. Bots fill the empty places. They can be a mix, as in public matches, or all easy, normal or hard.</p>
${p.tip('<strong>Nothing is saved in a private match.</strong> No tokens, no discoveries, no statistics. Otherwise two friends could take turns losing on purpose to get rich. If you bring tokens from your account, you get them back when you leave.')}
<h2>If there are more of you</h2>
<p>In king of the island you go into the fullest public match with room left, so it is easy to end up together. In an elimination, whoever presses at about the same time plays the same one. Whoever is not on your team is a rival until ${to('pacts', 'you make a pact')}.</p>
<h2>A server of your own</h2>
<p>The code of Bitlets is free. If you want your own rules, such as a different number of bits or no new accounts, anyone can run a server. The developer guide explains how.</p>`,
    },
    bugs: {
      title: 'Bugs', lead: 'They are AIs that turn up on the island just as bugs do in the real world. They have tokens inside.', alt: 'Two leaks, two daemons, The Firewall and The Goose among the ruins, at sunset',
      body: (p, to) => `
${p.bugs()}
<p>Tokens drop to the ground when the bug is deleted, and whoever walks over them first keeps them. Even if you did the deleting.</p>
<h2>Leak</h2>
${p.figure('leak', 'Three colourful leaks by the road')}
<p>Slow and nearly harmless. They live on the coast, next to where you land. The best way to get your first tokens.</p>
<h2>Daemon</h2>
${p.figure('daemon', 'Three dog-like daemons run across a field at dusk')}
<p>Daemons hunt in packs and run as fast as you do with a pistol in your hand. At night they sense you from further away. If several are after you, do not run in a straight line: put a house in between or slip among the trees.</p>
<h2>Trojan</h2>
${p.figure('trojan', 'A green leak and two Trojans next to it: a closed one with the barrel sticking out, and an open one with a wooden horse inside')}
<p>From afar it looks like a leak, but it has wheels and a weapon sticks out of its back. If you come close, it opens and shoots. It takes nearly a second to draw and rests between shots: those are your moments.</p>
<p>It carries a ${p.t.weapon.smg.toLowerCase()}, a ${p.t.weapon.shotgun.toLowerCase()} or a ${p.t.weapon.rifle.toLowerCase()}, and drops the very one it has, with whatever is left in the magazine. It also drops light or medium armour.</p>
<h2>Sniffer</h2>
${p.figure('sniffer', 'A Sniffer, like a dog with a long snout, aims a red line at a bit that runs away')}
<p>All nose. It smells you from far away, keeps its distance and aims at you with a ${p.t.weapon.sniper.toLowerCase()}. The red line gives it away, as it does anyone who carries that weapon. It shoots, steps aside and aims again: keep moving, put something in between or go and get it, because up close it defends itself badly.</p>
<p>There are never more than ${p.n(p.BUGS.sniffer.count.middle)}, all of them in the ${to('island', 'middle of the island')}, and they are the ones that bring sniper rifles, since no machine sells them. They leave medium armour behind too. When one is deleted, the next takes ${p.n(p.BUGS.sniffer.back / 60)} minutes and turns up somewhere else in the middle.</p>
<h2>Shell</h2>
${p.figure('shell', 'Two shells: a green one hides behind its plates, and the pink back of a blue one is in reach of a bit with a katana')}
<p>In front it is all armour, green if it is light and blue if it is medium. Behind there is only skin: nothing stops your blows there, and they hurt ${p.percent(p.BUGS.shell.behind.times - 1)} more. It turns slowly, so stay close and walk around it.</p>
<p>It drops the armour that you see. If you break it, you take it half charged. From behind you take it whole.</p>
<h2>Worm</h2>
${p.figure('worm', 'A long pink worm with a round mouth full of teeth, and the two halves of another one')}
<p>Weak and quick to delete. Then it splits in two and both halves go for you. They do not split again, and between them they drop ${p.tokens(p.BUGS.worm.tokens)}, no more. Leave yourself room behind.</p>
<h2>Miner</h2>
${p.figure('miner', 'A round bug with a yellow helmet and a pick, next to a heap of tokens')}
<p>It never moves. While nobody is within ${p.metres(p.BUGS.miner.digs.alone)} it digs, and the heap next to it grows up to ${p.tokens(p.BUGS.miner.digs.most)}. It is all for whoever deletes it, so look at the heap before you attack. When it sees somebody it stops, so waiting next to one is a waste of time.</p>
<p>At the first blow it calls for help, and the small bugs within ${p.metres(p.BUGS.miner.calls.reach)} come after you. Look around first, or be quick.</p>
<h2>The Firewall</h2>
${p.figure('firewall', 'The Firewall marks a red circle on the ground while a bit runs away')}
<p>It lives among ruins, near the centre of the island. Before it strikes it paints a red circle on the ground: you have a little under a second to get out. Anyone still inside loses ${p.n(p.BUGS.firewall.damage)} health and gets thrown back. If you shoot at it from afar, it throws things at where you are going to be: do not back away in a straight line, turn.</p>
<p>When it falls it drops ${p.tokens(p.BUGS.firewall.tokens)}, an ability and a ${p.t.weapon.raygun.toLowerCase()} with a skin nobody else has. Heavy armour too.</p>
<h2>The Goose</h2>
${p.figure('goose', 'The Goose, angry, chases a pink bit by the lake')}
<p>There is one, always on the move. It lives away from the coast, though it may follow you there. If it gets deleted, it comes back after a while. It is faster than you, even with a knife, but it gets tired: hold out for a few seconds and it leaves you alone. If you shoot at it from afar, or keep hitting it without letting it reach you, it stops, honks and charges in a straight line: step aside. With an ${p.t.patch.overclock} you outrun it, unless you carry a rifle, the sniper rifle or an energy weapon.</p>
<p>It is worth the trouble: it drops ${p.tokens(p.BUGS.goose.tokens)}, an ability, heavy armour and its own ${p.t.weapon.raygun.toLowerCase()}. Nobody knows who wrote it.</p>
<h2>The Ransomware</h2>
${p.figure('ransomware', 'The Ransomware, a red padlock with legs, shoots a freezer at a bit that walks away, covered in ice')}
<p>A padlock with legs and a ${p.t.weapon.freezer.toLowerCase()}, in the ${to('island', 'middle of the island')}. It is slow and very tough. A red line says where it is about to shoot. If it freezes you, it slides over, opens and keeps ${p.percent(p.BUGS.ransomware.blow.takes.part)} of your tokens. If it does not, its blows only hurt.</p>
<p>What it has taken is written over it, and all of it falls when somebody deletes it, for whoever gets there first. So the more it has robbed, the more it is worth.</p>
<ul><li><strong>Keep changing direction</strong> while it shoots, or get behind something.</li><li><strong>Stay far away:</strong> if it has a long way to slide, you have time to get out of the red circle.</li><li><strong>Attack while it reloads.</strong></li></ul>
<h2>The Overflow</h2>
${p.figure('overflow', 'The Overflow, orange and bulging out of its tank, sweeps the ground with a laser while a bit walks away from it')}
<p>A leak that no longer fits in its tank, with a ${p.t.weapon.laser.toLowerCase()}. The less health it has left the bigger it gets, and it goes from green to yellow and then to red. Its ray comes out hotter and lasts longer, and it rests less.</p>
<ul><li><strong>Look at the line before the ray.</strong> Sometimes it is on you and sometimes ahead of you, waiting for you to walk into it. Go away from it.</li><li><strong>It turns slowly:</strong> close to it you walk around it faster than it can follow. Not too close, though: when the ground goes red, step back.</li><li><strong>Leave the end for when you are well.</strong> That is when it is most dangerous.</li></ul>
<p>There is one of each. They leave the weapon they use, an ability that is at least rare, medium armour, a consumable and bullets. Anybody can take them. Two bits can do it, or one who is well prepared and quick. The next one takes ${p.n(p.BUGS.overflow.back / 60)} minutes and turns up somewhere else.</p>
<h2>The Monolith</h2>
${p.figure('monolith', 'The Monolith, a giant made of old computers with a screen for a face, about to strike three bits')}
<p>Every ${p.n(p.megaMinutes)} minutes or so, the map marks a place far from the coast and counts down a minute. That is where The Monolith falls. If nobody deletes it, it leaves after ${p.n(p.MEGA.stays / 60)} minutes.</p>
<p>It mends itself all the time, so alone you will not get anywhere: it takes four or five of you. While it lives, whoever is next to you is more use alive. Bits that you do not know are too, and most bots think so.</p>
<ul><li><strong>It raises its arms:</strong> it is going to hit everything around it. Get out of the circle.</li><li><strong>Its eyes go blue:</strong> it shoots along the ground at those who are furthest away. Step aside.</li><li><strong>Its face goes yellow:</strong> things fall where each of you stands, three times in a row. Keep moving.</li></ul>
<p>Its ${p.tokens(p.BUGS.monolith.tokens)} are for everybody who helped. Half is shared out equally and the other half by how much each one did, from ${p.percent(p.MEGA.loot.least)} of its health up. There is also a special weapon, a heavy armour and a legendary ability, for three of you at random. Only you can see and take your share, even if you were deleted during the fight: you have ${p.n(p.MEGA.loot.seconds)} seconds to come and get it. The top of the screen says what you would get.</p>
<p>Once you pick it up, it is like anything else you carry. From then on, each of you decides whether to leave in peace.</p>
${p.tip(`<strong>Take on the big ones in a group.</strong> Sharing the haul of a ${to('pacts', 'pact')} is worth it: you last longer and, while one distracts it, the others shoot.`)}`,
    },
    tokens: {
      title: 'Tokens', lead: 'A token is compute, which is what every AI wants. They are your money and also your score.', alt: 'Two bits fight over a pile of tokens by a wheat field',
      body: (p, to) => `
<h2>Winning and losing them</h2>
${p.table(['What you do', 'What happens to the tokens'], [
  ['Delete a bug', 'They drop, and whoever walks over them keeps them'], ['Delete a bit', `${p.percent(p.DROP_SHARE)} of theirs drop and the rest disappear`], ['Buy from a machine', 'You pay with the ones you carry, so your score goes down'], ['Upload', 'They all go to your account'], ['Sell something from the inventory', 'You get half of what it is worth'], ['Get deleted', 'You lose the ones you carried; saved ones are not touched'], ['Leave through the menu', 'You lose the ones you carried'],
])}
<p>Tokens stay on the ground for a while and then disappear. Do not leave them for later.</p>
<h2>Spend or save?</h2>
<p>Every purchase makes you stronger and moves you down the ranking. There is no right answer: a ${p.t.weapon.rifle.toLowerCase()} for ${p.cost('rifle')} pays for itself if you know how to use it, and is money down the drain if you get deleted a minute later.</p>
<h2>Starting with saved tokens</h2>
<p>With an account, you can join a match of king of the island with ${p.ENTRY.slice(1, -1).map((v) => p.n(v)).join(', ')} or ${p.n(p.ENTRY.at(-1)!)} of your tokens. They give you no advantage when you land: you have to reach a machine alive to spend them, and you lose them if you get deleted.</p>
<p>The limit is ${p.n(p.ENTRY.at(-1)!)} so that nobody can buy their way to the top. We tried it with bots for hours and, on average, <strong>going in with nothing works out best</strong>. Bring tokens if you have a plan, not just in case.</p>
<p>You can also get ready at home, in ${to('collection', 'the armoury')}: it is dearer than a machine, but you land with it.</p>
<p>If you go in with a stored weapon, what it is worth counts towards the limit. That is more than what a machine asks for it: with a ${p.t.weapon.raygun.toLowerCase()} you can bring up to ${p.n(Math.max(...p.ENTRY.filter((v) => v <= p.entryWith('raygun'))))} tokens. The abilities that have to be found count the same way: ${p.n(p.ABILITIES.repair.price)} for a ${p.t.rarity.rare.toLowerCase()} one, ${p.n(p.ABILITIES.blades.price)} for an ${p.t.rarity.ultra.toLowerCase()} one and ${p.n(p.ABILITIES.meteors.price)} for a ${p.t.rarity.legendary.toLowerCase()} one. So do the bullets, the consumables and the armour that you bring from the inventory.</p>
<h2>What to save for</h2>
<p>Above all, ${to('plot', 'your house')}. With an account you have a plot of land with a small one and an old computer in it, and saved tokens turn it into a data centre: a bigger house, better servers and something to give them energy. All your servers together give you computing capacity, and that is what you build for.</p>
<p>They also make a few tokens every day. A server without energy goes off, but it does not break. And if you are away for a while, the house stays as you left it.</p>
<p>Your house stands in ${to('plot', 'a city')}, next to those of your neighbours, if you want it to. And every week it gives you points in ${to('plot', 'a league')}.</p>
<h2>The shop</h2>
<p>In the menu, saved tokens buy looks: ${p.goods.count} things, from ${p.tokens(p.goods.least)} to ${p.n(p.goods.most)}. There are bodies, eyes, hats, patterns, paints for your weapons, trails, and ways of deleting, of uploading and of writing your name. None of them helps you in a match, and all of them are yours for ever. You can try everything on before you buy it, also without an account.</p>
<p>A paint goes on any weapon you hold and is never lost. If the weapon has a skin of its own, that is the one you see.</p>
<p>The ranking counts what you spend here, so buying something never costs you a place. And being away costs nothing: your tokens will be there when you come back.</p>
<h2>They are not money</h2>
<p>Tokens are not a cryptocurrency, and they cannot be bought or sold. They cannot move from one server to another either. All you can do with them is ${to('machines', 'spend them at the machines')}, on looks or on ${to('plot', 'your house')}.</p>`,
    },
    machines: {
      title: 'Machines and shop', lead: 'Where to spend your tokens. The machines have what you need, the portable shop the basics, and the black market the strongest things.', alt: 'Two bits in front of two machines, at sunset',
      body: (p, to) => `
<p>Get close to a machine and press <kbd>F</kbd>. Buy with the mouse or with the number keys, and change shelf with <kbd>Tab</kbd>. They all sell the same: the red one opens at the consumables and the blue one at the weapons. There is one in each village and four more in <strong>the square</strong>, where the two roads of the middle cross. When none is in sight, an arrow at the edge of the screen leads to the closest one. You can be attacked while you browse, so make up your mind before you get there.</p>
${p.figure('shop-en', 'Game screen with the list of a machine', 'The list opens on one side and the match goes on.')}
<h2>Weapons</h2>
${p.shelf('hardware', { smg: 'A lot of bullets in a moment, up close.', shotgun: 'For fighting up close.', double: 'Two blasts almost at once, then a long reload.', rifle: 'A lot of steady damage, but heavy.', burst: `${p.WEAPONS.burst.burst.shots} accurate bullets each time you shoot.`, raygun: 'Goes through everyone in its way.', ammo: `They fit every weapon of the same kind as the one you carry. The price depends on the kind: ${p.bulletPrices()}.` })}
<p>When you buy a weapon you drop the one you had found before. The basic one stays with you. All the numbers are in ${to('weapons', 'Weapons')}.</p>
<h2 id="upgrades">Upgrades</h2>
<p><strong>Weapons are only improved in the workshop.</strong> It stands in the square, in the ${to('island', 'middle of the island')}, under a golden beam of light. It improves the weapon in your hands, a basic one too, step by step:</p>
${p.upgrades(['Step', 'Shoots and reloads', 'Damage', 'Price'])}
<p>It only takes tokens that you have won on the island in that life. <strong>The upgrade is only for that life too:</strong> if you upload the weapon, it is kept as you found it, and you get back half of what its upgrades cost, whether you paid for them or not. If you get deleted, it falls to the ground with its upgrades and somebody else takes it.</p>
<p>With an MK5 you beat nearly anybody who has the same weapon. Not two at once. And everybody sees on the map who carries one.</p>
<h2>Defence</h2>
${p.shelf('armor', { light: `Absorbs ${p.ARMOR.light.points} damage before your health does.`, medium: `The same, with ${p.ARMOR.medium.points}.`, charge: `Restores ${p.CHARGE.points} points of the armour you wear.`, bomb: 'To offer a pact. Each one costs twice as much as the last.' })}
<p>How armour works is in ${to('fights', 'Fights and loot')}, and the bomb vest in ${to('pacts', 'Pacts')}.</p>
<h2>Consumables</h2>
<p>You can carry ${p.MAX_PATCHES}, and use them with <kbd>1</kbd>, <kbd>2</kbd> and <kbd>3</kbd> whenever you want, even in the middle of a fight. Each one works once.</p>
${p.shelf('patches')}
${p.cards([
  { picture: 'frost', alt: 'A frozen bit walks slowly inside a circle of ice, and another one gets away', title: p.t.patch.frost, text: `You throw it where you point, up to ${p.metres(p.PATCHES.frost.reach)} away, and walls stop it. Whoever is within ${p.metres(p.PATCHES.frost.radius)} when it lands loses ${p.percent(1 - p.PATCHES.frost.speed)} of their speed, bugs included. With the mouse or a finger, press the button first and then the place.` },
  { picture: 'smoke', alt: 'A thick cloud of smoke hides whoever is inside, and a bit looks for them', title: p.t.patch.smoke, text: `A cloud ${p.metres(p.PATCHES.smoke.radius * 2)} wide around you. Nobody can see who is inside except their team, not even bots or bugs. If you shoot or throw something from there, everybody sees you for a moment.` },
], 'two')}
<h3>Bugs in a jar</h3>
<p>With a jar you can catch a bug alive and take it home as ${to('plot', 'a pet')}. Hurt it first: when a jar shows up over it, get close and use yours. The big ones do not fit.</p>
${p.jars(['Bug', 'Health it can have left', 'Rarity'])}
<p>A bug that you catch drops nothing and does not count as deleted. It takes the place of a consumable until you upload. If you get deleted, somebody else can take it.</p>
<h3>Without paying</h3>
<p>Each time you start, the first bug you delete drops a ${p.t.patch.patch.toLowerCase()}. After that they drop something now and then, and ${to('bugs', 'the big ones')}, except The Monolith, always. If you get deleted, the ones you carry drop. If you delete someone, you can pick up theirs. The ones you have left when you upload stay in ${to('collection', 'your inventory')}, except the ${p.t.patch.patch.toLowerCase()} of the first bug.</p>
<h2>Chests</h2>
${p.figure('boxes', 'Two purple chests with golden straps by a house: one is closed, and there is a patch and some bullets next to the open one')}
<p>There are ${p.n(p.BOX_COUNT)} on the island, next to houses, in ruins and in farms. They are purple or golden: the wooden crates are only in the way. Get close to one, press <kbd>F</kbd> and stand still for ${p.BOXES.seconds} seconds. If you walk, shoot or are hit, you have to start again.</p>
<p>Inside there are consumables, bullets, armour now and then and, less often, a weapon that machines sell. Never tokens. It all falls to the ground, and anyone can take it.</p>
${p.table(['Where', 'With armour', 'With a weapon'], [['Coast', p.percent(p.BOX_KINDS.coast.armor), p.percent(p.BOX_KINDS.coast.weapon)], ['Inland', p.percent(p.BOX_KINDS.inland.armor), p.percent(p.BOX_KINDS.inland.weapon)], ['Middle', p.percent(p.BOX_KINDS.middle.armor), p.percent(p.BOX_KINDS.middle.weapon)]])}
<p>The ones in the ${to('island', 'middle of the island')} are golden, may have ${p.t.armor.medium.toLowerCase()} and tend to have the dearest weapons.</p>
<p><strong>It makes a noise that gives you away,</strong> even if nobody can see you. Once open, the chest goes, and another one turns up somewhere else, just as far from the sea.</p>
<h2 id="market">The black market</h2>
<p><strong>The strongest things are not bought at home.</strong> They are got on the island, by buying them in the black market or by taking them from whoever has them. It opens on one of the four roads that leave the square, each time on a different one, with one of each thing. A violet beam of light shows where. The map says where it is, what is left and for how long.</p>
${p.market(['What', 'Price'])}
<p>It opens for ${p.n(p.MARKET.open / 60)} minutes with a weapon, an ability and a ${p.t.armor.heavy.toLowerCase()}, and whoever comes first takes them. It only takes tokens that you have won on the island in that life, not the ones you brought. What you buy is yours if you ${to('upload', 'get out with it')}, and if you get deleted somebody else can take it.</p>
<h2>The portable shop</h2>
<p>Press <kbd>B</kbd> anywhere. It costs about half as much again as a machine and only has the basics: ${p.t.patch.patch.toLowerCase()} for ${p.ordered('patch')}, ${p.t.armor.light.toLowerCase()} for ${p.ordered('light')}, ${p.t.charge.toLowerCase()} for ${p.ordered('charge')}, and bullets. No weapons.</p>
<p>What you order takes ${p.SHOP.seconds} seconds to arrive, and you pay then. You can keep walking, but <strong>if you are hurt or start uploading, it is cancelled</strong>. It is for getting ready, not for saving you in the middle of a fight.</p>
${p.tip('<strong>Scooters and motorbikes recharge next to the machines.</strong> Arrive, buy and ride away.')}`,
    },
    upload: {
      title: 'Uploading to the cloud', lead: 'The only way to leave with what you have won. It is also when you are easiest to delete.', alt: 'A bit uploads inside a beam of light, at night, while another one shoots at it',
      body: (p, to) => `
<h2>How it works</h2>
<p>Press <kbd>T</kbd> and stay still. It takes ${p.uploadSeconds(0)} seconds, plus one for every ${p.uploadStep} tokens you carry. A beam of light rises to the sky and tells everyone nearby where you are.</p>
${p.uploads()}
<p>It is cancelled if you move, use ${p.t.ability.dash} or ${p.t.ability.blink}, or take damage, and you have to start again. You can turn around and shoot while you upload.</p>
<h2>What you take with you</h2>
<ul class="plain">
<li><strong>All the tokens</strong> you carry. They are what ${to('plot', 'your house')} and ${to('tokens', 'your looks')} are paid with.</li>
<li><strong>The weapon you have found,</strong> in your hands or on your back. It goes to ${to('collection', 'your inventory')}. If that is full, it is sold for half its price: a shotgun, for example, adds ${p.tokens(p.saleValue('shotgun'))}. The one that bugs lend you stays on the island.</li>
<li><strong>The ability you have found,</strong> in the same way.</li>
<li><strong>Your bullets, consumables and armour,</strong> which also go to ${to('collection', 'your inventory')}. The bullets that everybody starts with do not count.</li>
<li><strong>Whatever you discovered,</strong> which goes to your ${to('collection', 'collection')}. You keep this even if you get deleted.</li>
</ul>
<h2>The bonus for staying</h2>
<p>The more you win in one life, the more uploading adds. The most, with ${p.n(p.BONUS.at(-1)!.from)} tokens, doubles it. Spending does not take you back a step. What you brought does not count. The line under your tokens says how many are missing for the next step.</p>
${p.bonus()}
<p>It is only yours once you have uploaded: if you get deleted, you lose it with the rest. It does not count for the league nor for challenges, and there is none in private matches nor in ${to('modes', 'eliminations')}, which have prizes instead.</p>
<p><strong>The first upload of each day gives you ${p.plot.daily.extra} more,</strong> if you have won at least ${p.plot.daily.least} in that life. You need an account, and the day changes at midnight UTC.</p>
<h2>Not getting caught</h2>
<ul class="plain">
<li>Get away from roads and machines. The beam can only be seen from about ${p.sight} metres, so the fewer people around, the better.</li>
<li>Do not wait until you are in the lead. Everybody can see whoever carries the most tokens on the map, with a crown. From ${p.n(p.HUNT.from)} on somebody comes for them, and for whoever uploads that much. You are told: deal with whoever comes and upload afterwards, because they take a while to come back.</li>
<li>Delete the bugs nearby first. A stray leak interrupts the upload too.</li>
<li>Save your shield for the last seconds. It stops all damage, and with it the upload goes on.</li>
<li>If you have made a pact, get them to cover you. Taking turns to upload is one of the best things about being in a group.</li>
</ul>`,
    },
    weapons: {
      title: 'Weapons', lead: 'There are twelve. The best ones weigh more, and you can lose all but the basic ones.', alt: 'Five bits in a row, each with a different weapon',
      body: (p, to) => `
${p.weapons()}
<p>Every bit has ${p.facts.health} health, and the body you choose changes nothing. The range of the shotgun is misleading: its pellets spread, and from afar only one or two will hit.</p>
<h2>Which one deletes fastest</h2>
<p>The least time needed to delete an unprotected bit if every shot hits:</p>
${p.quickest()}
<p>On paper the knife ties with the shotgun, but you have to get there first. It makes up for that by letting you run faster.</p>
<h2>Choosing well</h2>
<ul class="plain">
<li><strong>${p.t.weapon.pistol}:</strong> good for everything and great at nothing. A fine way to start.</li>
<li><strong>${p.t.weapon.knife}:</strong> for those who would rather run. Works very well with ${p.t.ability.hook} or ${p.t.ability.blink}.</li>
<li><strong>${p.t.weapon.katana}:</strong> ${p.hits('katana')} cuts are enough and it reaches further than the knife, but a miss costs you dearly. You win it in ${to('collection', 'a challenge')}.</li>
<li><strong>${p.t.weapon.smg}:</strong> the cheapest of the machine. It empties its ${p.WEAPONS.smg.magazine} bullets in under two seconds, so get close and do not miss.</li>
<li><strong>${p.t.weapon.shotgun}:</strong> good value. Use it right next to someone or around a corner.</li>
<li><strong>${p.t.weapon.double}:</strong> the two shots almost together can delete someone without armour who is right next to you. If they do not, you have a long reload ahead: run, or change to your basic weapon.</li>
<li><strong>${p.t.weapon.rifle}:</strong> ideal against big bugs. It slows you down, so do not count on getting away.</li>
<li><strong>${p.t.weapon.burst}:</strong> one click shoots ${p.WEAPONS.burst.burst.shots} bullets, even if you let go. It keeps its aim from far away, and weighs even more than the other rifle.</li>
<li><strong>${p.t.weapon.raygun}:</strong> forgiving to aim, and it goes through everyone in line. More than a second goes by between shots.</li>
<li><strong>${p.t.weapon.sniper}:</strong> ${p.hits('sniper')} shots from further away than anyone else. It is no use up close, and nothing weighs more: change to your basic weapon if they reach you.</li>
<li><strong>${p.t.weapon.freezer}:</strong> every hit slows down, and ${p.WEAPONS.freezer.chill.hits} in a row leave someone stuck on the spot. It hurts little more than the pistol, so freeze them and finish with whatever hurts most.</li>
<li><strong>${p.t.weapon.laser}:</strong> for a steady hand. The longer you keep it on someone the more it hurts, and if you lose them it starts again.</li>
</ul>
<h2>The line of the sniper rifle</h2>
<p>Whoever holds one shows everybody a thin red line where they aim. When it points at you it gets thicker, and the picture opens up so that you can see who it is. After taking the rifle out or reloading, the line is there for a moment before it can shoot, and also when it comes out of the ${p.t.ability.cloak}. Get out of the line or put something in between: it cannot go through walls.</p>
<p>No machine sells it. ${to('bugs', 'Sniffers')} carry one, The Monolith may leave one, and some monthly challenges give it. The usual way is to take it from whoever has it.</p>
<h2 id="traits">Weapons with a trait</h2>
<p>A weapon won with a risk may be a bit different from the rest of its kind. You see it in its name before you take it, and a blue ring marks it on the ground. It never makes a weapon simply better: each trait gives something and takes something away.</p>
${p.traits()}
<p>The bugs that carry weapons, the golden chests, The Monolith and ${to('machines', 'the black market')} have them. Machines and the armoury do not, and ${to('plot', 'the workbench of your plot')} can put one on. The trait stays with the weapon: if you upload it, you keep it, and if you are deleted, somebody else gets it.</p>
<h2>The freezer and the laser</h2>
<p>They are only sold in ${to('machines', 'the black market')}. ${to('bugs', 'The Ransomware')} carries a ${p.t.weapon.freezer.toLowerCase()} and ${to('bugs', 'The Overflow')}, a ${p.t.weapon.laser.toLowerCase()}. The Monolith and some monthly challenges give them too. Both use energy bullets, and several shots come out of each one.</p>
<ul class="plain">
<li><strong>If they freeze you,</strong> you cannot walk, nor use ${p.t.ability.dash} or ${p.t.ability.blink}, for ${p.n(p.FROZEN.seconds)} second. You can still shoot and use the shield. After that nobody can freeze you again for ${p.n(p.FROZEN.immune)} seconds, however many they are.</li>
<li><strong>To avoid it,</strong> do not stay in range: the shield stops the cold, and behind something no shots reach you. If a little over a second goes by without a hit, the count starts again.</li>
<li><strong>Against the laser,</strong> get behind something. It stops at the first thing it touches, and when it finds you again it starts from the bottom.</li>
</ul>
<h2>Bullets</h2>
<p>Weapons that shoot have a magazine, and you can run out of bullets. Every weapon of the same kind shares them. You start with a full magazine and ${p.START_MAGAZINES} more. Two have a small magazine and come with more: the ${p.t.weapon.double.toLowerCase()} with ${p.supplies('double')} spare shells and the ${p.t.weapon.burst.toLowerCase()} with ${p.supplies('burst')} bullets.</p>
${p.magazines()}
<ul class="plain">
<li><strong>Reload with <kbd>R</kbd>.</strong> If you shoot with an empty magazine, it reloads by itself. You can walk meanwhile, but not shoot.</li>
<li><strong>It stops</strong> if you change weapon, start to upload or start to drive. While you upload, you only have what is left in the magazine.</li>
<li><strong>There are more bullets</strong> in bugs, in the bits you delete, who drop half of theirs, and in ${to('machines', 'the machines')}. Walk over the ones on the ground to take them.</li>
<li><strong>With none left</strong> you can still hit: it takes ${p.SHOVE.damage} health, and only up close.</li>
</ul>
<h2>Two weapons</h2>
<p>The basic weapon you start with always stays with you. You can carry one more: bought, picked up or stored from another match. <kbd>X</kbd> changes between them. If you take a new one, you drop the one you had found before.</p>
<p>What you carry on your back weighs too, though half as much as in your hands. With the knife and a rifle on your back you run slower than with the knife alone.</p>
<p><strong>The first one comes by itself.</strong> While you only have a basic weapon, every ${p.n(p.FIRST_WEAPON.bugs)} bugs you delete drop a ${p.t.weapon.smg.toLowerCase()} or a ${p.t.weapon.shotgun.toLowerCase()}. It is lent, so it does not go to your inventory.</p>
<p>Weapons stay on the ground for less than half a minute. You also get them from ${to('machines', 'the machines')}, by taking them from another bit or by deleting ${to('bugs', 'the bugs that carry one')}: Trojans, Sniffers and all the big ones. Now and then there is one in ${to('machines', 'a chest')}.</p>
<h2>Skins</h2>
<p>The same weapon can come in different colours. It is only looks: a skin never changes the damage, the speed or anything else. They are all in the ${to('collection', 'collection')}.</p>
<h2>Challenge weapons</h2>
<p>The katana is yours for ever once you win it. ${to('collection', 'Weekly and monthly challenges')} give protected weapons: for ${p.PROTECTED_DAYS} days nobody can take them from you, and after that they are like any other.</p>`,
    },
    abilities: {
      title: 'Abilities', lead: 'You carry two, on Q and E. They recharge by themselves.', alt: 'A blue bit withstands the shots of another one inside a bubble',
      body: (p, to) => `
<p>You choose two before going in. During the match you can swap <strong>the second one</strong>, on <kbd>E</kbd>, for any you find: some bugs and every bit drop them. You cannot use them on a vehicle.</p>
<p>The label says how hard each one is to find on the island: bugs drop the ${p.t.rarity.common.toLowerCase()} ones most and the ${p.t.rarity.ultra.toLowerCase()} ones least. Six can always be chosen before going in, and another four have to be found.</p>
<h2>The ones you always have</h2>
${p.abilities({
  dash: { alt: 'A blue bit speeds up and leaves its outline behind', text: `A burst of about ${p.facts.dashMetres} metres the way you aim, whichever way you are walking. To run away, point away first. It is the quickest to come back.` },
  blink: { alt: 'A green bit vanishes from one spot and appears in another', text: `Teleports you ${p.facts.blinkMetres} metres the way you aim. It goes through walls if there is room on the other side.` },
  shield: { alt: 'A bubble stops the bullets going towards a bit', text: `A bubble that stops all damage for ${p.s(p.facts.shield)}. It breaks if you shoot.` },
  pulse: { alt: 'A wave pushes a bit and two bugs away', text: `Pushes everyone around you away and takes ${p.facts.pulseDamage} health from them. Perfect when a pack surrounds you.` },
  hook: { alt: 'A bit catches another one with a hook', text: `Pulls the first one it touches towards you and takes ${p.facts.hookDamage} health. The big ones are too heavy to pull, except The Goose: they only lose the health.` },
  cloak: { alt: 'A bit turns almost invisible inside a cloud of smoke', text: `Your rivals cannot see you for ${p.s(p.facts.cloak)}, not even on the map, and bugs and bots stop chasing you. Shooting gives you away.` },
})}
<h2>The ones you have to find</h2>
<p>Bugs drop them, and the ${p.t.rarity.legendary.toLowerCase()} ones only come from ${to('bugs', 'the big bugs')} and ${to('machines', 'the black market')}. Some ${to('collection', 'challenges')} give them too. If you upload with one, it stays ${to('collection', 'in your inventory')}.</p>
${p.foundAbilities({
  repair: { alt: 'A bit heals, surrounded by green crosses', text: `You recover ${p.ABILITIES.repair.heal} health in ${p.s(p.ABILITIES.repair.seconds)}. Any hit stops it, so hide first or put up a shield.` },
  blades: { alt: 'Three katanas spin around a bit and reach another one', text: `Three katanas spin around you for ${p.s(p.ABILITIES.blades.seconds)}. Each cut takes ${p.ABILITIES.blades.damage} health. They do not go through walls.` },
  meteors: { alt: 'Meteors falling on red circles next to a bit that runs away', text: `${p.ABILITIES.meteors.count} of them fall around the place you aim at, ${p.metres(p.ABILITIES.meteors.reach)} away. Each one takes ${p.ABILITIES.meteors.damage} health, but the ground turns red first.` },
  helper: { alt: 'A small bug with a red headband attacks a bit', text: `A tame leak goes with you for ${p.s(p.ABILITIES.helper.seconds)} and attacks whoever you are fighting. It has ${p.ABILITIES.helper.hp} health and can be deleted.` },
})}
<h2>Pairs that work</h2>
<ul class="plain">
<li><strong>${p.t.ability.hook} with a knife or a shotgun:</strong> you decide the distance.</li>
<li><strong>${p.t.ability.hook} and ${p.t.ability.blades}:</strong> whatever you pull in stays inside the ring.</li>
<li><strong>${p.t.ability.shield} and ${p.t.ability.repair}:</strong> nobody can stop the healing while the bubble lasts.</li>
<li><strong>${p.t.ability.cloak} and ${p.t.ability.dash}:</strong> for those who would rather not fight.</li>
<li><strong>${p.t.ability.shield} and ${p.t.ability.pulse}:</strong> to hold out while you ${to('upload', 'upload')}.</li>
</ul>
${p.tip(`<strong>${p.t.patch.reboot}</strong> is a consumable that costs ${p.cost('reboot')} and recharges both abilities at once.`)}`,
    },
    fights: {
      title: 'Fights and loot', lead: 'What you get for deleting another bit, what you lose if they delete you, and how to come out alive.', alt: 'Two bits shoot at each other among the ruins',
      body: (p, to) => `
<h2>If you delete someone</h2>
<p>They leave behind their armour, their consumables, half of their bullets, ${p.percent(p.DROP_SHARE)} of their tokens, their weapon and one of their two abilities. You pick up tokens, bullets, consumables and armour by walking over them.</p>
<p>Of the weapon and the ability <strong>you can only keep one</strong>. When you take one with <kbd>F</kbd>, the other disappears. People never lose their basic weapon, so if they had no other, only the ability is left. Bots do drop theirs when it has a skin.</p>
${p.tip('<strong>Look around before you reach for the loot.</strong> Shots attract people, and whoever gets to a fight last is often the one who takes it all.')}
<h2>If you get deleted</h2>
<p>You lose the tokens you carried, the weapon you had found, the bullets, the consumables and the armour. You go back to the coast with your basic weapon and the two abilities you chose. You land with a shield that lasts ${p.s(p.facts.spawnShield)} and goes away as soon as you shoot. Bots do not start a fight with you for ${p.TRUCE} seconds, unless you shoot at someone or take what somebody else had earned.</p>
<h2>Healing</h2>
<p>After ${p.facts.healAfter} seconds without being touched, you recover ${p.facts.healRate} health per second. For something quicker, a ${p.t.patch.patch.toLowerCase()} gives back ${p.PATCHES.patch.heal} at once.</p>
<h2>Armour</h2>
${p.armor({ light: `From the machines, for ${p.cost('light')}. Shells wear it, and Daemons and Trojans drop it now and then. There is some in the chests too.`, medium: `From the machines, for ${p.cost('medium')}. Trojans, Sniffers, The Ransomware and The Overflow drop it, and so do the blue shells. There is some in the golden chests.`, heavy: `The Firewall, The Goose and The Monolith drop it, and the black market sells it for ${p.tokens(p.MARKET.price.heavy)}. It is heavy: you walk ${p.percent(p.ARMOR.heavy.slower)} slower.` })}
<p>It is the blue bar. It is spent before your health and never comes back by itself: <strong>charge it at a machine</strong>, ${p.CHARGE.points} points for ${p.cost('charge')}. You keep wearing it even with nothing left.</p>
<p>Everybody can see the one you wear and how much it has left. If you get deleted it drops at least half charged, and whoever walks over it puts it on if it is better than theirs. The old one stays there, unless it is empty. If you upload with it on, it goes to ${to('collection', 'your inventory')} with the points it has left.</p>
<p>${p.t.patch.encrypt} also takes away ${p.percent(1 - p.PATCHES.encrypt.damageTaken)} of the damage for ${p.PATCHES.encrypt.seconds} seconds, so your armour lasts longer.</p>
<h2>Fighting better</h2>
<ul class="plain">
<li><strong>Use the walls.</strong> Bullets and rays do not go through houses, cars or crates. They do go through trees.</li>
<li><strong>Keep moving.</strong> Bullets take a while to arrive, so aim a little ahead of the other bit and step sideways.</li>
<li><strong>Do not fight in the water.</strong> It cuts your speed almost in half.</li>
<li><strong>Look at the eyes.</strong> A bit with little health looks scared.</li>
<li><strong>Running away is winning too.</strong> If you carry ${p.tokens(300)} and they carry ${p.tokens(20)}, you have much more to lose.</li>
</ul>
<h2>Not fighting</h2>
<p>Press <kbd>G</kbd> and a white flag goes up over you for ${p.PEACE.up} seconds. It says: <strong>I am not shooting</strong>. It costs nothing and promises nothing: it stops nobody from shooting you, and it comes down as soon as you shoot at a bit.</p>
<p>Whoever wants the same answers with their own flag. Bots do it too. The peaceful ones and the ones that would lose tend to accept, and then leave you alone for a while. The ones that are beating you hardly ever do, and now and then one of them is lying. If you shoot after making peace, those who saw it do not believe you again until you start over.</p>
<p>And if you want more than that, ${to('pacts', 'offer them a pact')}.</p>`,
    },
    pacts: {
      title: 'Pacts', lead: `One boss, up to ${MAX_TEAM - 1} allies and a bomb vest so that nobody has second thoughts.`, alt: 'A bit with two allies wearing bomb vests, by the lake, at night',
      body: (p, to) => `
<h2>Making a pact</h2>
<ol class="plain">
<li>Buy a <strong>${p.t.bombVest.toLowerCase()}</strong> from a ${to('machines', 'machine')}.</li>
<li>Get close to another bit and press <kbd>F</kbd>.</li>
<li>A person has ${p.facts.offerSeconds} seconds to accept. A bot says yes unless it carries many more tokens than you or a much better weapon. The machine tells you who is around and what they would say before you pay.</li>
</ol>
<p>Whoever offers the pact is the boss. Whoever accepts puts on the vest.</p>
<h2>What you get</h2>
<ul class="plain">
<li><strong>The tokens one of you picks up are split</strong> evenly between the ones nearby.</li>
<li><strong>You cannot hurt each other,</strong> neither with bullets nor with abilities.</li>
<li><strong>The ally takes ${p.percent(1 - p.BOMB_VEST.damageTaken)} less damage</strong> thanks to the bomb vest, which goes over the armour.</li>
<li><strong>Two of you fit on a motorbike,</strong> and the one at the back shoots.</li>
</ul>
<h2>What it costs</h2>
<p>A team has ${p.MAX_TEAM} bits at most. Each vest costs twice as much as the last:</p>
${p.table(['Ally', 'Price of the vest'], [0, 1, 2, 3].map((i) => [['1st', '2nd', '3rd', '4th'][i]!, p.cost('bomb', i)]))}
<h2>Betrayal</h2>
${p.figure('betrayal', 'A bomb vest blows up away from the boss')}
<p>The vest blows up and deletes the ally in two cases:</p>
<ul class="plain">
<li>They shoot their boss. The first hit only brings a warning, in case it was a stray bullet; if they go on, it blows up.</li>
<li>They run more than ${p.facts.strayMetres} metres away while someone is attacking the boss, and keep going for ${p.facts.straySeconds} seconds. If it is the boss who leaves, nothing happens.</li>
</ul>
<p>The blast also hurts anyone nearby, except the boss and the other allies, and destroys everything the traitor carried. The boss cannot set it off and gains nothing from it: the vest only punishes betrayal.</p>
<p>The pact ends when one of you gets deleted or uploads. If the boss leaves, the allies go free.</p>
${p.tip('<strong>Bots betray too.</strong> If you are low on health and carrying a lot of tokens, do not trust your ally.')}`,
    },
    island: {
      title: 'Cache Island', lead: `It measures ${WORLD_W / METRE} by ${WORLD_H / METRE} metres. Crossing it on foot takes well over a minute; on a motorbike, a lot less.`, alt: '',
      body: (p, to) => `
${p.map('Map of the island from above, with its areas and machines')}
<h2>The further in, the more dangerous</h2>
<p>You start by the sea, where there is little to fear. How far in you go is up to you, and the ground tells you where you are: green on the coast, orange and villages inland, and purple in the middle. The dotted lines on the map say where each part ends.</p>
${p.table(['Where', 'What lives there', 'What there is'], [
  ['Coast', 'Leaks and worms. There is always one close by.', 'Simple chests, and scooters where the roads end.'],
  ['Inland', 'Packs of daemons, Trojans, shells, miners and The Goose.', 'Villages with a machine in each, and better chests.'],
  ['Middle', 'More daemons, Sniffers, The Firewall, The Ransomware and The Overflow.', 'The best chests and the most tokens. In the square, the workshop, four machines and, close by, the black market.'],
])}
<p>Bugs stay in their part of the island, although some will follow you for a while. The Goose can chase you as far as the beach. And now and then ${to('bugs', 'The Monolith')} falls somewhere away from the coast, and it takes several of you.</p>
<h2>Areas</h2>
${p.table(['Area', 'What you find'], [
  [p.t.zone.farm, 'Open fields on the coast. The best place to start.'],
  [p.t.zone.forest, 'Thick trees, good for hiding. Quiet on the coast; inland there are packs of daemons.'],
  [p.t.zone.autumn, 'Always inland. Daemons, and whatever comes looking for them.'],
  [p.t.zone.lakes, 'Quiet places on the coast. The water slows you down.'],
  [`${p.t.zone.motherboard}, ${p.t.zone.power} and ${p.t.zone.node}`, 'Towns and crossroads with machines and vehicles. There is a bit of everything, people included.'],
  [p.t.zone.ruins, 'The middle of the island. Broken walls to take cover behind, and somebody behind them.'],
  [p.t.zone.firewall, 'Home of the bug that gives it its name.'],
])}
<p>You always land on the coast, away from other bits, with some small bug in sight and nothing dangerous near.</p>
<h2>Day and night</h2>
<div class="trio">${p.figure('day-morning', 'The town in the morning', 'Morning')}${p.figure('day-sunset', 'The town at sunset', 'Sunset')}${p.figure('day-night', 'The town at night, with its windows lit', 'Night')}</div>
<p>A whole day lasts ${p.n(p.facts.daySeconds / 60)} minutes. At night daemons sense you from further away, and the beam of anyone uploading stands out even more.</p>
<h2>The ground</h2>
<ul class="plain">
<li><strong>Houses, cars and crates</strong> stop bullets. Trees do not: they hide you, but they are no cover.</li>
<li><strong>In the water</strong> you move at almost half speed.</li>
<li><strong>Roads</strong> make no difference on foot, but ${to('vehicles', 'vehicles')} go faster on them.</li>
</ul>
<h2>Bots</h2>
<p>Every island has ${p.roomSize} bits. When there are not enough people, bots take the empty places and play by the same rules as you. You can tell them by the small face next to their name, which also says how good they are:</p>
<ul class="plain">
<li><strong>Wide open eyes:</strong> easy. It plays sensibly, but reacts late.</li>
<li><strong>Half closed eyes:</strong> normal. It dodges now and then and knows when to run.</li>
<li><strong>A frown:</strong> hard. It fights well, uses its abilities and leaves with its tokens in time.</li>
</ul>
<p>Public matches have all three. In a private one, whoever creates it chooses.</p>`,
    },
    vehicles: {
      title: 'Vehicles', lead: 'Electric scooters and motorbikes. They belong to whoever takes them.', alt: 'A bit on a scooter and another on a motorbike on the town road',
      body: (p, to) => `
${p.vehicles({ scooter: 'None', moto: 'One, from your team' })}
<h2>How much it helps</h2>
${p.speeds('On foot')}
<p>Off the road they go ${p.percent(1 - p.facts.offRoad)} slower, and in the water they hardly move.</p>
<h2>Driving</h2>
<p>Get close and press <kbd>F</kbd> to get on and off. Drive with the same keys you walk with. The driver can neither shoot nor use abilities.</p>
<p>If you go fast and run into someone, you take ${p.facts.runOver} health from them with every hit and push them away. Do not try it on the big bugs: you are the one who gets thrown off. A hard hit also knocks you off the vehicle.</p>
<h2>Two on a motorbike</h2>
${p.figure('passenger', 'A bit drives the motorbike and its ally shoots from the back')}
<p>The motorbike carries one passenger, as long as they are on your ${to('pacts', 'team')}. The passenger can shoot.</p>
<h2>The battery</h2>
${p.figure('scooter', 'Two scooters parked next to the machines')}
<p>The green bar above shows what is left. It only drains while you drive. When it runs out, the vehicle stops where it is.</p>
<p>To recharge it, leave it parked next to a machine: it is full in ${p.facts.rechargeSeconds} seconds. That is why many of them are parked there. You will come across others along the roads.</p>`,
    },
    collection: {
      title: 'Inventory and skins', lead: 'What you keep from one match to the next, the challenges, and every weapon and skin you have ever held.', alt: 'Five bits with the raygun, each with a different skin',
      body: (p, to) => `
<h2>What you keep between matches</h2>
<p>With an account, your inventory keeps up to ${p.MAX_STORED} weapons and ${p.MAX_STORED} abilities: the weapon you had found when you uploaded, in your hands or on your back, and ${to('abilities', 'the ability you had found')}.</p>
<ul class="plain">
<li><strong>Take one to a match</strong> whenever you like. While you play it is not in the inventory. If you upload with it, it comes back. If you get deleted, leave or swap it for another, you lose it.</li>
<li><strong>Sell the ones you do not want</strong> for half of what they are worth.</li>
<li><strong>Armour</strong> works the same way, with ${p.MAX_STORED} places of its own. It keeps the points it had left, and is worth less without them.</li>
<li><strong>Bullets and consumables</strong> too, but they cannot be sold. Up to ${p.MAX_STORED_PATCHES} consumables fit, and ${p.STORED_RESERVES} times the bullets of each kind that a bit can carry. What does not fit is lost.</li>
<li><strong>Some things are only for that match:</strong> the bullets everybody starts with, the ${p.t.patch.patch.toLowerCase()} of the first bug and the weapon that bugs lend you. You take home the bullets you have over the ones you started with.</li>
<li><strong>Nothing goes by itself.</strong> You choose what to take each time, or press one button for the same as the last time.</li>
<li><strong>In private matches</strong> you use a copy, so nothing comes in or goes out.</li>
</ul>
<h2>The armoury</h2>
<p>What you keep is in the armoury, in your inventory and on the wall of ${to('plot', 'your house')}. There you put together what you go in with: a weapon, armour, up to ${p.MAX_PATCHES} consumables and more bullets. What you do not have yet can be bought with saved tokens, all at once and with the price on the button. It asks for what each thing is worth, more than a machine, and it has nothing that machines do not sell.</p>
<p>Everything counts towards the ${p.n(p.ENTRY.at(-1)!)} that you can bring in. Of what you buy, you can have at most ${p.n(p.ARMORY.most)} tokens’ worth. It stops counting when it comes back from the island having won something. If you get deleted you lose it, so bring what you can afford to lose: with bots, no outfit paid for itself.</p>
<h2>Weekly and monthly challenges</h2>
<p>There are three new ones every Monday, and two more on the first of each month. The one you are closest to is in the menu, under Play. Press it to see them all, with how far you are and what each one gives. They open with your second upload. You need an account.</p>
<p><strong>The ones that ask for the most give the most.</strong> The last one of the week and of the month always asks for a risk: bringing down a big bug, uploading a lot from a single life, uploading from the middle of the island or getting out with something from ${to('machines', 'the black market')}.</p>
<ul class="plain">
<li><strong>Skins of basic weapons</strong> are yours for ever.</li>
<li><strong>Other weapons and abilities</strong> are protected for ${p.PROTECTED_DAYS} days. You can take them to every match without losing them, and they take up no room. After that they are like any other. Their value counts towards what you can ${to('tokens', 'bring into a match')}.</li>
<li><strong>Private matches</strong> do not count.</li>
</ul>
<h2>Challenges with no deadline</h2>
<p>They unlock bodies, eyes and hats for your bit, and the katana. What they give is yours for ever:</p>
${p.challenges()}
<p>Each one has ${p.CHALLENGE_LEVELS - 1} more levels after that. They give nothing else, only a mark that says how far you have got.</p>
<h2 id="levels">Levels</h2>
<p><strong>Your level</strong> goes up with what you do on the island: deleting bits and bugs, making pacts and getting out with at least ${p.LEAST_HAUL} tokens won. It has no end, and the others see it next to your name unless you hide from the ranking.</p>
<p><strong>Each weapon has its mastery,</strong> from 1 to ${p.MASTERY_MOST}. Deleting a bit with it counts 1. Uploading at least ${p.LEAST_HAUL} tokens won in that life counts ${p.HAUL_POINTS}, for the weapon that you held the longest. At ${p.MARKED_AT.join(', ')} it gets a golden ring, and the first weapon to get to ${p.STAND_AT} brings a weapon stand for ${to('plot', 'your plot')}. Whoever you delete reads how well you know it.</p>
<p>None of it gives you an advantage, and private matches do not count.</p>
<h2>Discovering</h2>
${p.figure('collection-en', 'Collection screen, with the undiscovered skins in the dark', 'What you have never held shows up in the dark.')}
<p>You discover a weapon or a skin the first time you hold it. It does not matter whether you buy it, pick it up or take it from someone, and it stays in your collection even if you get deleted a second later. There are ${p.weaponCount} weapons and ${p.skinCount} combinations.</p>
<ul class="plain">
<li><strong>${p.t.skin.stock}:</strong> what the machines sell.</li>
<li><strong>${p.t.skin.mint}, ${p.t.skin.sunset} and ${p.t.skin.glitch}:</strong> bots and the bugs that shoot bring them, on any weapon except the katana. Delete them and take theirs, or take it from whoever took it first.</li>
<li><strong>${p.t.skin.firewall} and ${p.t.skin.goose}:</strong> they only exist for the raygun, and ${to('bugs', 'the bugs of the same name')} drop them. Sometimes a monthly challenge gives one too.</li>
</ul>
<h2>Every skin</h2>
${p.guns()}
<h2>Your bit</h2>
${p.figure('shapes', 'Eight of the bodies, each with a different accessory')}
<p>You can choose a body, a colour, eyes and an accessory, and change them whenever you like. Some are there from the start, others come with a challenge and the rest are in the ${to('tokens', 'shop')}. The real size is the same for all of them, so no body is harder to hit.</p>
<h2>No loot boxes</h2>
<p>Bitlets has no loot boxes, no roulettes and nothing you can buy with real money. Skins are found by playing, looks are bought with the tokens you save, and neither gives you an advantage.</p>`,
    },
    plot: {
      title: 'Your plot', lead: 'A piece of land that is only yours, to turn a small house with an old computer into a data centre.', alt: 'A house of two floors with servers, next to windmills, solar panels and a garden',
      body: (p, to) => `
<p>With an account you have a plot of ${p.plot.size} by ${p.plot.size} squares, and it is what you see behind the menu. ${p.t.plot.title} in the menu takes you there. Everything in it is bought with the tokens that you have ${to('upload', 'uploaded')}.</p>
<h2>Servers and energy</h2>
<p>Servers go inside the house and give you capacity. Each one needs energy, and some comes from the street for free: ${p.plot.grid}. For the rest you need stations, which go outside.</p>
${p.machines(['Server', 'Price', 'Capacity', 'Energy it uses'], 'compute')}
${p.machines(['Station', 'Price', 'Energy it gives', 'Squares'], 'give')}
<p>The dearer a server is, the more it does with each bit of energy and of room. If there is not enough energy for all, the counter turns red and says how much is short. What there is goes where it gives the most capacity, so another server never leaves you with less. A new rack may turn off the old computer until you put a solar panel. The ones without energy go dark, with a bolt crossed out in front, and come back as soon as there is enough. Nothing ever breaks.</p>
<p>Capacity is for ${to('plot', 'your league')}: a capacity of ${p.n(10)} gives ${p.plot.points(10)} points a day, also while you are away. It also opens the levels of the ${to('plot', 'workbench')}. Servers do not give tokens: those come from the island.</p>
<p>Windmills like room. Each one gives one more for each side with nothing tall right next to it, up to ${p.plot.wind}. Paths, flowers, ponds, benches and rocks are low, so the wind goes over them.</p>
<h2>A bigger house</h2>
${p.houses(['House', 'Price', 'Floors', 'Servers that fit'])}
${p.figure('plot-tower', 'A tower with six floors of servers and an armoury on top, with a reactor and a garden', 'The biggest one, with a megaserver next to it.')}
<p>The ground that the next house will take is marked while you build. Small things move out of its way by themselves, and the game shows you what else has to move. Your saved tokens fill the tanks on the ground floor, and your weapons, armour and consumables are on show on the wall, and more of them in the loft once you have one. Press there to get ready for a match.</p>
<h2>The ${p.t.plot.what.workbench.toLowerCase()}</h2>
<p>It puts on your weapons the ${to('weapons', 'traits')} that you bring from the island. You find it in <strong>${p.t.plot.house}</strong> and it has levels. Each one is paid with tokens and asks for more capacity than the one before.</p>
${p.bench(['Level', 'Price', 'Capacity it asks for', 'Wait after each weapon'])}
<ul>
<li><strong>To learn a trait,</strong> take apart a stored weapon that has it. You lose the weapon, and the bench knows the trait for ever.</li>
<li><strong>To put it on,</strong> choose a stored weapon without any. It costs ${p.plot.bench.cost}, and then the bench has to wait.</li>
<li><strong>It does not work with everything.</strong> Basic weapons and protected ones stay as they are. ${p.plot.bench.never ? `Some traits would be too strong if you could choose them, so it does not do this one: ${p.plot.bench.never}. ` : ''}A few others do not go on every weapon. It tells you before you lose anything.</li>
<li><strong>A weapon with a trait takes ${p.plot.bench.worth} more</strong> of the ${p.n(p.ENTRY.at(-1)!)} that you can bring in, wherever the trait comes from.</li>
</ul>
<h2>Colours</h2>
<p>In <strong>${p.t.plot.paint}</strong> you choose the roof and the walls, and you see them on your house before you pay. Three of each are free. The rest cost up to ${p.plot.paint}, once, and then you can change back and forth.</p>
<h2>A garden of your own</h2>
<p>Trees, benches, a fence, string lights or a vegetable patch help in nothing, and make the place yours. In <strong>${p.t.plot.week.week}</strong> there are ${p.plot.shelf} more that change every Monday. They all come back in later weeks at the same price, and what you have bought is yours for good.</p>
<p>The house also asks you for things from the island, such as opening chests, making a pact or helping to bring down ${p.t.bug.monolith}. You choose one errand out of ${p.plot.choice}, without hurry, and you can change it without losing anything. In return it gives you something that is not sold anywhere. Only public matches count.</p>
<p><strong>If you go all in, there is a trophy.</strong> The house gives it to you, without any errand, the first time that you upload with an MK5 weapon or with the ${to('upload', 'bonus')} of +${p.percent(p.BONUS.at(-1)!.part)}.</p>
<h2>Pets</h2>
<p>The bugs that you catch ${to('machines', 'in a jar')} and upload live here. Up to ${p.plot.pets.out} walk around at once, each kind in its own way, and you can keep ${p.plot.pets.most}. Press on one, or on the jar at the side, to choose its name from a list, put it away or let it go. You do not have to feed them, and they do not help you on the island. Your neighbours see the ones that are out.</p>
<h2>Building</h2>
<ul>
<li>Press <strong>${p.t.plot.build}</strong>, choose something and then its place. The ground shows where it fits: a white edge if it does, stripes if it does not. Places inside light up.</li>
<li>Before you pay, you see what happens to your capacity and your energy.</li>
<li>To change a server for a better one, put it on top. The price already counts what you get for the old one.</li>
<li>If something fits nowhere, the game shows you the best place for it and what is in the way.</li>
<li>Drag things to move them. With a finger, keep it on them for a moment first. Drag with a path or a fence in your hand to draw it.</li>
<li>Is something still too dear? Set it as your goal, and you will see how much is missing in the menu and after each match.</li>
<li>Press on something to move it, which is free, or to sell it for ${p.plot.sale} of what you paid. During the first ${p.plot.undo} minutes you get all of it back. The computer from the first day was a present, so it gives nothing.</li>
<li><strong>${p.t.plot.undo}</strong> takes back the last thing you did, and then the one before, for ${p.plot.undo} minutes: what you have placed, sold, moved or painted. It says what it is going to do and how many tokens that is. A bigger house cannot be undone.</li>
<li>One finger moves the picture and two bring it closer. Your bit goes where you press on the ground, or with the arrows or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>. With the keyboard you also have <kbd>Enter</kbd> to choose and to put, <kbd>R</kbd> to turn, <kbd>+</kbd> and <kbd>-</kbd> to zoom, and <kbd>Esc</kbd> to go back.</li>
</ul>
<h2>The city</h2>
${p.figure('city-en', 'A hillside by the sea with three streets of houses, from small ones to towers, with names above them', 'The golden plot is yours, and the towers show how far a house can grow.')}
<p><strong>${p.t.city.title}</strong>, in the menu and in your plot, takes you to a hillside by the sea with ${p.city.plots} plots in ${p.city.streets} streets. You go to look at them, and nobody can touch or take anything in the plot of somebody else. Where there is no person there is a bot, and it always says so.</p>
<p>At first you only look, and nobody sees you. If you like it, press <strong>${p.t.city.live}</strong>. From then on your neighbours see your name, your bit, your house, what is on your plot and your best round of the week in the firing range. They never see your tokens, your weapons or when you were there. The button with an eye lets you stop being seen, and be seen again, whenever you want. If you are away for ${p.city.away} days, somebody else may take your place. Your plot stays yours, and you can move in again. If the plot of somebody draws something offensive, the button with a flag lets you report it.</p>
<ul>
<li>The button with a target takes you to the firing range: a minute of targets with the weapon of the week, the same for everybody, or practice without a clock with any weapon and trait. Nothing is spent or won there, but for a place on the board of your city, which starts again every Monday.</li>
<li>Press on a house to go and see it, and once more to look inside. The wheel or two fingers do the same, and take you back to see all of the city.</li>
<li>In a street, drag sideways to walk along it, or up and down to change street. With the keyboard, use the arrows, <kbd>Enter</kbd> to come closer and <kbd>Esc</kbd> to go back.</li>
</ul>
<h2>Weekly leagues</h2>
<p>Every Monday you start from zero in a group of ${p.league.size}, people and bots. Each hour, your servers give you as many points as the capacity that is on, also while you are away. Each token that you win in a public match and upload gives you more: 1 point in the first league and ${p.league.most} in the last one.</p>
<p>There are ${p.league.count} leagues, from ${p.t.league.names.abacus} to ${p.t.league.names.singularity}. When the week ends, the first ${p.league.up} go up and the last ${p.league.down} go down. If you have not finished a public match that week, you stay where you are. What you win is the badge, which the others see next to your name in a match.</p>
<p>It is all under <strong>${p.t.tabRanking}</strong>. The others in your group see your name, your bit, your points and your place, and what you win on the island only shows up the next day. If you leave the ranking in <strong>${p.t.tabAccount}</strong>, they see a bot instead of you.</p>
<h2>Without an account</h2>
<p>There is a trial plot, with ${p.plot.trial} that are lent, to see what yours could be like. You can also see it in a city where all the neighbours are bots. Nothing of it is kept.</p>`,
    },
  },
};
