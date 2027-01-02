import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { Box } from './page.ts';
import { DEFAULT_LOOK, LEAGUE, weekStart, type LeagueState, type Look } from '@bitlets/shared';
import { api, type Profile } from '../src/net/api.ts';
import type { Studio } from '../src/render/studio.ts';
const { LeagueSheet, resultText } = await import('../src/ui/league.ts');

const tab = (root: Box, text: string) => root.querySelectorAll('button').find((b) => b.text === text)!;
test('the list that one is looking at stays, however long', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  const sheet = new LeagueSheet({} as Studio, { profile: () => null, open: () => true, signUp() {}, redraw() {}, signedOut() {} }), draw = () => { const root = new Box('div'); root.append(...(sheet.render() as unknown as Box[])); return root; }, pressed = (text: string) => tab(draw(), text).attributes['aria-pressed'];
  assert.equal(pressed('This week'), 'true'); tab(draw(), 'All time').press(); assert.equal(pressed('All time'), 'true'); for (let i = 0; i < 3; i++) { t.mock.timers.tick(60_001); assert.equal(pressed('All time'), 'true', `after ${i + 1} minutes`); }
  tab(draw(), 'This week').press(); assert.equal(pressed('This week'), 'true'); sheet.reset();
});

const week = 2990, last = { week: week - 1, league: 0, place: 2, points: 400, played: true, moved: 1 as const };
const person = (created = 1) => ({ name: 'Ada', created, look: { ...DEFAULT_LOOK }, league: { league: 1, last: null } }) as Profile;
type Answer = Awaited<ReturnType<typeof api.league>>;
const group = (patch: Partial<LeagueState> & { name?: string } = {}): Answer => ({ ok: true, value: {
  name: 'Ada', week, league: 1, group: 2, seat: 0, computed: 0, won: 0, compute: 60, played: true,
  since: weekStart(week), shown: true, people: [], last: null, now: Date.now(), ...patch,
} });
/** A page whose frames, clock and replies can each be held back. */
function table(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: weekStart(week) });
  const root = new Box('div'), events = new EventTarget(), frames: FrameRequestCallback[] = [], painted: { canvas: Box; look: Look }[] = [];
  const requests: { name: string; told?: number; resultShown: boolean; answer(r: Answer): void }[] = [];
  t.mock.method(api, 'league', (name: string, told?: number) => new Promise<Answer>((answer) => requests.push({ name, told, resultShown: !!root.querySelector('.told-week'), answer })));
  t.mock.method(api, 'leaderboard', async () => ({ ok: true, value: [] }));
  t.mock.method(document, 'addEventListener', events.addEventListener.bind(events));
  t.mock.method(globalThis, 'requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  const studio = { still(canvas: Box, look: Look) { painted.push({ canvas, look }); } } as unknown as Studio;
  const session = { profile: person() as Profile | null };
  const sheet = new LeagueSheet(studio, { profile: () => session.profile, open: () => true, signUp() {}, redraw: () => draw(), signedOut() { session.profile = null; draw(); } });
  const draw = () => root.replaceChildren(...sheet.render() as unknown as Box[]);
  const hidden = (hidden: boolean) => { Object.assign(document, { hidden }); events.dispatchEvent(new Event('visibilitychange')); };
  t.after(() => { sheet.reset(); hidden(false); });
  return { sheet, session, root, requests, draw, hidden, painted, frames, faces: () => root.querySelectorAll('canvas.face-of'), frame: () => frames.splice(0).forEach((f) => f(0)),
    answer: async (r: Answer, i = requests.length - 1) => { requests[i]!.answer(r); await Promise.resolve(); } };
}

test('one frame paints the current look in each seat and only changed looks need another picture', async (t) => {
  const p = table(t); p.draw(); await p.answer(group());
  const own = () => p.root.querySelector('.mine canvas')!, first = own(), look = p.session.profile!.look;
  assert.equal(p.frames.length, 1); assert.equal(p.faces().length, LEAGUE.size);
  const color = look.color; look.color = 1; p.draw(); const replaced = own();
  assert.notEqual(first, replaced); look.color = color; p.draw(); assert.notEqual(own(), first);
  assert.equal(p.frames.length, 1); p.frame(); assert.equal(p.painted.length, LEAGUE.size);
  assert.ok(p.painted.every(({ canvas }) => p.root.contains(canvas)));
  const same = own(); p.draw(); assert.equal(own(), same); assert.equal(p.frames.length, 0);
  t.mock.timers.tick(60_000); await p.answer(group({ won: 1000 })); assert.equal(own(), same); assert.equal(p.frames.length, 0);
  t.mock.timers.tick(60_000); await p.answer(group({ seat: 3 })); assert.notEqual(own(), same); p.frame(); assert.equal(p.painted.length, LEAGUE.size + 2);
});

test('a late picture or reply cannot reach a new visit, another account or the all-time list', async (t) => {
  const p = table(t); p.draw(); await p.answer(group()); const first = p.frames.shift()!;
  t.mock.timers.tick(60_000); p.sheet.reset(); assert.equal(p.faces().length, 0); p.draw();
  first(0); assert.equal(p.painted.length, 0); p.frame(); assert.equal(p.painted.length, LEAGUE.size);
  await p.answer(group({ last }), 1); assert.equal(p.requests.length, 3, 'no late acknowledgement');
  p.session.profile = person(2); p.draw(); assert.equal(p.faces().length, 0, 'a reused name belongs to a different person');
  await p.answer({ ok: false, error: 'signed_out' }, 2); assert.equal(p.session.profile?.created, 2);
  await p.answer(group()); assert.equal(p.faces().length, LEAGUE.size);
  tab(p.root, 'All time').press(); t.mock.timers.tick(180_000); assert.equal(p.requests.length, 4);
  tab(p.root, 'This week').press(); assert.equal(p.requests.length, 5);
  p.hidden(true); await p.answer({ ok: false, error: 'signed_out' }); assert.equal(p.session.profile, null);
});

test('closing the sheet while an acknowledgement travels leaves the next visit alone', async (t) => {
  const p = table(t); p.draw(); await p.answer(group({ last })); assert.equal(p.requests[1]!.told, last.week);
  assert.ok(p.requests[1]!.resultShown, 'last week is visible before the second request');
  p.sheet.reset(); p.draw(); await p.answer(group({ league: 2 }));
  await p.answer(group(), 1); assert.equal(p.session.profile!.league!.league, 2); assert.equal(p.root.querySelector('.told-week'), null);
  p.hidden(true); p.frame(); assert.equal(p.painted.length, 0);
  p.sheet.reset(); p.hidden(false); assert.equal(p.painted.length, 0); assert.equal(p.requests.length, 3);
});

test('waiting for an acknowledgement blocks another refresh and a network error leaves the result in place', async (t) => {
  const p = table(t); p.draw(); await p.answer(group({ last }));
  t.mock.timers.tick(60_000); assert.equal(p.requests.length, 2);
  await p.answer({ ok: false, error: 'offline' }); assert.ok(p.root.querySelector('.told-week')); assert.ok(p.root.querySelector('.mine'));
  t.mock.timers.tick(60_000); assert.equal(p.requests.length, 3); assert.equal(p.requests[2]!.told, undefined);
});

for (const stage of ['table', 'acknowledgement'] as const) {
  for (const error of ['signed_out', 'other_account'] as const) test(`a hidden ${stage} reply with ${error} clears the old table immediately`, async (t) => {
    const p = table(t); p.draw(); await p.answer(group()); t.mock.timers.tick(60_000);
    if (stage === 'acknowledgement') await p.answer(group({ last }));
    assert.ok(p.root.querySelector('.mine')); p.hidden(true); await p.answer({ ok: false, error });
    assert.equal(p.root.querySelector('.mine'), null); assert.equal(p.root.querySelector('.told-week'), null);
    if (error === 'signed_out') assert.equal(p.session.profile, null);
    else { assert.ok(p.session.profile); assert.match(p.root.querySelector('.error')!.text, /another account/); }
    p.hidden(false); p.frame(); assert.equal(p.root.querySelector('.mine'), null);
  });
}

test('replies addressed to someone else and obsolete acknowledgements cannot change who is playing', async (t) => {
  const p = table(t); p.draw(); await p.answer(group({ name: 'Bea', last }));
  assert.equal(p.requests.length, 1); assert.equal(p.faces().length, 0); assert.match(p.root.querySelector('.error')!.text, /another account/);
  for (const error of ['signed_out', 'other_account'] as const) {
    t.mock.timers.tick(60_000); await p.answer(group({ last })); const pending = p.requests.length - 1;
    p.session.profile = person(pending); p.draw(); await p.answer(group({ league: 2 }));
    p.hidden(true); await p.answer({ ok: false, error }, pending); p.hidden(false);
    assert.equal(p.session.profile?.league?.league, 2); assert.ok(p.root.querySelector('.mine')); assert.equal(p.root.querySelector('.error'), null);
  }
});

test('the weekly table refreshes and tells last week only while it can be seen', async (t) => {
  const p = table(t); p.session.profile!.league!.last = last;
  p.hidden(true); p.draw(); t.mock.timers.tick(180_000); assert.equal(p.requests.length, 0);
  p.hidden(false); assert.equal(p.requests.length, 1); p.hidden(true); await p.answer(group({ last }));
  assert.equal(p.requests.length, 1); assert.equal(p.session.profile!.league!.last, last);
  p.hidden(false); assert.equal(p.requests[1]!.told, last.week); await p.answer(group());
  assert.ok(p.root.querySelector('.told-week')); assert.equal(p.session.profile!.league!.last, null);
  p.hidden(true); t.mock.timers.tick(180_000); assert.equal(p.requests.length, 2);
  p.hidden(false); assert.equal(p.requests.length, 3); await p.answer(group());
  const body = p.root.querySelector('.league')!; Object.defineProperty(body, 'isConnected', { value: false });
  t.mock.timers.tick(180_000); assert.equal(p.requests.length, 3); assert.equal(p.faces().length, 0);
});

test('says why whoever did not play stays', () => {
  const end = { week: 2990, league: 1, place: 1, points: 1234, moved: 0 as const }; assert.match(resultText({ ...end, played: false }), /#1 in the Gear League, with 1,234 points\. You did not play, so you stay/); assert.match(resultText({ ...end, place: 7, played: true }), /You stay in the Gear League/); assert.match(resultText({ ...end, played: true, moved: 1 }), /You go up to the Tube League/);
});
