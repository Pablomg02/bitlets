/**
 * The songs, as notes. Each is written down in sections and arranged bar by bar as it plays, so it never ends: the order, the riffs and
 * the faults are dealt again every round. No Web Audio in here: it also runs in Node.
 */
/** `corrupt` is for the menu and `hunted` for matches. */
export type SongName = 'corrupt' | 'hunted';
export type Season = 'normal' | 'christmas';
export type Drum = 'heart' | 'kick' | 'snare' | 'anvil' | 'clack' | 'tick' | 'scrape' | 'breath' | 'chain' | 'chains';
export type Tuned = 'piano' | 'box' | 'bow' | 'voice' | 'growl' | 'toll' | 'drone';
export interface Note {
  /** Seconds from the start of the bar. */
  at: number;
  by: Tuned | Drum;
  /** MIDI note, with decimals when it is out of tune; 0 for drums as they come. */
  pitch: number;
  level: number;
  /** Seconds. Only for the instruments that hold their notes: the others ring and fade by themselves. */
  length: number;
}
export interface Bar { seconds: number; notes: Note[]; section: string }

/** December, and until the Three Kings have been. */
export const seasonOf = (date: Date): Season => (date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6) ? 'christmas' : 'normal');

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n: string) => LETTERS[n[0]] + (n[1] === 'b' ? -1 : n[1] === '#' ? 1 : 0) + 12 * (Number(n.at(-1)) + 1);
interface Sung { step: number; pitch: number; steps: number }
/** Eight quavers, or seven. A dot lets the last note ring. */
const read = (melody: string): Sung[] => {
  const out: Sung[] = [];
  melody.split(' ').forEach((word, step) => { if (word === '.') { if (out.length) out.at(-1)!.steps++; } else if (word) out.push({ step, pitch: midi(word), steps: 1 }); });
  return out;
};
/** Jingle Bells (James Pierpont, 1857, public domain) with the third and the second pulled down, and at the end the fifth. */
const JINGLE = ['Eb5 . Eb5 . Eb5 . . .', 'Eb5 . Eb5 . Eb5 . . .', 'Eb5 . G5 . C5 . . Db5', 'Eb5 . . . . . . .', 'F5 . F5 . F5 . . F5', 'F5 . Eb5 . Eb5 . . Eb5', 'Eb5 . Db5 . Db5 . Eb5 .', 'Db5 . . . Gb5 . . .'];

function tools(rnd: () => number) {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];
  /** Deals the middle sections again each round. */
  const dealer = (first: string[], rounds: string[][], lengths: Record<string, number>) => {
    let round = first, place = 0, bar = -1;
    return () => {
      if (++bar >= lengths[round[place]]) { bar = 0; if (++place >= round.length) { place = 0; round = pick(rounds); } }
      return { section: round[place], bar, last: bar === lengths[round[place]] - 1 };
    };
  };
  /** People are never exactly on time, nor hit twice as hard; whatever plays this is not much better. */
  const page = (beatStep: number) => {
    const notes: Note[] = [];
    return { notes, add: (by: Note['by'], step: number, pitch = 0, level = 1, steps = 1) => { notes.push({ at: Math.max(0, step * beatStep + (rnd() - 0.5) * 0.012), by, pitch, level: level * (0.88 + rnd() * 0.24), length: steps * beatStep }); } };
  };
  return { pick, dealer, page };
}

/** Somebody has seen you. Seven quavers in a bar, so that it always seems to arrive too soon. In E, with its worst neighbours. */
function hunted(xmas: boolean, rnd: () => number): () => Bar {
  const STEP = 60 / 100 / 2, { pick, dealer, page } = tools(rnd);
  const rounds = [['chase', 'howl', 'hide', 'chase'], ['stalk', 'chase', 'howl', 'hide'], ['chase', 'hide', 'howl', 'howl']].map((r) => (xmas ? [...r, 'carol'] : r));
  const next = dealer(['stalk', 'chase', 'howl', ...(xmas ? ['carol'] : []), 'hide', 'chase'], rounds, { stalk: 6, chase: 8, howl: 8, hide: 4, carol: 8 });
  const RIFFS = [[0, 0, 1, 0, 6, 5, 1], [0, 0, 1, 0, 6, 7, 6], [0, 0, 3, 0, 1, 0, -1]], HOWL = ['B4 . . . . Bb4 .', '. . . . G4 . .', 'F4 . . . E4 . .', '. . . . . . .', 'B4 . . . . C5 .', '. . . . Bb4 . .', 'G#4 . . . F4 . .', 'E4 . . . . . .'];
  let riff = RIFFS[0], up = 0;
  return () => {
    const { section, bar, last } = next(), { notes, add } = page(STEP);
    if (bar === 0) { riff = pick(RIFFS); up = section === 'howl' ? pick([0, 1, 3]) : 0; }
    const running = section === 'chase' || section === 'howl', turn = bar % 4 === 3 ? RIFFS[1] : riff;
    if (section !== 'hide') turn.forEach((n, step) => { add('growl', step, 40 + n + up, (step === 0 || step === 4 ? 1 : 0.7) * (running ? 1 : 0.6)); if (running && (step === 0 || step === 4)) add('growl', step, 28 + n + up, 0.7); });
    if (section === 'stalk') { add('heart', 0, 0, 0.9); add('heart', 4, 0, 0.6); if (bar > 1) for (const step of [2, 3, 5, 6]) add('tick', step, 0, 0.7); if (bar % 3 === 2) add('scrape', 1, 0, 0.8); }
    if (running || section === 'carol') {
      add('kick', 0, 0, 1); add('kick', 3, 0, 0.75); if (rnd() < 0.4) add('kick', 6.5, 0, 0.6);
      add('snare', 4, 0, 1); if (last) for (const step of [5, 5.5, 6, 6.5]) add('snare', step, 0, 0.35 + step / 14);
      for (let step = 0; step < 7; step++) add('tick', step, 0, step % 2 ? 0.55 : 0.9);
      if (bar % 2) add('anvil', pick([2, 6]), 0, 0.75);
      if (bar % 4 === 0) add('clack', 5.5, 0, 0.8);
    }
    if (section === 'chase' && bar % 2 === 0) for (const n of [64, 65, 70]) { add('bow', 0, n, 0.75, 1.2); if (bar % 4 === 2) add('bow', 4, n + 1, 0.75, 1.2); add('piano', 0, n - 12, 0.4); }
    if (section === 'howl') {
      for (const { step, pitch, steps } of read(HOWL[bar])) { add('voice', step, pitch + up, 1, steps + 3); add('bow', step, pitch + up + 11, 0.5, steps + 3); }
      if (bar % 4 === 0) add('drone', 0, 40 + up, 0.8);
    }
    if (section === 'hide') {
      if (bar % 4 === 0) { add('drone', 0, 40, 0.95); add('drone', 0, 29, 0.6); add('anvil', 0, 60, 0.9); }
      for (const step of [0, 3.5]) { add('heart', step, 0, 0.95); add('heart', step + 0.9, 66, 0.55); }
      if (bar === 1) add('breath', 0, 0, 1);
      if (bar === 2) add('scrape', 0, 70, 1);
      if (bar % 2) { add('piano', 2, 76, 0.4); add('piano', 2.05, 77, 0.4); }
    }
    // The carol has eight steps and the bar seven: it limps.
    if (section === 'carol') for (const { step, pitch } of read(JINGLE[bar])) { const at = Math.min(step, 6.5); add('box', at, pitch + 4 + (rnd() < 0.15 ? -0.5 : 0), 0.85); add('voice', at, pitch + 4 - 12, 0.6, 1); }
    if (xmas) { for (const step of section === 'hide' ? [0] : [0, 2, 4, 6]) add('chain', step, 0, step ? 0.6 : 1); if (bar === 0) { add('toll', 0, 52, 0.9); add('chains', 4, 0, 0.7); } }
    return { seconds: STEP * 7, notes, section };
  };
}

/**
 * It was a cheerful tune until something got to it: the bright notes are pulled down, and it sticks, skips and runs out. It still asks its
 * question in the rhythm of a machine starting up: long, short-short, long, short.
 */
function corrupt(xmas: boolean, rnd: () => number): () => Bar {
  const STEP = 60 / 82 / 2, { pick, dealer, page } = tools(rnd);
  const TUNE = ['Eb5 . G5 Eb5 . Db5 C5 .', 'B4 . Db5 B4 . . G4 .', 'Ab4 . C5 Ab4 . C5 Eb5 .', 'Db5 . C5 Ab4 . . . .', 'Eb5 . G5 Eb5 . Db5 C5 .', 'C5 . Eb5 C5 . . Ab4 .'];
  const LIFT = ['Ab5 . . G5 . . Eb5 .', 'G5 . . F5 . . Db5 .', 'Eb5 . . Db5 . . B4 .', 'C5 . Db5 . Eb5 . . .', 'Ab5 . . G5 . . F5 .', 'Gb5 . . F5 . . Db5 .', 'Eb5 . C5 Db5 . Eb5 G5 .', 'Ab5 . . G5 . . Gb5 .'];
  const LINES: Record<string, string[]> = { wind: [TUNE[0], ''], ask: [...TUNE, 'F4 Ab4 C5 F5 . Eb5 Db5 .', 'Db5 . . B4 . G4 . .'], answer: [...TUNE, 'F5 . Eb5 Db5 . B4 Db5 .', 'C5 . . Gb4 C5 . . .'], lift: LIFT, stuck: ['', '', '', ''], carol: JINGLE };
  /** The bass goes where it should not: semitones around the home note, and the tritone. */
  const BASS: Record<string, number[]> = { ask: [36, 35, 41, 37, 36, 44, 37, 43], answer: [36, 35, 41, 37, 36, 32, 37, 36], lift: [41, 43, 35, 36, 37, 42, 36, 37], carol: [36, 36, 36, 32, 41, 36, 42, 43] };
  const CLASH = [[60, 61], [59, 60], [56, 60], [56, 61], [60, 66], [56, 63], [61, 65], [59, 65]];
  const rounds = [['ask', 'lift', 'stuck', 'answer'], ['ask', 'answer', 'stuck', 'lift'], ['answer', 'lift', 'answer', 'stuck']].map((r) => (xmas ? [...r, 'carol'] : r));
  const next = dealer(['wind', 'ask', ...(xmas ? ['carol'] : []), 'lift', 'stuck', 'answer'], rounds, { wind: 2, ask: 8, answer: 8, lift: 8, stuck: 4, carol: 8 });
  return () => {
    const { section, bar, last } = next(), { notes, add } = page(STEP), working = section !== 'wind' && section !== 'stuck';
    let slow = 1;
    for (const { step, pitch, steps } of read(LINES[section][bar])) {
      const fault = working && step > 0 ? rnd() : 1, sour = fault < 0.1 ? -0.45 : 0;
      if (fault > 0.94 && fault < 1) continue;
      if (section === 'lift') { add('voice', step, pitch - 12 + sour, 1, steps); add('box', step, pitch + 12, 0.3); add('bow', step, pitch - 1, 0.22, steps); }
      else { add('box', step, pitch + sour, step % 4 === 0 ? 1 : 0.85); if (section === 'answer' || section === 'carol') add('piano', step, pitch - 12, 0.42); }
      // A tooth that catches.
      if (fault >= 0.1 && fault < 0.19) for (let i = 1; i < 4; i++) add('box', step + i * 0.25, pitch + sour, 0.7 - i * 0.12);
    }
    if (section === 'wind') { for (let i = 0; i < 7; i++) if (bar) add('clack', i * 0.75, 64 + i, 0.6); if (!bar) add('drone', 0, 36, 0.8); }
    if (section === 'stuck') {
      // It repeats the first three notes, lower and slower each time, until the spring gives out.
      if (bar < 3) { const every = [0.5, 0.8, 1.3][bar]; for (let i = 0; i * every < 7.5; i++) add('box', i * every, [75, 79, 75][i % 3] - bar * 1.5 - i * 0.1, 0.9 - i * 0.035); slow = 1 + bar * 0.08; }
      else { add('scrape', 0, 0, 1); add('piano', 4, 36, 1); add('piano', 4, 37, 0.8); }
      if (bar === 0) add('drone', 0, 37, 1);
      add('heart', 0, 0, 0.8); add('heart', 0.7, 66, 0.5);
    }
    if (working) {
      const root = BASS[section][bar], high = root < 36 ? root + 12 : root;
      add('growl', 0, high, 0.6); add('piano', 0, root, 0.65); add('growl', 3, high + 6, 0.35); add('growl', 6, high, 0.45);
      for (const [i, n] of CLASH[bar].entries()) add('bow', i * 0.4, n, section === 'ask' ? 0.32 : 0.45, 7);
      if (bar % 4 === 0) add('drone', 0, 36, 0.6);
      // A machine that still works, more or less.
      add('kick', 0, 0, 0.8); add('kick', rnd() < 0.3 ? 5 : 4, 0, 0.55);
      add('clack', 2, 0, 1); add('clack', 6, 0, 1); if (rnd() < 0.35) add('clack', 6.75, 76, 0.5);
      for (let step = 0; step < 8; step++) if (rnd() < 0.85) add('tick', step, 0, step % 2 ? 0.9 : 0.55);
      if (section === 'lift' && bar % 2) add('snare', 6, 0, 0.6);
      if (last) add('anvil', 6, 0, 0.7);
    }
    if (xmas) { for (const step of working ? [0, 2, 4, 6] : [0]) add('chain', step, 0, step % 4 ? 0.6 : 0.9); if (bar === 0 && section !== 'stuck') add('toll', 0, 48, 0.8); if (last) add('chains', 4, 0, 0.7); }
    return { seconds: STEP * 8 * slow, notes, section };
  };
}

export const createSong = (name: SongName, season: Season, rnd: () => number = Math.random): (() => Bar) => (name === 'corrupt' ? corrupt : hunted)(season === 'christmas', rnd);
