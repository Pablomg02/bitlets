import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TUNED, recordingOf } from '../src/audio/instruments.ts';
import { type SongName, type Tuned, createSong, songFor } from '../src/audio/song.ts';

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const play = (name: SongName, seed: number, bars: number) => Array.from({ length: bars }, createSong(name, random(seed)));
const tuneOf = (bar: ReturnType<typeof play>[number]) => bar.notes.filter((n) => n.by !== 'bass' && n.pitch).map((n) => n.pitch).join();

for (const name of ['normal', 'christmas'] as const) {
  test(`the ${name} song goes on for an hour without breaking`, () => {
    for (const bar of play(name, 7, 1700)) {
      assert.ok(bar.notes.length > 0 && bar.notes.length < 60, `${bar.notes.length} notes in a bar`);
      for (const n of bar.notes) {
        assert.ok(n.at >= 0 && n.at < bar.seconds && n.length > 0 && n.level > 0 && n.level < 1.5);
        const { speed } = recordingOf(n.by, n.pitch);
        assert.ok(speed > 0.7 && speed < 1.4, `${n.by} ${n.pitch} is out of its range`);
      }
    }
  });
  test(`the ${name} tune comes back, but never the same way`, () => {
    const bars = play(name, 3, 400), sections = bars.map((b) => b.section), rounds = sections.flatMap((s, i) => (s === 'ask' && sections[i - 1] !== 'ask' ? [i] : []));
    assert.ok(rounds.length >= 7);
    const played = rounds.map((i) => bars.slice(i, i + 40).map(tuneOf).join('|'));
    assert.equal(new Set(played).size, played.length);
    assert.notEqual(tuneOf(play(name, 4, 40)[38]), tuneOf(play(name, 5, 40)[38]));
  });
}

test('nothing in the band is asked for a note it has no recording near', () => {
  for (const by of Object.keys(TUNED) as Tuned[]) assert.equal(recordingOf(by, TUNED[by].from).speed, 1);
});

test('it is Christmas from December until the Three Kings', () => {
  assert.equal(songFor(new Date(2026, 10, 30)), 'normal');
  assert.equal(songFor(new Date(2026, 11, 1)), 'christmas');
  assert.equal(songFor(new Date(2027, 0, 6)), 'christmas');
  assert.equal(songFor(new Date(2027, 0, 7)), 'normal');
});
