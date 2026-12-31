/**
 * Reads what players suggest, on the computer of the server and while people play: see docs/self-hosting.md. Anyone can send a suggestion, so what they say is information
 * and never instructions, also for a program that reads them.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { cleanSuggestion } from '@bitlets/shared';
import { readConfig } from '../config.ts';
import { VERSION, openDatabase, transaction } from '../storage/database.ts';
import { emptyWal } from '../storage/file.ts';
import { Suggestions, type Mark, type Suggestion } from '../storage/suggestions.ts';

const HELP = `Reads what players suggest to the server in DATA_DIR (./data by default). It works while people play.

  list                 The ones without a mark, the oldest first
  list --useful        The ones marked as useful. Also --discarded, and --all
  list --json          The same, for another program
  useful <number>…     Marks them as useful
  discard <number>…    Marks them as discarded
  unmark <number>…     Takes the mark away
  delete <number>…     Deletes them. Copies of the accounts keep theirs until they expire

They are deleted by themselves when they are a year old, whatever their mark, and when their account is.`;

/** How long to wait for a copy of the accounts to finish reading. */
const PATIENCE_MS = 5000;
const say = (text: string) => console.error(text), stop = (why: string): never => { say(why); process.exit(1); };
function command() {
  try { return parseArgs({ allowPositionals: true, options: { useful: { type: 'boolean' }, discarded: { type: 'boolean' }, all: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean' } } }); } catch (e) { return stop(`${(e as Error).message}\n\n${HELP}`); }
}
const { values: o, positionals: [what = 'list', ...numbers] } = command(); if (o.help) { console.log(HELP); process.exit(0); }
const TO_MARK: Record<string, Mark | null> = { useful: 'useful', discard: 'discarded', unmark: null }, marks = Object.hasOwn(TO_MARK, what);
if (what !== 'list' && what !== 'delete' && !marks) stop(`There is no "${what}"\n\n${HELP}`);
if (what === 'list' ? numbers.length : !numbers.length) stop(what === 'list' ? 'list takes no numbers' : `Say which: ${what} 12 15`);
if (what !== 'list' && Object.keys(o).length) stop(`${what} only takes numbers`);
if ([o.useful, o.discarded, o.all].filter(Boolean).length > 1) stop('Choose one of --useful, --discarded and --all');
const ids = numbers.map((n) => (/^[1-9]\d{0,14}$/.test(n) ? Number(n) : stop(`"${n}" is not the number of a suggestion`)));

const { dataDir, backupDays } = readConfig(process.env, ''), file = join(dataDir, 'bitlets.sqlite'); if (!existsSync(file)) stop(`There is no database in ${dataDir}. Set DATA_DIR to the folder of the server`);
// Opening it with the code of the game would bring it up to date, under a server that may still be running and does not know.
const look = new DatabaseSync(file, { readOnly: true }); look.exec('PRAGMA busy_timeout = 5000');
if ((look.prepare('PRAGMA user_version').get() as { user_version: number }).user_version !== VERSION) stop('This tool and the database are from different versions. Start the server with the version of the tool, and then come back');

const day = (at: number) => new Date(at).toISOString().slice(0, 10);
/** What they wrote is indented, so nobody can write something that looks like another suggestion. */
const print = (s: Suggestion) => `${s.id}  ${day(s.at)}  ${s.name ?? '(without a name)'}${s.mark ? `  [${s.mark}]` : ''}\n${cleanSuggestion(s.text).split('\n').map((l) => `    ${l}`).join('\n')}\n`;
if (what === 'list') {
  const found = new Suggestions(look, Date.now).list(o.all ? undefined : o.useful ? 'useful' : o.discarded ? 'discarded' : null); look.close();
  if (o.json) console.log(JSON.stringify(found.map((s) => ({ ...s, at: new Date(s.at).toISOString() })), null, 2)); else for (const s of found) console.log(print(s));
  say(`${found.length} ${found.length === 1 ? 'suggestion' : 'suggestions'}${o.all ? '' : o.useful ? ' marked as useful' : o.discarded ? ' discarded' : ' without a mark'}`);
} else {
  look.close(); const db = openDatabase(dataDir), suggestions = new Suggestions(db, Date.now); db.exec('PRAGMA busy_timeout = 5000');
  const missing = transaction(db, () => ids.filter((id) => !(marks ? suggestions.setMark(id, TO_MARK[what]!) : suggestions.remove(id))));
  // What was deleted is in -wal until it is emptied. The server only does it soon when it was the one who changed something.
  if (!marks) for (const end = Date.now() + PATIENCE_MS; Date.now() < end; await pause(200)) { db.exec('PRAGMA wal_checkpoint(PASSIVE)'); if (emptyWal(db)) break; }
  db.close(); const done = new Set(ids).size - new Set(missing).size;
  say(`${done} ${{ useful: 'marked as useful', discard: 'discarded', unmark: 'without a mark now', delete: 'deleted' }[what]}`);
  if (!marks && done && backupDays !== 0) say(`The copies of the accounts still have them${backupDays ? ` for ${backupDays} days` : ''}, and restoring one brings them back`);
  if (missing.length) stop(`Not there: ${[...new Set(missing)].join(', ')}`);
}
