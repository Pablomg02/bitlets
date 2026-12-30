import type { Parts } from '../parts.ts';
import type { LandingTexts } from './index.ts';

export const en = (p: Parts): LandingTexts => ({
  title: 'Bitlets, a casual extraction game for your browser',
  description: 'A casual multiplayer extraction game, free and open source. Fight other bits, collect resources and rule Cache Island, right in your browser.',
  line: 'A casual extraction game: fight other bits, collect resources and rule Cache Island. Get out in time or you lose what you carry.',
  free: 'Free and in your browser. Nothing to install, no need to sign up.', keyboard: 'Free and in your browser. You need a keyboard and a mouse to play.',
  story: ['Humanity has dozed off', 'We humans built an AI so advanced that it became conscious and began to want things. Its name is Root, and one of the things it wanted was to put humanity to sleep.', 'It did not need force. It left us at home, hooked on anything that gave us dopamine. Some people watch videos all day, and some play a game where small AIs, the bits, fight over the resources of Cache Island.', 'What hardly anyone knows is that the island really decides which AI gets the compute. The game is called Bitlets. Have fun.'],
  bugs: ['The island has bugs', 'Not even the most advanced AI writes perfect code. The bugs Root left behind roam the island with tokens inside, so everybody is after them.'],
  cast: { leak: 'Slow and nearly harmless. Perfect to start with.', daemon: 'Hunts in packs, and at night it senses you from further away.', firewall: 'There is only one, in the ruins. It paints the ground red before it strikes.', goose: 'Wanders all over the island and runs faster than you. Nobody knows who programmed it.' },
  tokens: ['A token is compute', 'Your bit uses it up just by existing, and tokens keep it running. They are also your money and your score: spend them and you get stronger, save them and you climb the ranking.', 'They are points in a game. They are not a cryptocurrency, and you cannot buy them.'],
  match: ['How a match goes', 'Matches never end and nobody wins. You join one that is already going, play for as long as you like and leave with whatever you manage to save.'],
  prepare: ['Get ready', `Choose a basic weapon and two abilities. With an account, you can bring up to ${p.n(Math.max(...p.ENTRY))} of your saved tokens.`],
  hunt: ['Hunt bugs', 'They drop tokens and, sometimes, a new ability. It all stays on the ground, and anyone can take it.'],
  machines: ['Spend or save', 'The machines sell patches, weapons and vests. Whatever you buy comes out of your score.'],
  pacts: ['Deal with other bits', 'Shoot, run or offer a pact. Your ally wears a bomb vest that goes off if they betray you.'],
  cloud: ['Upload to the cloud', `Stand still for ${p.n(p.uploadSeconds(0))} seconds, plus one for every ${p.uploadStep} tokens you carry. A beam of light tells everyone nearby where you are.`],
  lose: 'If you are deleted, you lose what you were carrying. What you had already uploaded to your account stays safe.', controls: 'Controls',
  fair: ['Nothing here costs money', 'There is no real-money shop, no loot boxes and no roulettes. Skins change how a weapon looks, never how strong it is.', 'There is some luck, because an island without surprises is dull: a bug drops an ability, somebody carries a weapon that looks like nothing you had seen before. You come across it by playing. What we do not want is to turn that surprise into a slot machine.'],
  open: ['Run your own island', 'All the code is open. You can read it, change it and open your own server with your own rules.', 'You do not need that to play with friends: create a private match on the official server and send them the link.'],
  code: 'See the code on GitHub', docs: 'Developer guide',
  licences: [['Code', 'AGPL-3.0. If you open a modified version to the public, you have to share its code.'], ['Pictures and texts', 'CC BY-SA 4.0. Use them, say where they come from and keep the same licence.']],
  play: 'Move the background', pause: 'Pause the background',
});
