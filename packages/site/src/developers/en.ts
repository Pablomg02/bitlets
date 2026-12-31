import type { DeveloperTexts } from './index.ts';

export const en: DeveloperTexts = {
  title: 'Developer guide',
  groups: { first: 'First steps', server: 'Your server', code: 'The code', together: 'Taking part' },
  words: { setting: 'Setting', normally: 'If you leave it', meaning: 'What it changes', yes: 'Yes', no: 'No', commands: 'Commands', inEnglish: '' },
  settings: {
    SERVER_NAME: 'The name your players see in the menu.', ROOM_SIZE: 'How many bits each island has, counting bots.', MAX_ROOMS: 'How many matches there can be at once.', ALLOW_PRIVATE_ROOMS: 'Whether players can create private matches.',
    ALLOW_SIGNUP: 'Whether new accounts can be created. With “No”, guests and existing accounts can still play.', MAX_PER_ADDRESS: 'How many people can play from the same connection. Raise it for a school or an office.', SIGNUPS_PER_HOUR: 'How many accounts can be created in an hour from the same connection.', SOURCE_URL: 'Where the code is. If you change the game, put the address of your version here.',
  },
  chapters: {
    start: {
      title: 'For developers', lead: 'All of Bitlets is open source. Here is how to try it on your computer, open your own server and change the game.', alt: 'A red bit in front of the two vending machines, and another one in a cowboy hat next to it',
      body: (p, to, guide) => `
<h2>What do you want to do?</h2>
${p.table(['You want to', 'Go to'], [
  ['Play with friends', `${guide('friends', 'Playing with friends')}. You do not need a server: the official one ${p.soon ? 'will have' : 'has'} private matches.`],
  ['Have your own server', to('host', 'Running a server')], ['Set your own rules', to('rules', 'Your rules')], ['Change the game', to('change', 'Changing the game')], ['Help the project', to('join', 'Sending a change')], ['Know what the licence allows', to('rights', 'What you can do')],
], 'loose')}
<h2>Try it on your computer</h2>
<p>You need Git and Node.js ${p.node} or newer. These commands give you the whole game, with its server and its bots:</p>
${p.run(p.clone, 'cd bitlets', 'npm install', 'npm run dev')}
<p>Then open <code>http://localhost:5173</code>. When you save a file, the game and the server update by themselves. To play against yourself, open a private window and join as a guest.</p>
<p>The accounts you create are kept in the <code>data</code> folder. Delete it with the server stopped and you start from scratch.</p>
<h2>Useful commands</h2>
${p.table(['Command', 'What it does'], [
  ['<code>npm run dev</code>', 'Starts the game to work on it'], ['<code>npm test</code>', 'Runs the tests'], ['<code>npm run check</code>', 'Checks everything: types, tests, and that the game and the site can be built'], ['<code>npm run build</code>', 'Builds the game'], ['<code>npm start</code>', 'Starts what was built, at <code>http://localhost:8080</code>'], ['<code>npm run site</code>', 'Builds this website'],
], 'loose')}`,
    },
    rights: {
      title: 'What you can do', lead: 'Nearly everything, as long as you give others the same freedom you had.', alt: '',
      body: (p, to) => `
<p>The project has two licences: one for the code and one for the pictures and texts. This is a summary. What counts is the text of each one.</p>
<h2>The code</h2>
<p>It is under the ${p.repo('LICENSE', 'AGPL-3.0')} licence. The 3D models and the sounds are code too: the game builds them when it starts.</p>
<ul class="plain">
<li><strong>You can</strong> use it, read it, change it, copy it and open servers, also to make money.</li>
<li><strong>If you open a server without changing anything</strong>, there is nothing else to do. The game already links to this code.</li>
<li><strong>If you change the game and others play your version</strong>, you have to offer them your code under the same licence. That is what the <code>SOURCE_URL</code> setting is for, in ${to('rules', 'Your rules')}.</li>
<li><strong>You cannot</strong> close your version or remove the licence and copyright notices.</li>
</ul>
<h2>Pictures and texts</h2>
<p>They are under the ${p.repo('LICENSE-ASSETS.md', 'CC BY-SA 4.0')} licence. You can use and change them, also to sell something, as long as you say where they come from, link the licence and say whether you changed them. If you publish a changed version, use the same licence.</p>
${p.tip('<strong>Make it clear that it is yours.</strong> Give your server another name, so nobody takes it for the official one. That is the <code>SERVER_NAME</code> setting.')}
<h2>What we do not accept here</h2>
<p>This project takes no loot boxes, no paid randomness and nothing sold for real money. The licence does not stop you from adding them to your version.</p>`,
    },
    host: {
      title: 'Running a server', lead: 'A Linux computer, a domain and a little time. The game, the accounts and the matches are a single program.', alt: '',
      body: (p, to) => `
<h2>Without a domain, to have a look</h2>
<p>If you have Podman, these commands build the game and open it only on your computer, at <code>http://localhost:8080</code>. Nothing is kept when you close it.</p>
${p.run(p.clone, 'cd bitlets', 'podman build -t localhost/bitlets .', 'podman run --rm -p 127.0.0.1:8080:8080 localhost/bitlets')}
<h2>What you need</h2>
<ul class="plain">
<li>A Linux server with Podman ${p.host.podman} or newer.</li>
<li>${p.host.memory} GB of memory and ${p.host.disk} GB of free disk.</li>
<li>A domain that points to that server, with ports 80 and 443 open.</li>
</ul>
<h2>The steps</h2>
<ol class="plain">
<li>Prepare the computer, only once.</li><li>Download the game and build it.</li><li>Create the key that protects two-step verification, and keep it somewhere safe.</li><li>Say which domain is yours.</li><li>Start it. It asks for the <code>https</code> certificate by itself.</li>
</ol>
<p>The exact commands for each step, and what to do if something fails, are in ${p.doc('docs/self-hosting.md', 'the guide to run a server')}.</p>
<h2>The website is separate</h2>
<p>To play, the game is enough. If you want a website too, choose:</p>
<ul class="plain">
<li><strong>Link to the official one.</strong> With the setting <code>GUIDE_URL=${p.officialSite}</code>, the menu of your game leads to its guide. There is nothing else to set up.</li>
<li><strong>Have your own.</strong> Landing page, guides and privacy, with your addresses and the numbers of your version of the game. It uses the same settings as your server, and works anywhere that serves files. The steps are in ${p.doc('docs/site.md#put-it-online', 'the document about the website')}.</li>
</ul>
<h2>How many people fit</h2>
<p>With the normal settings, ${p.n(p.players)} people in ${p.maxRooms} matches. A fast computer can take more: there are ${p.doc('docs/architecture.md#load', 'figures and a tool to measure yours')}.</p>
<h2>What you take on</h2>
<ul class="plain">
<li><strong>Updating it.</strong> New versions also bring security fixes.</li>
<li><strong>Making backups.</strong> If the disk breaks, everybody's accounts are lost. ${to('data', 'Accounts and data')} explains it.</li>
<li><strong>Looking after your players' data.</strong> Whoever runs the server is responsible for what it keeps.</li>
</ul>`,
    },
    rules: {
      title: 'Your rules', lead: 'Some change with a setting. The rest, in the code.', alt: '',
      body: (p, to) => `
<h2>With a setting</h2>
${p.settings()}
<p>If you set up the server with Podman, they go in the <code>bitlets.env</code> file, one per line and without quotes, and the game has to be restarted. If you start it by hand, they go before the command:</p>
${p.run('SERVER_NAME="Ana\'s island" ROOM_SIZE=20 npm start')}
<p>Where the table says Yes or No, write <code>true</code> or <code>false</code>. There are a few more, mostly technical, in ${p.doc('docs/architecture.md#settings', 'the full list')}.</p>
<h2>In the code</h2>
<p>Prices, the damage of weapons, the speed of vehicles, what each bug drops or the tokens you lose when you are deleted have no setting. They are together in three files that are easy to read:</p>
${p.paths([['packages/shared/src/content.ts', 'Weapons, abilities, consumables, vehicles and bugs, with their numbers.'], ['packages/shared/src/economy.ts', 'Tokens: how many you can bring, how many drop, how long they take to upload and how much an inventory holds.'], ['packages/shared/src/goods.ts', 'What the shop in the menu sells, with its prices.']])}
<p>There is an example in ${to('change', 'Changing the game')}. Remember that you then have to ${to('rights', 'offer your code')} to whoever plays.</p>
<h2>Each server is a world of its own</h2>
<p>Accounts and tokens belong to each server and never move between them. So you can give away a thousand tokens on yours without spoiling the game for anyone else.</p>`,
    },
    data: {
      title: 'Accounts and data', lead: 'What a server keeps, where, and how not to lose it.', alt: '',
      body: (p, to) => `
<h2>What is in the data folder</h2>
${p.table(['File', 'What it holds'], [
  ['<code>bitlets.sqlite</code>', 'The accounts: name, tokens, inventory, what they have bought, collection, statistics and open sessions'], ['<code>telemetry.sqlite</code>', 'Counters to balance the weapons, without names or addresses'], ['<code>secret.key</code>', 'The key of two-step verification, unless you set it yourself in <code>SECRET_KEY</code>'],
], 'loose')}
<p>Nobody is asked for an email. Of each password, only a hash is kept, and the password cannot be read from it. Private matches save nothing.</p>
<h2>Backups</h2>
<p>With the Podman server, this command makes a copy while people play:</p>
${p.run('podman exec bitlets node backup.ts > copy.sqlite')}
<ul class="plain">
<li><strong>Do not copy the file by hand</strong> while the game is running: it would lack the latest changes.</li>
<li><strong>Take the copies to another computer</strong>, and keep them private.</li>
<li><strong>Keep the key apart.</strong> It is not in the copies, and without it the server does not start if anyone uses two-step verification.</li>
</ul>
<p>How to restore a copy or move to another computer is in ${p.doc('docs/self-hosting.md#restore', 'the guide to run a server')}.</p>
<h2>When it stops</h2>
<p>When the server stops, what each player was carrying goes to their account. Guests have ${p.CLAIM_MINUTES} minutes from when it comes back to create an account and keep theirs. Still, matches are cut short. Look for a quiet moment.</p>
<p>What it takes to set one up is in ${to('host', 'Running a server')}.</p>`,
    },
    code: {
      title: 'Where everything is', lead: 'A single repository, in TypeScript, with the game, the server and this website.', alt: '',
      body: (p, to) => `
<h2>The packages</h2>
${p.paths([['packages/shared', 'The island, the rules and the simulation. The server and the browser both use it, so they do the same sums.'], ['packages/server', 'Matches, accounts, the database and the statistics.'], ['packages/client', 'What you see: the 3D picture, the menus, the sound and the texts in English and Spanish.'], ['packages/site', 'The landing page, the player guide and this guide.']])}
<h2>Where to start reading</h2>
${p.paths([['packages/shared/src/sim/sim.ts', 'The rules of a match: shots, tokens, pacts and uploads.'], ['packages/shared/src/sim/bots.ts', 'How bots decide.'], ['packages/shared/src/world.ts', 'How the island is built.'], ['packages/server/src/match/room.ts', 'A match on the server.'], ['packages/client/src/render/models.ts', 'Bits, bugs and weapons, made with code.']])}
<h2>What it is made with</h2>
<p>Node.js on the server, with SQLite to store the data. In the browser, three.js for the 3D. There is no game engine and no other service to install.</p>
<h2>Documents</h2>
<p>They live next to the code:</p>
${p.paths([['docs/design.md', 'The rules of the game and the reasons behind them.'], ['docs/architecture.md', 'How the pieces fit, the settings and the performance figures.'], ['docs/self-hosting.md', 'How to set up and look after a server.'], ['docs/telemetry.md', 'What is counted in matches to balance the weapons.'], ['docs/site.md', 'How this website is made.']])}
<p>To understand what happens while you play, go on to ${to('match', 'How a match works')}.</p>`,
    },
    match: {
      title: 'How a match works', lead: 'The server decides everything. Your browser only tells it which keys you press, and draws what happens.', alt: '',
      body: (p, to) => `
<h2>From the key to the screen</h2>
<ol class="plain">
<li><strong>You press a key.</strong> The browser sends it to the server. It never says where you are or whom you hit, only what you pressed.</li>
<li><strong>The server moves the island</strong> ${p.ticks} times per second: bits, bugs, bullets and tokens.</li>
<li><strong>It tells you what is near you</strong> ${p.snapshots} times per second. Anything further than about ${p.sight} metres is not sent, except where the five who carry the most tokens, your friends and The Monolith are.</li>
<li><strong>The browser draws it.</strong> It shows everyone else with a slight delay, so that they move without jumps.</li>
</ol>
<h2>Why you do not notice the wait</h2>
<p>The browser has the same rules as the server. When you press a key, it moves your bit at once, and corrects it if the server says otherwise. That is why walking or dashing never waits for the connection.</p>
<h2>What about cheating</h2>
<p>Since the server decides movement, damage and tokens, changing the game in your browser gives you neither health nor money. It does not show you who is hidden by a cloak or in smoke either, because that is never sent.</p>
${p.tip('<strong>Everything can be repeated.</strong> The luck in a match comes from a seed, so a test can play the same match twice and get the same result.')}
<p>The details are in ${p.doc('docs/architecture.md#match-loop', 'the architecture document')}. If you want to touch something, go to ${to('change', 'Changing the game')}.</p>`,
    },
    change: {
      title: 'Changing the game', lead: 'Where to look depending on what you want to change, with a complete example.', alt: '',
      body: (p, to) => `
<h2>An example: a cheaper shotgun</h2>
<ol class="plain">
<li>Start the game with <code>npm run dev</code>, as on ${to('start', 'the first page')}.</li>
<li>Open ${p.repo('packages/shared/src/content.ts')} and look for <code>shotgun</code>. Change <code>${p.price.now}</code> to <code>${p.price.then}</code>.</li>
<li>At the very top, raise the version: from <code>${p.price.version}</code> to <code>${p.price.next}</code>. That way the statistics from before and after are not mixed.</li>
<li>Join a match and look at a machine, which asks for three quarters of what each thing is worth. The player guide changes by itself too, the next time it is built.</li>
<li>Run <code>npm run check</code>.</li>
</ol>
<h2>Where the rest is</h2>
${p.table(['You want to change', 'File'], [
  ['Prices, weapons, vehicles and bugs', p.repo('packages/shared/src/content.ts')], ['How many tokens drop, come in or are uploaded', p.repo('packages/shared/src/economy.ts')], ['What the shop in the menu sells', p.repo('packages/shared/src/goods.ts')], ['Challenges', p.repo('packages/shared/src/challenges.ts')], ['A rule of the match', p.repo('packages/shared/src/sim/sim.ts')], ['Walking speed', p.repo('packages/shared/src/movement.ts')], ['The shape of the island', p.repo('packages/shared/src/world.ts')], ['The texts', `${p.repo('packages/client/src/i18n/es.ts')} and ${p.repo('packages/client/src/i18n/en.ts')}`], ['How characters look', p.repo('packages/client/src/render/models.ts')], ['Colours and light', p.repo('packages/client/src/render/palette.ts')], ['Sounds', p.repo('packages/client/src/audio/recipes.ts')],
], 'loose')}
<h2>Without breaking anything</h2>
<ul class="plain">
<li>The tests play real matches. If you change a rule, change its test too.</li>
<li>Every text exists in both languages. If one is missing, the tests say so.</li>
<li>To hear the sounds without playing, open <code>http://localhost:5173/sound-test.html</code>.</li>
</ul>
<h2>Is it balanced?</h2>
<p>The server counts which weapons win and which areas stay empty. <code>npm run report</code> sums it up. How to read it is in ${p.doc('docs/telemetry.md', 'the statistics document')}.</p>`,
    },
    join: {
      title: 'Sending a change', lead: 'A bug, an idea, a translation or code: it all helps.', alt: 'Five colourful bits together on the beach at sunset',
      body: (p, to) => `
<h2>Without writing code</h2>
<p>Report a bug or suggest an idea on ${p.repo('README.md', 'GitHub')}, in the Issues tab. Say what you expected, what happened and how to repeat it.</p>
<h2>With code</h2>
<ol class="plain">
<li>Find a task that is ${p.issues('ready', 'ready to start')} and comment that you want it. Wait for the answer, so that two people do not do the same work. If your idea is big, ask first.</li>
<li>Fork the repository on GitHub and create a new branch.</li>
<li>Make the change and run <code>npm run check</code>.</li>
<li>Open a pull request that says what changes for the player and how you checked it.</li>
</ol>
<p>Code, comments and issues are in English. The rest is in ${p.doc('CONTRIBUTING.md', 'the contributing guide')}. You can use AI tools, as long as you understand and have tested what you send.</p>
<h2>What will not change</h2>
<ul class="plain">
<li>No loot boxes and nothing sold for real money.</li><li>Permanent rewards are different, never stronger.</li><li>Every body takes hits the same way. Skins give no advantage.</li><li>The server decides movement, damage and tokens.</li>
</ul>
<h2>A security problem</h2>
<p>Do not report it in an issue, where everyone can see it. ${p.advisory('Tell us in private')}, and test only on a server of your own.</p>
<p>What you send is still yours, and is published under ${to('rights', 'the same licences')} as the rest.</p>`,
    },
  },
};
