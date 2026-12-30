/**
 * The song, as notes. It is written down in sections and arranged bar by bar as it plays, so it never ends: the tune always comes back,
 * but the key, the instruments, the answers and the solos change. No Web Audio in here: it also runs in Node.
 */
export type SongName = 'normal' | 'christmas';
export type Drum = 'cork' | 'tock' | 'tick' | 'snap' | 'shaker' | 'sleigh' | 'jingles' | 'hoof';
export type Tuned = 'kalimba' | 'marimba' | 'ocarina' | 'bells' | 'chime' | 'bass';
export interface Note {
  /** Seconds from the start of the bar. */
  at: number;
  by: Tuned | Drum;
  /** MIDI note; 0 for drums. */
  pitch: number;
  level: number;
  /** Seconds. Only the ocarina holds its notes: the others ring and fade by themselves. */
  length: number;
}
/** `key` is in semitones from C. */
export interface Bar { seconds: number; notes: Note[]; section: SectionName; key: number }

/** December, and until the Three Kings have been. */
export const songFor = (date: Date): SongName => (date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6) ? 'christmas' : 'normal');

const FEEL = { normal: { bpm: 108, swing: 0.56 }, christmas: { bpm: 116, swing: 0.62 } } as const;

/** Root and notes above it, in semitones from C. */
const CHORDS = {
  C: [0, 4, 7, 9], Cmaj7: [0, 4, 7, 11], Dm7: [2, 5, 9, 12], D7: [2, 6, 9, 12], Em7: [4, 7, 11, 14], F: [5, 9, 12, 16], F6: [5, 9, 12, 14], Fm6: [5, 8, 12, 14], G7: [7, 11, 14, 17], Gsus: [7, 12, 14, 17], Am7: [9, 12, 16, 19],
} as const;
type Chord = keyof typeof CHORDS;
/** A bar holds one chord or two halves, and eight quavers of melody. A dot lets the last note ring. */
type Written = readonly [chords: string, melody: string];

/**
 * The tune asks a question in the rhythm of a machine starting up (long, short-short, long, short), repeats it lower, and climbs.
 * The F minor is its bit of sadness: there is not enough compute for everyone.
 */
const TUNE = [
  ['C', 'E5 . G5 E5 . D5 C5 .'], ['Em7', 'B4 . D5 B4 . . G4 .'], ['F', 'A4 . C5 A4 . C5 E5 .'], ['Fm6', 'D5 . C5 Ab4 . . . .'],
  ['C', 'E5 . G5 E5 . D5 C5 .'], ['Am7', 'C5 . E5 C5 . . A4 .'],
] as const satisfies Written[];
const OPEN = [['Dm7', 'F4 A4 C5 F5 . E5 D5 .'], ['G7', 'D5 . . B4 . G4 . .']] as const satisfies Written[];
const CLOSED = [['Dm7 G7', 'F5 . E5 D5 . B4 D5 .'], ['C', 'C5 . . G4 C5 . . .']] as const satisfies Written[];

const SECTIONS = {
  intro: [['Cmaj7', ''], ['Em7', ''], ['F', ''], ['Fm6', '']],
  ask: [...TUNE, ...OPEN],
  answer: [...TUNE, ...CLOSED],
  lift: [
    ['F', 'A5 . . G5 . . E5 .'], ['G7', 'G5 . . F5 . . D5 .'], ['Em7', 'E5 . . D5 . . B4 .'], ['Am7', 'C5 . D5 . E5 . . .'],
    ['Dm7', 'A5 . . G5 . . F5 .'], ['G7', 'G5 . . F5 . . D5 .'], ['C', 'E5 . C5 D5 . E5 G5 .'], ['Fm6', 'Ab5 . . G5 . . F5 .'],
  ],
  /** Written as it plays. */
  solo: [['Cmaj7', ''], ['Am7', ''], ['Dm7', ''], ['G7', ''], ['Em7', ''], ['Am7', ''], ['F', ''], ['Fm6', '']],
  /** Everything stops to think. Its last bar is replaced by the way into the next key. */
  bridge: [
    ['Am7', 'A4 . . . . . B4 C5'], ['Em7', 'B4 . . . G4 . . .'], ['F', 'A4 . . . . . G4 A4'], ['C', 'G4 . . . . . . .'],
    ['Am7', 'C5 . . . . . D5 E5'], ['Em7', 'D5 . . . B4 . . .'], ['Fm6', 'C5 . . . Ab4 . . .'], ['Gsus G7', ''],
  ],
  /** A wink to the chorus of Jingle Bells, by James Pierpont, 1857. In the public domain. */
  jingle: [
    ['C', 'E5 . E5 . E5 . . .'], ['C', 'E5 . E5 . E5 . . .'], ['C', 'E5 . G5 . C5 . . D5'], ['C', 'E5 . . . . . . .'],
    ['F6', 'F5 . F5 . F5 . . F5'], ['C', 'F5 . E5 . E5 . . E5'], ['D7', 'E5 . D5 . D5 . E5 .'], ['G7', 'D5 . . . G5 . . .'],
  ],
} as const satisfies Record<string, readonly Written[]>;
export type SectionName = keyof typeof SECTIONS;

/** Every round starts and ends the same way, and the middle is dealt again each time. */
const ROUNDS: Record<SongName, SectionName[][]> = {
  normal: [['ask', 'answer', 'lift', 'answer', 'solo', 'bridge'], ['ask', 'answer', 'solo', 'lift', 'answer', 'bridge'], ['ask', 'lift', 'answer', 'solo', 'answer', 'bridge']],
  christmas: [['ask', 'answer', 'jingle', 'lift', 'answer', 'bridge'], ['ask', 'answer', 'lift', 'jingle', 'answer', 'bridge'], ['ask', 'jingle', 'solo', 'lift', 'answer', 'bridge']],
};
/** Semitones from C of the keys it visits. */
const KEYS = [0, 3, 5, -2];
/** Rhythms for solos: which quavers sound. All of them lean on the beat of the tune. */
const RHYTHMS = [[0, 2, 3, 5, 6], [0, 3, 6], [0, 1, 3, 4, 6], [0, 2, 3, 6], [1, 2, 3, 5, 6]];

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (name: string) => LETTERS[name[0]] + (name[1] === 'b' ? -1 : 0) + 12 * (Number(name.at(-1)) + 1);
const mod = (n: number) => ((n % 12) + 12) % 12;
/** Notes of a chord from a given one upwards. */
const voicing = (chord: Chord, floor: number, tones: readonly number[] = CHORDS[chord]) => tones.map((n) => floor + mod(n - floor)).sort((a, b) => a - b);

interface Sung { step: number; pitch: number; steps: number }
const read = (melody: string): Sung[] => {
  const out: Sung[] = [];
  melody.split(' ').forEach((word, step) => { if (word === '.') { if (out.length) out.at(-1)!.steps++; } else if (word) out.push({ step, pitch: midi(word), steps: 1 }); });
  return out;
};

export function createSong(name: SongName, rnd: () => number = Math.random): () => Bar {
  const { bpm, swing } = FEEL[name], beat = 60 / bpm, xmas = name === 'christmas';
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)];
  /** When a quaver sounds, or a semiquaver when it has a half. Those off the beat arrive late: that is the swing. */
  const time = (step: number) => { const whole = Math.floor(step / 2), rest = step - whole * 2; return beat * (whole + (rest < 1 ? rest * swing : swing + (rest - 1) * (1 - swing))); };
  let round: SectionName[] = ['intro'], place = 0, bar = 0, key = 0, nextKey = 0, rounds = 0, lead: Tuned = 'kalimba', motif: { rhythm: number[]; moves: number[] }[] = [], last = 72;

  /** Two bars of an idea, two that answer it, and the same idea again over new chords: that is what makes it sound composed. */
  function solo(chord: Chord, index: number): Sung[] {
    if (index % 4 < 2 && index < 4) motif[index] = { rhythm: pick(RHYTHMS), moves: Array.from({ length: 8 }, () => pick([-2, -1, -1, 1, 1, 2, 3])) };
    const { rhythm, moves } = index % 4 < 2 ? motif[index % 4] : { rhythm: pick(RHYTHMS), moves: Array.from({ length: 8 }, () => pick([-2, -1, 1, 2])) };
    const scale = chord === 'Fm6' ? [0, 2, 5, 7, 8] : [0, 2, 4, 7, 9], tones = CHORDS[chord].map(mod);
    return rhythm.map((step, i) => {
      // Notes on the beat belong to the chord; the rest walk along the scale.
      const allowed = i === 0 || step % 4 === 0 || i === rhythm.length - 1 ? tones : scale, way = moves[i] < 0 ? -1 : 1;
      let pitch = last;
      for (let left = Math.abs(moves[i]); left > 0;) { pitch += way; if (allowed.includes(mod(pitch))) left--; }
      while (pitch > 81) pitch -= 12;
      while (pitch < 67) pitch += 12;
      last = pitch;
      return { step, pitch, steps: (rhythm[i + 1] ?? 8) - step };
    });
  }

  return () => {
    if (bar >= SECTIONS[round[place]].length) {
      bar = 0; place++;
      if (place >= round.length) {
        place = 0; key = nextKey;
        round = rounds === 0 ? ROUNDS[name][0] : pick(ROUNDS[name]);
        nextKey = pick(KEYS.filter((k) => k !== key)); rounds++;
      }
      lead = round[place] === 'lift' || round[place] === 'bridge' ? 'ocarina' : xmas ? pick(['bells', 'bells', 'kalimba']) : pick(['kalimba', 'kalimba', 'marimba']);
    }
    const section = round[place], [chordNames, melody] = SECTIONS[section][bar], leaving = section === 'bridge' && bar === 7, home = leaving ? nextKey : key;
    const chords = chordNames.split(' ') as Chord[], chordAt = (step: number) => chords[step < 4 ? 0 : chords.length - 1];
    const calm = section === 'intro' || section === 'bridge', full = section === 'lift' || section === 'jingle' || (section === 'answer' && place > 2), final = bar === SECTIONS[section].length - 1;
    const notes: Note[] = [];
    /** People are never exactly on time, nor hit twice as hard. */
    const add = (by: Note['by'], step: number, pitch: number, level: number, steps = 1) => { notes.push({ at: Math.max(0, time(step) + (rnd() - 0.5) * 0.01), by, pitch: pitch && pitch + home, level: level * (0.9 + rnd() * 0.2), length: time(step + steps) - time(step) }); };

    // The tune, and whoever sings it.
    const sung = section === 'solo' ? solo(chords[0], bar) : read(melody);
    for (const { step, pitch, steps } of sung) {
      add(lead, step, lead === 'bells' ? pitch + 12 : pitch, step % 4 === 0 ? 1 : 0.85, steps);
      if (section === 'jingle' || (section === 'lift' && xmas)) add(section === 'lift' ? 'bells' : 'marimba', step, pitch, 0.45);
      else if (section === 'lift') add('kalimba', step, pitch + 12, 0.35);
      if (full && section !== 'lift') {
        // A second voice below, on the nearest note of the chord that is not too close.
        const below = [3, 4, 5, 6, 7, 8, 9].find((n) => (CHORDS[chordAt(step)].map(mod) as number[]).includes(mod(pitch - n)));
        if (below) add('marimba', step, pitch - below, 0.5);
      }
    }
    // Where the tune breathes, someone answers.
    if (!calm && section !== 'lift' && rnd() < (full ? 0.7 : 0.45)) {
      const end = sung.at(-1), from = end ? end.step + 2 : 2, tones = voicing(chordAt(6), 76);
      for (let step = from, i = Math.floor(rnd() * 3); step < 8; step++, i++) add(xmas ? 'bells' : 'kalimba', step, tones[i % 4], 0.32);
    }

    // Below it, wood.
    if (calm) for (let step = 0; step < 8; step++) add('kalimba', step, voicing(chordAt(step), 60)[[0, 2, 1, 3, 2, 1, 3, 2][step]], step % 4 === 0 ? 0.5 : 0.36);
    else for (const step of section === 'lift' ? [1, 3, 5, 7] : [2, 5, 6]) {
      // Without the root, which the bass already has: closer together they would only be mud.
      const v = voicing(chordAt(step), 55, CHORDS[chordAt(step)].slice(1)); add('marimba', step, v[0], 0.3); add('marimba', step, v[2], 0.3);
    }
    const low = (step: number) => { const root = CHORDS[chordAt(step)][0]; return root > 7 ? 24 + root : 36 + root; };
    if (calm) { add('bass', 0, low(0), 0.7); if (chords.length > 1 || section === 'intro') add('bass', 4, low(4), 0.55); }
    else {
      add('bass', 0, low(0), 1); add('bass', 3, low(3) + 7, 0.65); add('bass', chords.length > 1 ? 4 : 6, low(6), 0.8);
      if (rnd() < 0.35) add('bass', 7, low(7) + 7, 0.5);
    }

    // And the drums, which are whatever was in the box.
    if (xmas) {
      // A horse trots in front of a sleigh, and its harness rings at every step.
      for (let step = 0; step < 8; step++) if (!calm || step % 2 === 0) add('sleigh', step, 0, calm ? 0.45 : step % 4 === 2 ? 1 : step % 2 ? 0.42 : 0.8);
      if (section === 'jingle' || section === 'bridge') for (let step = 0; step < 8; step++) add('hoof', step, step % 2 ? 69 : 72, step % 4 === 0 ? 0.8 : 0.5);
      // Far away, the bells of a church.
      if (bar === 0 || (full && bar % 2 === 0) || (calm && bar % 2 === 0)) add('chime', 0, voicing(chordAt(0), 60)[0], bar === 0 ? 1 : 0.6);
      if (final || (section === 'jingle' && bar === 3)) add('jingles', 4, 0, 0.9);
    }
    else if (!calm) for (let step = 0; step < 8; step++) add('shaker', step, 0, step % 2 ? 0.75 : 0.4);
    if (calm) { if (section === 'bridge') { add('tick', 2, 0, 0.35); add('tick', 6, 0, 0.35); } }
    else {
      add('cork', 0, 0, 1); add('cork', rnd() < 0.3 ? 3 : 4, 0, 0.75);
      add('snap', 2, 0, 0.8); add('snap', 6, 0, 0.8);
      if (rnd() < 0.5) add('tick', 7.5, 0, 0.4);
      if (rnd() < 0.3) add('tick', 3.5, 0, 0.35);
    }
    // A knock on the box before something new.
    if (final && section !== 'intro' && !xmas) for (const [i, step] of [5, 6, 6.5, 7, 7.5].entries()) add('tock', step, 0, 0.35 + i * 0.1);

    bar++;
    return { seconds: beat * 4, notes, section, key: home };
  };
}
