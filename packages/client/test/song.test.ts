import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bank } from '../src/audio/bank.ts';
import { BAND_KEYS, DRUMS, TUNED, placeOf, playInstrument, rateOf, recordingOf } from '../src/audio/instruments.ts';
import { RELEASE, createMusic } from '../src/audio/music.ts';
import type { Drum, Tuned } from '../src/audio/score.ts';
import { type Season, type SongName, createSong, seasonOf } from '../src/audio/song.ts';
import { Synth } from '../src/audio/synth.ts';

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const play = (name: SongName, season: Season, seed: number, bars: number) => Array.from({ length: bars }, createSong(name, season, random(seed)));
/** How the tune of the menu starts: three notes that climb, and a fourth that hangs over them. A flat, C, E flat, F. */
const TUNE = [68, 72, 75, 77];

for (const name of ['menu', 'match'] as const) for (const season of ['normal', 'christmas'] as const) {
  const bars = play(name, season, 7, 1700), notes = bars.flatMap((b) => b.notes);
  test(`${name}, ${season}: it goes on for an hour, within reach of its instruments`, () => {
    for (const bar of bars) {
      assert.ok(bar.notes.length > 0 && bar.notes.length < 60, `${bar.notes.length} notes in a bar of ${bar.section}`);
      for (const n of bar.notes) {
        assert.ok(n.at >= 0 && n.at < bar.seconds && n.length > 0 && n.level > 0 && n.level < 1.5);
        const { key, speed } = recordingOf(n.by, n.pitch);
        assert.ok(BAND_KEYS.includes(key), `${key} is not recorded`);
        if (n.by in DRUMS) continue;
        const { from, to } = TUNED[n.by as Tuned];
        assert.ok(n.pitch >= from && n.pitch <= to, `${n.by} ${n.pitch} is out of its range`);
        assert.ok(Math.abs(Number(key.split(':')[1]) + 12 * Math.log2(speed) - n.pitch) < 1e-6, `${n.by} ${n.pitch} sounds at another pitch`);
      }
    }
  });
  test(`${name}, ${season}: no two minutes are alike, and only Christmas has sleigh bells and a carol`, () => {
    const spans = Array.from({ length: 28 }, (_, i) => bars.slice(i * 60, i * 60 + 60).map((b) => b.notes.map((n) => `${n.by}${n.pitch}`).join()).join('|'));
    assert.equal(new Set(spans).size, spans.length);
    assert.equal(bars.some((b) => b.section === 'carol'), season === 'christmas');
    assert.equal(notes.some((n) => n.by === 'sleigh'), season === 'christmas');
  });
}

test('the tune of the menu always comes back', () => {
  const bars = play('menu', 'normal', 3, 600), starts = bars.filter((b, i) => (b.section === 'orbit' || b.section === 'return') && bars[i - 1]?.section !== b.section);
  assert.ok(starts.length > 20);
  // Either the piano or the lead has it.
  for (const bar of starts) assert.ok((['keys', 'float'] as const).some((by) => bar.notes.filter((n) => n.by === by).map((n) => n.pitch).join().startsWith(TUNE.join())), bar.section);
});

test('no held note outlasts its recording', () => {
  const seconds = new Map(BAND_KEYS.filter((key) => placeOf(key.split(':')[0] as Tuned | Drum).held).map((key) => [key, playInstrument(new Synth(rateOf(key), 1), key).length / rateOf(key)]));
  for (const name of ['menu', 'match'] as const) for (const bar of play(name, 'christmas', 5, 600)) for (const n of bar.notes) {
    const { key, speed } = recordingOf(n.by, n.pitch), long = seconds.get(key);
    if (long) assert.ok(long / speed >= n.length + RELEASE, `${key} lasts ${(long / speed).toFixed(2)} s and the note of ${bar.section} needs ${(n.length + RELEASE).toFixed(2)} s`);
  }
});

test('no instrument is recorded for nothing', () => {
  const heard = new Set((['menu', 'match'] as const).flatMap((name) => (['normal', 'christmas'] as const).flatMap((season) => play(name, season, 11, 1200).flatMap((b) => b.notes.map((n): Tuned | Drum => n.by)))));
  for (const by of [...Object.keys(TUNED), ...Object.keys(DRUMS)] as (Tuned | Drum)[]) assert.ok(heard.has(by), `nobody plays the ${by}`);
});

test('it is Christmas from December until the Three Kings', () => {
  assert.equal(seasonOf(new Date(2026, 10, 30)), 'normal');
  assert.equal(seasonOf(new Date(2026, 11, 1)), 'christmas');
  assert.equal(seasonOf(new Date(2027, 0, 6)), 'christmas');
  assert.equal(seasonOf(new Date(2027, 0, 7)), 'normal');
});

test('the player leaves no gaps, starts nothing late and stops when told to', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const starts: number[] = [], levels: number[] = [];
  /** When each note is struck and, if it is a held one, when it is let go. The others count only as the instant they are struck. */
  const sounds: { from: number; to: number }[] = [];
  let outs = 0;
  const param = () => ({ value: 0, setTargetAtTime: (v: number) => { levels.push(v); }, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => {
    const sound = { from: 0, to: 0 };
    return {
      gain: param(), pan: param(), playbackRate: param(), connect: (to: unknown) => to, disconnect() { outs++; }, stop(at: number) { sound.to = at - RELEASE; },
      start(at: number) { assert.ok(at >= ctx.currentTime, 'a note starts late'); starts.push(at); sound.from = sound.to = at; sounds.push(sound); },
    };
  };
  const ctx = { currentTime: 0, state: 'running', createGain: node, createStereoPanner: node, createBufferSource: node };
  let unlocked = false, ready = false;
  const bank = { ready: () => ready, get: () => ({}) } as unknown as Bank;
  const music = createMusic(bank, () => (unlocked ? { ctx: ctx as unknown as AudioContext, out: node() as unknown as AudioNode } : null));
  const wait = (seconds: number, every = 0.4) => { for (let s = 0; s < seconds; s += every) { ctx.currentTime += every; t.mock.timers.tick(every * 1000); } };

  music.play('menu', 'normal'); wait(4);
  assert.equal(starts.length, 0, 'it plays before it is unlocked');
  unlocked = true; wait(4);
  assert.equal(starts.length, 0, 'it plays before the band is there');
  ready = true; wait(120);
  sounds.sort((a, b) => a.from - b.from);
  assert.ok(sounds.at(-1)!.from > ctx.currentTime, 'the song runs out');
  // Chance may leave almost two seconds without a new note, but never without one that is held. A chord is let go a moment before the next, and its release covers that.
  let until = sounds[0].from;
  for (const { from, to } of sounds) { assert.ok(from - until < 0.2, `the song falls silent for ${(from - until).toFixed(2)} s`); until = Math.max(until, to); }
  const menu = levels.at(-1)!;
  outs = 0; levels.length = 0; music.play('match', 'normal'); wait(2);
  // The new level, and then the song of the menu fading out.
  assert.ok(levels[0] > 0 && levels[0] < menu / 2, 'the fight is not in front of the song');
  assert.equal(levels[1], 0);
  assert.equal(outs, 1, 'the song of the menu goes on in the match');

  music.setVolume(0); starts.length = 0; wait(20);
  assert.equal(starts.length, 0, 'it works while it is turned off');
  music.setVolume(1); wait(20);
  assert.ok(starts.length > 50);
  music.play('off', 'normal'); starts.length = 0; wait(20);
  assert.equal(starts.length, 0, 'it goes on after being stopped');
});
