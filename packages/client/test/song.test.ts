import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Bank } from '../src/audio/bank.ts';
import { BAND_KEYS, DRUMS, TUNED, recordingOf } from '../src/audio/instruments.ts';
import { createMusic } from '../src/audio/music.ts';
import { type SongName, type Tuned, createSong, songFor } from '../src/audio/song.ts';

const SONGS = ['normal', 'christmas'] as const;
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const play = (name: SongName, seed: number, bars: number) => Array.from({ length: bars }, createSong(name, random(seed)));
/** The white keys, plus the F sharp of D7 and the A flat of F minor. */
const IN_KEY = [0, 2, 4, 5, 6, 7, 8, 9, 11];
/** The first bar of the tune: E G E D C. */
const TUNE = [76, 79, 76, 74, 72];

for (const name of SONGS) {
  test(`the ${name} song goes on for an hour, in tune and within reach of its instruments`, () => {
    for (const bar of play(name, 7, 1700)) {
      assert.ok(bar.notes.length > 0 && bar.notes.length < 60, `${bar.notes.length} notes in a bar`);
      for (const n of bar.notes) {
        assert.ok(n.at >= 0 && n.at < bar.seconds && n.length > 0 && n.level > 0 && n.level < 1.5);
        if (n.by in DRUMS) continue;
        const { from, to } = TUNED[n.by as Tuned], { key, speed } = recordingOf(n.by, n.pitch), semitone = (((n.pitch - bar.key) % 12) + 12) % 12;
        assert.ok(IN_KEY.includes(semitone), `${n.by} plays ${semitone} semitones above the key in ${bar.section}`);
        assert.ok(n.pitch >= from && n.pitch <= to, `${n.by} ${n.pitch} is out of its range`);
        assert.ok(BAND_KEYS.includes(key));
        assert.ok(Math.abs(Number(key.split(':')[1]) + 12 * Math.log2(speed) - n.pitch) < 1e-6, `${n.by} ${n.pitch} sounds at another pitch`);
      }
    }
  });
  test(`the ${name} tune comes back in several keys, and no round is like another`, () => {
    const bars = play(name, 3, 400), rounds = bars.flatMap((b, i) => (b.section === 'ask' && bars[i - 1]?.section !== 'ask' ? [i] : []));
    assert.ok(rounds.length >= 7);
    for (const i of rounds) assert.deepEqual(bars[i].notes.slice(0, 5).map((n) => n.pitch - bars[i].key - (n.by === 'bells' ? 12 : 0)), TUNE);
    assert.ok(new Set(rounds.map((i) => bars[i].key)).size > 2);
    const played = rounds.slice(0, -1).map((i, r) => bars.slice(i, rounds[r + 1]).map((b) => b.notes.map((n) => `${n.by}${n.pitch}`).join()).join('|'));
    assert.equal(new Set(played).size, played.length);
  });
}

test('it is Christmas from December until the Three Kings', () => {
  assert.equal(songFor(new Date(2026, 10, 30)), 'normal');
  assert.equal(songFor(new Date(2026, 11, 1)), 'christmas');
  assert.equal(songFor(new Date(2027, 0, 6)), 'christmas');
  assert.equal(songFor(new Date(2027, 0, 7)), 'normal');
});

test('the player leaves no gaps, starts nothing late and stops when told to', (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const starts: number[] = [], levels: number[] = [];
  const param = () => ({ value: 0, setTargetAtTime: (v: number) => { levels.push(v); }, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ gain: param(), pan: param(), playbackRate: param(), connect: (to: unknown) => to, disconnect() {}, stop() {}, start(at: number) { assert.ok(at >= ctx.currentTime, 'a note starts late'); starts.push(at); } });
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
  const sorted = [...starts].sort((a, b) => a - b);
  assert.ok(sorted.at(-1)! > ctx.currentTime && sorted.every((at, i) => i === 0 || at - sorted[i - 1] < 1.2), 'there is a hole in the song');
  music.play('match', 'normal'); assert.ok(levels.at(-1)! > 0 && levels.at(-1)! < 0.5);

  music.setVolume(0); starts.length = 0; wait(20);
  assert.equal(starts.length, 0, 'it works while it is turned off');
  music.setVolume(1); wait(20);
  assert.ok(starts.length > 50);
  music.play('off', 'normal'); starts.length = 0; wait(20);
  assert.equal(starts.length, 0, 'it goes on after being stopped');
});
