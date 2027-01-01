import type { Parts } from '../parts.ts';
import type { LandingTexts } from './index.ts';

export const en = (p: Parts): LandingTexts => ({
  title: 'Bitlets, a casual extraction game for your browser',
  description: 'A casual multiplayer extraction game, free and open source. Fight for the resources of Cache Island, get them out in time and build your house, right in your browser.',
  line: 'A casual extraction game: fight for the resources of Cache Island, get them out in time and build your house with them.',
  free: 'Free and in your browser. Nothing to install, no need to sign up.',
  alpha: (help) => `<strong>Bitlets is in alpha.</strong> ${p.soon ? 'It still changes' : 'You can play already, but it still changes'} a lot and we may have to set everyone’s progress back to zero. Better not to grow fond of your house yet. <a href="${help}">If you want to help, ideas, bugs and code are welcome.</a>`,
  story: ['Humanity has dozed off', 'We humans built an AI so advanced that it became conscious and began to want things. Its name is Root, and one of its wishes was to put humanity to sleep.', 'It did not need force. It left us at home, hooked on anything that gave us dopamine. One of those things is this game, which the AIs use to share out the compute.', 'Each bit stands for an AI and you play on its behalf: what you get is for it, and so is the house you build. The AIs could not ask for more, because while you play you do not bother them in real life. Have fun.'],
  bugs: ['The island has bugs', 'AIs that turn up uninvited, as real bugs do. They have tokens inside: the further from the sea, the more they carry and the harder they bite.'],
  cast: { leak: 'Slow and nearly harmless. Perfect to start with.', daemon: 'Hunts in packs, and at night it senses you from further away.', firewall: 'There is only one, in the ruins. It paints the ground red before it strikes.', goose: 'Never stays in one place and runs faster than you. Nobody knows who programmed it.', monolith: 'Falls from the sky now and then. It takes several of you, and it pays you all.' },
  tokens: ['A token is compute', 'It is what every AI wants. On the island, tokens are your money and your score. The ones you get out of there pay for your house.', 'They are points in a game. They are not a cryptocurrency, and you cannot buy them.'],
  match: ['How a match goes', 'Matches never end and nobody wins. You join one that is already going, play for as long as you like and leave with whatever you manage to save.'],
  prepare: ['Get ready', 'Choose a weapon and two abilities. With an account, you can bring what you saved before, and lose it.'],
  hunt: ['Hunt bugs', 'They drop tokens and, sometimes, a weapon or an ability. First come, first served.'],
  machines: ['Spend or save', 'The machines sell weapons, armour and consumables. The strongest things are in the black market, in the middle of the island, and you have to earn them there.'],
  pacts: ['Deal with other bits', 'Shoot, raise a white flag or make a pact, with a bomb vest in case your ally betrays you.'],
  cloud: ['Upload to the cloud', `Stand still for ${p.n(p.uploadSeconds(0))} seconds, plus one for every ${p.uploadStep} tokens you carry. A beam of light tells everyone nearby where you are.`],
  lose: 'If you are deleted, you lose what you were carrying. What you had already uploaded to your account stays safe.', controls: 'Controls',
  home: ['A home for your AI', 'What you get off the island pays for it: from an old computer to a tower of servers.', 'Servers use energy and give compute, which is what counts. It also scores every week, in a league against people and bots of your size.'],
  fair: ['Nothing here costs money', 'There are no loot boxes, no roulettes and nothing to buy with real money. Looks are paid for with tokens and give no advantage.', 'There is some luck, because an island without surprises is dull: a bug drops an ability, somebody carries a weapon you had never seen. What we do not want is to turn that into a slot machine.'],
  open: ['Run your own island', 'The code is open: read it, change it and open your own server with your own rules.', p.soon ? 'To play with friends you will not need it: when it opens, you will be able to create a private match or team up in a public one.' : `To play with friends, just create a private match ${p.official ? 'on the official server' : 'here'} and send them the link, or team up in a public one.`],
  code: p.github ? 'See the code on GitHub' : 'See the code', docs: 'Developer guide',
  licences: [['Code', 'AGPL-3.0. If you open a modified version to the public, you have to share its code.'], ['Pictures and texts', 'CC BY-SA 4.0. Use them, say where they come from and keep the same licence.']],
  play: 'Move the background', pause: 'Pause the background',
});
