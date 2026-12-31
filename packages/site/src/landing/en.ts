import type { Parts } from '../parts.ts';
import type { LandingTexts } from './index.ts';

export const en = (p: Parts): LandingTexts => ({
  title: 'Bitlets, a casual extraction game for your browser',
  description: 'A casual multiplayer extraction game, free and open source. Fight other bits, collect resources and rule Cache Island, right in your browser.',
  line: 'A casual extraction game: fight other bits, collect resources and rule Cache Island. Get out in time or you lose what you carry.',
  free: 'Free and in your browser. Nothing to install, no need to sign up.',
  story: ['Humanity has dozed off', 'We humans built an AI so advanced that it became conscious and began to want things. Its name is Root, and one of the things it wanted was to put humanity to sleep.', 'It did not need force. It left us at home, hooked on anything that gave us dopamine. One of those things is this game, which the AIs use to share out the compute.', 'Each bit stands for an AI and you play on its behalf: the resources you get on Cache Island are for it. The AIs could not ask for more, because while you play you do not bother them in real life. Have fun.'],
  bugs: ['The island has bugs', 'The real world has bugs, and so does the island. Here they are AIs that turn up uninvited. They have tokens inside, so everybody is after them.'],
  cast: { leak: 'Slow and nearly harmless. Perfect to start with.', daemon: 'Hunts in packs, and at night it senses you from further away.', firewall: 'There is only one, in the ruins. It paints the ground red before it strikes.', goose: 'Never stays in one place and runs faster than you. Nobody knows who programmed it.' },
  tokens: ['A token is compute', 'Your bit uses it up just by existing, and tokens keep it running. They are also your money and your score: spend them and you get stronger, save them and you climb the ranking.', 'They are points in a game. They are not a cryptocurrency, and you cannot buy them.'],
  match: ['How a match goes', 'Matches never end and nobody wins. You join one that is already going, play for as long as you like and leave with whatever you manage to save.'],
  prepare: ['Get ready', `Choose a basic weapon and two abilities. With an account, you can bring up to ${p.n(Math.max(...p.ENTRY))} of your saved tokens.`],
  hunt: ['Hunt bugs', 'They drop tokens and, sometimes, a new ability. It all stays on the ground, and anyone can take it.'],
  machines: ['Spend or save', 'The machines sell consumables, weapons, bullets and armour. Whatever you buy comes out of your score.'],
  pacts: ['Deal with other bits', 'Shoot, run or offer a pact. Your ally wears a bomb vest that goes off if they betray you.'],
  cloud: ['Upload to the cloud', `Stand still for ${p.n(p.uploadSeconds(0))} seconds, plus one for every ${p.uploadStep} tokens you carry. A beam of light tells everyone nearby where you are.`],
  lose: 'If you are deleted, you lose what you were carrying. What you had already uploaded to your account stays safe.', controls: 'Controls',
  home: ['A home for your AI', 'What you upload builds your house. It starts with an old computer and can end up as a tower full of servers.', 'Servers need energy, and together they give you computing capacity: that is what you build for.'],
  fair: ['Nothing here costs money', 'There is no real-money shop, no loot boxes and no roulettes. Skins change how a weapon looks, never how strong it is.', 'There is some luck, because an island without surprises is dull: a bug drops an ability, somebody carries a weapon that looks like nothing you had seen before. You come across it by playing. What we do not want is to turn that surprise into a slot machine.'],
  open: ['Run your own island', 'All the code is open. You can read it, change it and open your own server with your own rules.', p.soon ? 'You will not need that to play with friends. When the game opens, you will be able to create a private match and send them the link.' : `You do not need that to play with friends: create a private match ${p.official ? 'on the official server' : 'here'} and send them the link.`],
  code: p.github ? 'See the code on GitHub' : 'See the code', docs: 'Developer guide',
  licences: [['Code', 'AGPL-3.0. If you open a modified version to the public, you have to share its code.'], ['Pictures and texts', 'CC BY-SA 4.0. Use them, say where they come from and keep the same licence.']],
  play: 'Move the background', pause: 'Pause the background',
});
