/** Prints the balance report of the telemetry in DATA_DIR. It works while the server runs. See docs/telemetry.md. */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { parseArgs } from 'node:util';
import { isCurrent } from '../telemetry/schema.ts';
import { toMarkdown } from './markdown.ts';
import { buildReport } from './report.ts';

const HELP = `Answers questions about the balance from the match telemetry in DATA_DIR (./data by default).

  --days <n>      Use the last n days with data. 30 by default
  --version <n>   Report on this version of the balance instead of the latest one
  --json          Print everything as JSON, heat map included`;

const fail = (why: string): never => { console.error(why); process.exit(1); };
const whole = (name: string, v: string | undefined) => { if (v === undefined) return undefined; const n = Number(v); return Number.isInteger(n) && n > 0 ? n : fail(`--${name} needs a whole number above zero, not "${v}"`); };
function options() {
  try { return parseArgs({ options: { days: { type: 'string' }, version: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean' } } }).values; } catch (e) { return fail(`${(e as Error).message}\n\n${HELP}`); }
}

const o = options(); if (o.help) { console.log(HELP); process.exit(0); }
const days = whole('days', o.days) ?? 30, version = whole('version', o.version), file = join(resolve(process.env.DATA_DIR || './data'), 'telemetry.sqlite');
if (!existsSync(file)) fail(`There is no telemetry in ${file}. Set DATA_DIR to the folder of the server`);
const db = new DatabaseSync(file, { readOnly: true });
db.exec('PRAGMA busy_timeout = 5000');
if (!isCurrent(db)) fail('This telemetry is from an earlier version of the game. Start the server once with this one, and it brings it up to date without losing a day');
// Only how many accounts come back, which needs two of their dates. Without that file the rest still comes out.
const kept = join(resolve(process.env.DATA_DIR || './data'), 'bitlets.sqlite'), accounts = existsSync(kept) ? new DatabaseSync(kept, { readOnly: true }) : null; accounts?.exec('PRAGMA busy_timeout = 5000');
const report = buildReport(db, days, version, accounts); db.close(); accounts?.close();
console.log(o.json ? JSON.stringify(report) : toMarkdown(report));
