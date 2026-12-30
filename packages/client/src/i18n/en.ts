/** Every text of the game. English is the reference: other languages must have the same keys. */
export const en = {
  tagline: 'Not enough compute for everyone. Take yours.',
  play: 'Play', connecting: 'Connecting…', reconnecting: 'Connection lost. Getting you back…',
  createRoom: 'Create match', joinRoom: 'Join {code}', roomTitle: 'Private match', roomText: 'Send this link to your friends. Nothing you win or lose in here is saved.', roomEnter: 'Enter', copyLink: 'Copy link', copied: 'Copied',
  playersOnline: '{n} playing now', nobodyOnline: 'Nobody playing now, but the bots never leave',
  guest: 'Guest', name: 'Name', namePlaceholder: 'Your name', saved: 'saved tokens', rank: '#{n} on this server',
  tabKit: 'Kit', tabBit: 'Your bit', tabCollection: 'Collection', tabRanking: 'Ranking', tabOptions: 'Options', tabAccount: 'Account',
  baseWeapon: 'Base weapon, always yours', twoAbilities: 'Two abilities', bring: 'Tokens to bring in', bringHelp: 'Spend them at a machine once inside. You can lose them.', bringGuest: 'Guests start with none. With an account you can save them.', bringNone: 'None',
  protectedDays: 'protected, {n} days left', protectedDay: 'protected, last day',
  shape: 'Body', color: 'Colour', eyes: 'Eyes', hat: 'Skin', close: 'Close', back: 'Back',
  camera: 'Camera', cameraLow: 'Low', cameraTilted: 'Tilted', quality: 'Picture quality', qualities: { auto: 'Automatic', high: 'High', medium: 'Medium', low: 'Low' }, sound: 'Sound', music: 'Music', soundLow: 'Low', soundMedium: 'Medium', soundHigh: 'High', names: 'Names and health', shake: 'Camera shake', language: 'Language', on: 'On', off: 'Off',
  privacy: 'Privacy', source: 'Source code',

  signIn: 'Sign in', signUp: 'Create account', signOut: 'Sign out', password: 'Password', passwordHelp: 'At least 8 characters', noEmail: 'No email needed.', haveAccount: 'I already have an account', noAccount: 'I have no account', forgot: 'I forgot my password',
  recoverTitle: 'New password', recoveryCode: 'Recovery code', newPassword: 'New password', recoverDo: 'Change password',
  recoveryTitle: 'Keep this code', recoveryText: 'It is the only way back in if you forget your password. We cannot show it again.', recoveryDone: 'I have it',
  accountWhy: 'Keep your tokens, statistics and collection. As a guest you lose everything when you leave.', removeAccount: 'Delete account', removeText: 'Your tokens, statistics and collection are deleted for good. Type your password to confirm.', removed: 'Account deleted',
  claimTitle: 'Keep your {n} tokens', since: 'Bit since {date}',

  mostUsed: 'Most used weapon', none: 'None yet', weaponsFound: 'Weapons found', skinsFound: 'Skins found', kills: 'Deletions', deaths: 'Times deleted', bugsKilled: 'Bugs', played: 'Time played', bestUpload: 'Best upload', uploads: 'Uploads', driven: 'Driven', collectionGuest: 'Create an account and every weapon and skin you hold stays here.',
  weaponStats: '{time} in hand, deletions: {kills}', howStock: 'At Hardware machines', howFound: 'You discover a weapon the first time you hold it. Other bits carry the special skins.', howFirewall: 'The Firewall has it', howGoose: 'The Goose has it',
  rankingEmpty: 'Nobody has saved a token yet. You could be first.', rankingHelp: 'Tokens saved on this server',
  idle: 'While you were away, existing cost you {n} tokens. The first {safe} are always safe.',

  cancelUpload: 'Cancel (T)', upload: 'Upload (T)', menuKey: 'Menu (Esc)', leaveTitle: 'Leave the match?', leaveText: 'You lose what you carry: {n} tokens. To keep them, upload first.', leaveDo: 'Leave', stay: 'Stay',
  dismount: 'Get off', pactWith: 'Pact with {name}', acceptPact: 'Join {name}', closeShop: 'Close', battery: '{vehicle}, battery', vest: 'vest', pacts: 'pact ×{n}', emptySlot: 'Empty slot', usePatch: 'Use {name}', passenger: '{vehicle}, passenger',
  moveKeys: 'Move', aimKeys: 'Aim and shoot', abilityKeys: 'Abilities', useKey: 'Take, ride, buy, pact', patchKeys: 'Use patches', uploadKey: 'Upload what you carry', mouse: 'Mouse',

  deletedBy: '{name} deleted you', deletedByBug: { leak: 'A leak deleted you', daemon: 'A daemon deleted you', firewall: 'The Firewall deleted you', goose: 'The Goose deleted you' }, deletedPlain: 'You were deleted', deletedByVest: 'Your vest blew up', lostVest: 'You turned on your boss. The blast destroyed everything you carried.',
  lostNothing: 'You carried next to nothing, so not much is lost.', lostSome: 'You carried {n} tokens. Half dropped and the other half is gone.', again: 'Reboot', toMenu: 'Back to menu',
  uploadedTitle: 'Safe in the cloud', uploadedSold: 'Includes {n} for your weapon.', uploadedSaved: 'You now have {n} saved.', uploadedGuest: 'Create an account in the next {n} minutes and they are yours.', uploadedPrivate: 'Private matches are for fun, so they are not saved.', keepThem: 'Keep them',
  inThisMatch: 'This match', newDiscoveries: 'Discovered', survived: 'Survived',

  notice: {
    welcome: 'Hunt bugs to collect your first tokens', took_weapon: 'Now carrying: {weapon}', took_ability: 'New ability: {ability}', bought: 'Bought: {item}', not_enough: 'Not enough tokens', patches_full: 'You already carry three patches', vest_worn: 'You already wear a vest', already_yours: 'You already carry one', team_full: 'Your team is full',
    pact_ready: 'Get close to someone and press F to offer a pact', pact_asked: 'Waiting for {name} to answer', pact_offer: '{name} wants you on their team. You would share tokens, but the vest blows up if you betray them', pact_silence: '{name} did not answer', pact_yes: '{name} is on your team', pact_no: '{name} said no: they are doing better than you', friendly_fire: 'You are hitting your boss. Keep going and your vest blows up', betrayed: '{name} betrayed you and their vest blew up', you_deleted: 'You deleted {name}. Take their weapon or their ability', big_bug: 'You deleted {bug}',
    upload_hit: 'Upload interrupted', upload_moved: 'You moved: upload cancelled', battery_empty: 'Out of battery. Leave it next to a machine to recharge', discovered: 'Discovered: {weapon}',
  },
  error: {
    version: 'There is a new version of the game. Reload the page.', full: 'The server is full. Try again in a moment.', no_room: 'That match no longer exists.', bad_join: 'The server did not understand us. Reload the page.', kicked: 'The server closed the connection.', elsewhere: 'You are playing in another tab.', offline: 'Cannot reach the server.',
    bad_name: 'Use 3 to 16 letters, numbers, - or _.', bad_password: 'Use at least 8 characters.', name_taken: 'That name is taken.', wrong: 'The name and the password or code do not match.', slow_down: 'Too many tries. Wait a few minutes.', signup_closed: 'This server does not take new accounts.', rooms_closed: 'This server has no private matches.', rooms_full: 'Too many private matches are open. Try again in a minute.', playing: 'You are in a match. Leave it first.', signed_out: 'Your session has expired. Sign in again.',
  },
  noGraphics: 'Your browser cannot show 3D graphics', noGraphicsText: 'Try another browser, or turn on hardware acceleration.',

  weapon: { knife: 'Knife', pistol: 'Pistol', shotgun: 'Shotgun', rifle: 'Fast rifle', raygun: 'Raygun' },
  weaponInfo: { knife: 'Hits hard, up close, and you run faster', pistol: 'Reliable at any distance', shotgun: '{pellets} pellets, up close', rifle: '{rate} bullets per second, heavy', raygun: 'Goes through everyone' },
  skin: { stock: 'Stock', mint: 'Mint', sunset: 'Sunset', glitch: 'Glitch', firewall: 'Firewall', goose: 'Goose' },
  ability: { dash: 'Dash', blink: 'Blink', shield: 'Shield', pulse: 'Pulse', hook: 'Hook', cloak: 'Cloak' },
  abilityInfo: { dash: 'A quick burst the way you walk', blink: 'Teleport 5 metres ahead', shield: 'Blocks everything for a moment', pulse: 'Pushes everyone away', hook: 'Pulls someone to you', cloak: 'Nobody can see you' },
  patch: { patch: 'Patch', overclock: 'Overclock', encrypt: 'Encryption', reboot: 'Reboot' },
  patchInfo: { patch: 'Restores {heal} health', overclock: '{speed}% faster, {seconds} s', encrypt: '{less}% less damage, {seconds} s', reboot: 'Recharges your abilities' },
  vestName: { vest: 'Vest', bomb: 'Bomb vest' }, vestInfo: { vest: '{less}% less damage', bomb: 'To offer a pact' },
  machine: { patches: 'Patches', hardware: 'Hardware' },
  vehicle: { scooter: 'Scooter', moto: 'Motorbike' },
  bug: { leak: 'a leak', daemon: 'a daemon', firewall: 'The Firewall', goose: 'The Goose' },
  zone: { forest: 'Random Forest', autumn: 'Decision Trees', farm: 'Server Farm', lakes: 'Data Lakes', ruins: 'Legacy Code', firewall: 'The Firewall', node: 'Node', motherboard: 'Motherboard', power: 'Power Supply', sea: 'The Sea' },
  shapes: { ball: 'Ball', cube: 'Cube', toast: 'Toast', ghost: 'Ghost', star: 'Star', mushroom: 'Mushroom', pill: 'Pill', onigiri: 'Onigiri' },
  hats: { none: 'None', headband: 'Headband', cowboy: 'Cowboy', pirate: 'Pirate', astronaut: 'Astronaut', duck: 'Duck', chef: 'Chef' },
  eyeKinds: { dots: 'Dots', round: 'Round', visor: 'Visor' },
};
export type Texts = typeof en;
