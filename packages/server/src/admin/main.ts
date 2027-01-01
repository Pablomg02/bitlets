/**
 * What whoever runs a server can do with an account whose owner cannot sign in, or does not follow the rules. Only from the computer of the server, and while people play:
 * see docs/self-hosting.md. It uses the same code as the game, and has nothing to do with passwords, codes or sessions other than closing them.
 *
 * It asks for the names instead of taking them from the command, because the terminal keeps a history of commands for longer than the server keeps an account. And it looks
 * for one account at a time, with its whole name: it is not for walking around in the lives of others.
 */
import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { VERSION as GAME, isAlpha } from '@bitlets/shared';
import { readConfig } from '../config.ts';
import { Accounts } from '../storage/accounts.ts';
import { VERSION, openDatabase, transaction } from '../storage/database.ts';
import { emptyWal } from '../storage/file.ts';
import { isSame } from '../storage/passwords.ts';
import { startEverybodyOver } from '../storage/reset.ts';
import { isPending, leave, type Action } from './actions.ts';
import { drawn } from './drawn.ts';

const HELP = `Looks after the accounts of the server in DATA_DIR (./data by default), one at a time. It works while people play.

  find       Says whether there is an account, since when, and when it was last used
  export     Writes all the data of an account, except what protects it
  rename     Gives an account another name, and leaves a note for its owner
  hide       Takes an account out of the ranking, and its plot out of sight. Its owner can go back to both
  reports    Lists the plots that people have reported. It asks for no name
  look       Draws the plot of an account
  bar        Takes a plot out of sight, and its owner cannot undo it
  clear      Lets a plot be seen again, or says that what was reported is fine
  sign-out   Closes all the sessions of an account
  delete     Deletes an account for good

  reset-everybody  Puts the progress of all the accounts back to zero, and keeps the accounts

It asks for the name once it has started, and "reset-everybody" for a whole sentence. The log of the server says what was done, and never to whom.`;

const DAY = 86_400_000;
/** How long to wait for the server to notice, and for a copy to finish reading. */
const NOTICE_MS = 3000, PATIENCE_MS = 5000;
/** Everything that is for the person goes here. The standard output only has what `export` writes. */
const say = (text: string) => console.error(text), stop = (why: string): never => { say(why); process.exit(1); };
const day = (at: number) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(at);

function command() { try { const { values, positionals } = parseArgs({ allowPositionals: true, options: { help: { type: 'boolean' } } }); return values.help || !positionals.length ? 'help' : positionals; } catch (e) { return stop(`${(e as Error).message}\n\n${HELP}`); } }
const typed = command(); if (typed === 'help') { console.log(HELP); process.exit(0); }
const [what = '', extra] = typed, COMMANDS = ['find', 'export', 'rename', 'hide', 'reports', 'look', 'bar', 'clear', 'sign-out', 'delete', 'reset-everybody'];
if (!COMMANDS.includes(what)) stop(`There is no "${what}"\n\n${HELP}`);
if (extra) stop('Do not write the name in the command: it would stay in the history of your terminal. Run it without the name and it will ask');
if (what === 'export' && process.stdout.isTTY) stop('This would fill the screen with the data of somebody. Send it to a file: add "> data.json" to the command, and with podman use "exec -i" instead of "exec -it"');

const { dataDir, backupDays } = readConfig(process.env, ''), file = join(dataDir, 'bitlets.sqlite'); if (!existsSync(file)) stop(`There are no accounts in ${dataDir}. Set DATA_DIR to the folder of the server`);
// Opening it with the code of the game would bring it up to date, under a server that may still be running and does not know.
{ const db = new DatabaseSync(file, { readOnly: true }), { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number }; db.close(); if (version !== VERSION) stop('This tool and the database are from different versions. Start the server with the version of the tool, and then come back'); }
const db = openDatabase(dataDir), accounts = new Accounts(db); db.exec('PRAGMA busy_timeout = 5000');

const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
async function ask(question: string): Promise<string> { process.stderr.write(question); const { value, done } = await lines.next(); return done ? stop('\nNothing has been done') : String(value).trim(); }
/** Does it and says so in the log of the server, or neither. The transaction is short, because the matches cannot save anything meanwhile. */
const act = <T>(action: Action, work: () => T): T => transaction(db, () => { const r = work(); leave(db, action, Date.now()); return r; });
/** Waits until nothing is left in -wal, where what was deleted is until it is emptied. The server does it every minute, but only if it was the one who changed something. */
async function empty() { let done = false; for (const end = Date.now() + PATIENCE_MS; !done && Date.now() < end; await pause(200)) { db.exec('PRAGMA wal_checkpoint(PASSIVE)'); done = emptyWal(db); } }
/** Whether the server has noticed. If not, it is stopped. */
async function noticed() { for (const end = Date.now() + NOTICE_MS; Date.now() < end; await pause(100)) if (!isPending(db)) return true; return !isPending(db); }

if (what === 'reports') {
  const all = accounts.reported(); for (const r of all) say(`${r.name}: reported by ${r.people} ${r.people === 1 ? 'person' : 'people'}, ${r.people === 1 ? `on ${day(r.first)}` : `from ${day(r.first)} to ${day(r.last)}`}`);
  say(all.length ? '\nUse "look" to see one, and then "bar" or "clear"' : 'Nobody has reported a plot'); db.close(); process.exit(0);
}

if (what === 'reset-everybody') {
  const all = accounts.howMany(), who = `${all} ${all === 1 ? 'account' : 'accounts'}`, words = `put ${who} back to zero`; if (!all) stop('There are no accounts');
  say(`This puts ${who} back to zero, with no way back:

  Goes   tokens, plots and what is in them, what they bought, inventory, statistics, collection, challenges, errands, leagues, places in the city and what was reported of plots
  Stays  the accounts, their names, passwords, looks and sessions, whether they hide, the security notices and the suggestions

If people are playing, all the matches end and what is in them is lost. Everybody will read in the menu that it has happened. Only a copy of the accounts from before can undo it, so make one now.
${isAlpha() ? 'The terms of this server promise to say so first in the game: NOTICE_EN and NOTICE_ES are for that' : `The terms of this server do not say that this can happen: ${GAME} is not an alpha any more`}.
`);
  if ((await ask(`Type "${words}": `)) !== words) stop('That is not the sentence. Nothing has been done');
  const done = act('reset', () => startEverybodyOver(db, Date.now())); say(`Done. Accounts back to zero: ${done}`);
  say((await noticed()) ? 'The server has ended the matches that there were, and has written in its log what was done' : 'The server is not running. When it starts it will write in its log what was done');
  await empty(); db.close(); process.exit(0);
}

const wanted = await ask('Name of the account: '), found = accounts.find(wanted) ?? stop('No account has that name'), { id, name } = found;
if (!isSame(name, wanted)) say(`It has another name now: ${name}`);
const sessions = `${found.sessions} open ${found.sessions === 1 ? 'session' : 'sessions'}`;
if (what === 'find') say(`${name}: created on ${day(found.created)}, last used on ${day(found.used)}, ${sessions}`);

if (what === 'export') {
  console.log(JSON.stringify(act('exported', () => accounts.exportAll({ account: id })), null, 2));
  say(`This is all there is about ${name}, except what protects the account. It is for its owner and nobody else. Delete the file once you have sent it`);
}

if (what === 'rename') {
  let free = ''; do free = `Bit-${randomInt(1000, 10_000)}`; while (accounts.exists(free));
  const next = (await ask(`New name, or Enter for ${free}: `)) || free, no = transaction(db, () => { const refused = accounts.replaceName(id, next); if (!refused) leave(db, 'renamed', Date.now()); return refused; });
  if (no) stop(`${no === 'bad_name' ? 'Names have 3 to 16 letters, numbers, - or _' : no === 'name_taken' ? 'Somebody has that name, or had it until recently' : 'The account is not there any more'}. Nothing has been done`);
  say(`${name} is now called ${next}. The owner will read it on the next visit, can choose another name then, and can sign in with the one from before until then`);
}

if (what === 'hide') { act('hidden', () => { accounts.setInRanking(id, false); accounts.setInCity(id, false); }); say(`${name} is not in the ranking any more, and nobody else sees its plot. The owner can go back to both`); }
if (what === 'look') {
  const plot = accounts.plotToSee(id); if (!plot) stop(`${name} has no plot yet`); say(`\n${drawn(plot!)}\n`); act('looked at', () => {});
}
if (what === 'bar') { act('barred', () => accounts.bar(id, true)); say(`Nobody else sees the plot of ${name} any more. The owner reads it in the city, and only "clear" undoes it`); }
if (what === 'clear') { act('cleared', () => accounts.bar(id, false)); say(`What was reported of the plot of ${name} is settled, and the others can see it if its owner wants to`); }
if (what === 'sign-out') { act('signed out', () => accounts.closeSessions(id)); say(`${name} had ${sessions}, and now there are none. If they were playing, the match has ended for them, and they lose what they carried`); }

if (what === 'delete') {
  say(`${name}: created on ${day(found.created)}, last used on ${day(found.used)}. There is no way back, not even for you`);
  if (!isSame(await ask('Type the name again to delete it: '), name)) stop('That is not the name. Nothing has been deleted');
  act('deleted', () => accounts.removeAccount(id));
  say(`Deleted. ${backupDays === null ? 'It is still in the copies you have made. BACKUP_DAYS does not say how long you keep them' : backupDays ? `It is still in the copies of the accounts. The last one with it goes on ${day(Date.now() + backupDays * DAY)}, unless new ones are failing. Restoring one does not bring it back` : 'BACKUP_DAYS is 0, so there are no copies with it'}. If you have taken copies somewhere else, they have it too`);
}

if (what !== 'find') say((await noticed()) ? 'The server has written in its log what was done, and not to whom' : 'The server is not running. When it starts it will write in its log what was done, and not to whom');
if (what === 'delete' || what === 'rename') await empty();
db.close(); process.exit(0);
