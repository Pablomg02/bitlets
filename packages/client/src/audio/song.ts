/**
 * Two songs about the same place. They share an opening (three notes that climb, and a fourth that hangs over them) and the four chords
 * under it, a fifth apart. The menu is in F minor at 86, and the match in C minor at exactly twice that: four of its bars last as long as
 * two of the menu's, so the harmony moves at the same slow pace in both and only the drums run.
 */
import { type Bar, type Measure, type Section, dealer, paper, sing } from './score.ts';

/** `menu` is slow and `match` fast. */
export type SongName = 'menu' | 'match';
export type Season = 'normal' | 'christmas';
type Song = (rnd: () => number, xmas: boolean) => () => Bar;

/** December, and until the Three Kings have been. */
export const seasonOf = (date: Date): Season => (date.getMonth() === 11 || (date.getMonth() === 0 && date.getDate() <= 6) ? 'christmas' : 'normal');

/* ---- Menu: one chord per bar, written in semiquavers ---- */

const ORBIT: Measure[] = [
  { name: 'Dbmaj9', pad: [53, 56, 60, 63], bass: 'Db2 . . . . . . . . . Db2 . Ab2 . . .', tune: 'Ab4 . . C5 . . Eb5 . . . . . F5 . Eb5 .' },
  { name: 'Eb6/9', pad: [55, 58, 60, 65], bass: 'Eb2 . . . . . . . . . Bb1 . Eb2 . . .', tune: 'C5 . . . . . . . . . Bb4 . C5 . . .', second: '- . . . G5 . . F5 . . . . - . . .' },
  { name: 'Cm11', pad: [55, 58, 63, 65], bass: 'C2 . . . . . . . . . G2 . C2 . . .', tune: 'G4 . . Bb4 . . Eb5 . . . . . F5 . Eb5 .' },
  { name: 'Fm9', pad: [56, 60, 63, 67], bass: 'F1 . . . . . . . . . F2 . Eb2 . . .', tune: 'C5 . . . . . . . . . . . Eb5 . F5 .', second: '- . . . Ab5 . . G5 . . . . - . . .' },
  { name: 'Dbmaj9', pad: [56, 60, 63, 65], bass: 'Db2 . . . . . . . . . Ab2 . Db2 . . .', tune: 'Ab5 . . F5 . . Eb5 . . . . . C5 . Eb5 .' },
  { name: 'Eb6/9', pad: [55, 58, 60, 65], bass: 'Eb2 . . . . . . . . . Eb2 . Bb1 . . .', tune: 'F5 . . . . . Eb5 . . . . . Bb4 . C5 .' },
  { name: 'Abmaj9', pad: [55, 58, 60, 63], bass: 'Ab1 . . . . . . . . . Eb2 . Ab1 . Bb1 .', tune: 'Eb5 . . C5 . . Bb4 . . . . . . . . .', second: '- . . . . . . . G5 . . Eb5 . . . .' },
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2 . . . . . . . . . G2 . C2 . . .', tune: 'G4 . . . . . . . . . . . . . . .', second: '- . . . Bb5 . . G5 . . F5 . . . . .' },
];
/** Further out: the bass goes round the circle of fifths under a tune that climbs by steps to the highest note of the song. */
const FAR: Measure[] = [
  { name: 'Bbm7', pad: [53, 56, 61, 65], bass: 'Bb1 . . . . . . . . . F2 . Bb1 . . .', tune: 'F5 . . . . . . . Ab5 . . . . . F5 .' },
  { name: 'Eb6/9', pad: [55, 58, 60, 65], bass: 'Eb2 . . . . . . . . . Bb2 . Eb2 . . .', tune: 'G5 . . . . . F5 . . . . . Eb5 . . .' },
  { name: 'Abmaj9', pad: [55, 58, 60, 63], bass: 'Ab1 . . . . . . . . . Eb2 . Ab1 . . .', tune: 'Eb5 . . . . . . . G5 . . . . . Eb5 .' },
  { name: 'Dbmaj9', pad: [53, 56, 60, 63], bass: 'Db2 . . . . . . . . . Ab2 . Db2 . . .', tune: 'F5 . . . . . Eb5 . . . . . C5 . . .' },
  { name: 'Bbm11', pad: [53, 56, 61, 63], bass: 'Bb1 . . . . . . . . . F2 . Bb1 . . .', tune: 'Db5 . . . . . . . F5 . . . . . Db5 .' },
  { name: 'Cm11', pad: [55, 58, 63, 65], bass: 'C2 . . . . . . . . . G2 . C2 . . .', tune: 'Eb5 . . . . . . . G5 . . . . . Eb5 .' },
  { name: 'Dbmaj9', pad: [56, 60, 63, 65], bass: 'Db2 . . . . . . . . . Ab2 . Db2 . . .', tune: 'F5 . . . . . . . Ab5 . . . . . C6 .' },
  { name: 'Eb11', pad: [56, 58, 61, 65], bass: 'Eb2 . . . . . . . . . Bb1 . Eb2 . . .', tune: 'Bb5 . . . . . . . . . . . . . . .' },
];
/** No drums. The opening of the tune falls through four chords, and its echoes answer. */
const DRIFT: Measure[] = [
  { name: 'Dbmaj9', pad: [53, 56, 60, 63], bass: 'Db2 . . . . . . . . . . . . . . .', tune: 'Ab4 . . C5 . . Eb5 . . . . . . . . .' },
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2 . . . . . . . . . . . . . . .', tune: 'G4 . . Bb4 . . Eb5 . . . . . . . . .' },
  { name: 'Bbm11', pad: [53, 56, 61, 63], bass: 'Bb1 . . . . . . . . . . . . . . .', tune: 'F4 . . Ab4 . . Db5 . . . . . . . . .' },
  { name: 'Eb11', pad: [53, 56, 58, 61], bass: 'Eb2 . . . . . . . . . . . . . . .', tune: 'Ab4 . . Bb4 . . F5 . . . . . Eb5 . . .' },
];
/** The other side: two bars on each chord and a lower tune in longer steps. Only from the second round on. */
const NIGHT: Measure[] = [
  { name: 'Fm9', pad: [56, 60, 63, 67], bass: 'F1 . . . . . . . . . F2 . C2 . . .', tune: 'C5 . . . . . Eb5 . . . . . G5 . . .' },
  { name: 'Fm9', pad: [56, 60, 63, 67], bass: 'F1 . . . . . . . . . C2 . Eb2 . . .', tune: 'F5 . . . . . Eb5 . . . C5 . . . . .' },
  { name: 'Dbmaj9', pad: [56, 60, 63, 65], bass: 'Db2 . . . . . . . . . Ab2 . F2 . . .', tune: 'Ab4 . . . . . C5 . . . . . Eb5 . . .' },
  { name: 'Dbmaj9', pad: [53, 56, 60, 63], bass: 'Db2 . . . . . . . . . Db2 . C2 . . .', tune: 'F5 . . . . . C5 . . . . . . . . .' },
  { name: 'Bbm11', pad: [53, 56, 61, 63], bass: 'Bb1 . . . . . . . . . F2 . Bb1 . . .', tune: 'Db5 . . . . . F5 . . . . . Ab5 . . .' },
  { name: 'Bbm11', pad: [53, 56, 61, 63], bass: 'Bb1 . . . . . . . . . F2 . Bb1 . . .', tune: 'F5 . . . . . Eb5 . . . Db5 . . . . .' },
  { name: 'Cm11', pad: [55, 58, 63, 65], bass: 'C2 . . . . . . . . . G2 . C2 . . .', tune: 'Eb5 . . . . . F5 . . . . . G5 . . .' },
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2 . . . . . . . . . G2 . C2 . . .', tune: 'Bb4 . . . . . . . . . . . . . . .' },
];
/** Jingle Bells (James Pierpont, 1857, public domain), two of its bars on each chord, so that it goes at its usual pace over harmony that does not hurry. */
const CAROL: Measure[] = [
  { name: 'Abmaj9', pad: [55, 58, 60, 63], bass: 'Ab1 . . . . . . . . . Eb2 . Ab1 . . .', tune: 'C5 . C5 . C5 . . . C5 . C5 . C5 . . .' },
  { name: 'Fm9', pad: [56, 60, 63, 67], bass: 'F1 . . . . . . . . . F2 . C2 . . .', tune: 'C5 . Eb5 . Ab4 . . Bb4 C5 . . . . . . .', second: '- . . . . . . . . . G5 . Ab5 . . .' },
  { name: 'Db6/9', pad: [53, 56, 58, 63], bass: 'Db2 . . . . . . . . . Ab2 . Db2 . . .', tune: 'Db5 . Db5 . Db5 . . Db5 Db5 . C5 . C5 . C5 C5' },
  { name: 'Eb6/9', pad: [55, 58, 60, 65], bass: 'Eb2 . . . . . . . . . Bb1 . Eb2 . . .', tune: 'C5 . Bb4 . Bb4 . C5 . Bb4 . . . Eb5 . . .' },
  { name: 'Cm11', pad: [55, 58, 63, 65], bass: 'C2 . . . . . . . . . G2 . C2 . . .', tune: 'C5 . C5 . C5 . . . C5 . C5 . C5 . . .' },
  { name: 'Dbmaj9', pad: [53, 56, 60, 63], bass: 'Db2 . . . . . . . . . Ab2 . Db2 . . .', tune: 'C5 . Eb5 . Ab4 . . Bb4 C5 . . . . . . .', second: '- . . . . . . . . . F5 . Ab5 . . .' },
  { name: 'Bbm11', pad: [53, 56, 58, 63], bass: 'Bb1 . . . . . . . . . F2 . Bb1 . . .', tune: 'Db5 . Db5 . Db5 . . Db5 Db5 . C5 . C5 . C5 C5' },
  { name: 'Eb11, Ab6/9', pad: [56, 58, 63, 65], bass: 'Eb2 . . . . . . . Ab1 . . . Eb2 . Ab1 .', tune: 'Eb5 . Eb5 . Db5 . Bb4 . Ab4 . . . . . . .', second: '- . . . . . . . . . C5 . Eb5 . . .' },
];
const APPEAR: Measure[] = [
  { name: 'Fm9', pad: [56, 60, 63, 67], bass: 'F1 . . . . . . . . . . . . . . .', tune: '- . . . . . . . . . C5 . . . G5 .' },
  { name: 'Eb11', pad: [56, 58, 61, 65], bass: 'Eb2 . . . . . . . . . . . . . . .', tune: 'F5 . . . . . . . . . Eb5 . . . Bb4 .' },
];
const MENU: Section[] = [{ name: 'appear', measures: APPEAR }, { name: 'orbit', measures: ORBIT }, { name: 'far', measures: FAR }, { name: 'drift', measures: DRIFT }, { name: 'return',
  measures: ORBIT }, { name: 'night', measures: NIGHT }, { name: 'carol', measures: CAROL }];
/** At Christmas the carol comes third, early enough for whoever is only passing through the menu. */
const withCarol = (round: string[], xmas: boolean) => (xmas ? round.toSpliced(2, 0, 'carol') : round);

/** Kick, snare and ghosts of one bar. Broken, and with air in it. */
const SLOW = [
  ['x.........o.....', '........x.......', '...-.......-..-.', '..o...o...o...o.'],
  ['x......o..x.....', '........x.......', '....-......-....', '..o...o..-o...oo'],
  ['x.........o..o..', '........x.......', '.-.....-......-.', '..o.-.o...o...o.'],
];
const SLOW_FILL = ['x......o........', '........x..o..o.', '...-.....-..-..-', '..o...o...o.....'];

const menu: Song = (rnd, xmas) => {
  const STEP = 60 / 86 / 4, sections = new Map(MENU.map((s) => [s.name, s.measures]));
  const next = dealer(withCarol(['appear', 'orbit', 'far', 'drift', 'return'], xmas), // 'orbit' and 'return' are the same tune, so they are never next to each other.
    [['night', 'orbit', 'far', 'drift', 'return'], ['far', 'orbit', 'night', 'drift', 'return'], ['night', 'far', 'orbit', 'drift', 'return']].map((r) => withCarol(r, xmas)), (n) => sections.get(n)!.length, rnd);
  const page = paper(STEP, 16, 0.014, rnd);
  let sung = false;
  return () => {
    const { section, bar, last, turn, fresh } = next(), measure = sections.get(section)![bar], { notes, add, settle, beat } = page(), low = sing(measure.bass);
    settle(measure.pad, low[0].pitch);
    // In later rounds the lead and the piano may change places.
    if (fresh || !turn) sung = section === 'far' || section === 'night' ? !turn || rnd() < 0.7 : turn > 0 && section === 'orbit' && rnd() < 0.35;
    const still = section === 'drift' || section === 'appear', carol = section === 'carol', full = section === 'return' || section === 'far' || carol;
    measure.pad.forEach((n, i) => add(i % 2 ? 'padR' : 'padL', 0, n, still ? 1.05 : full ? 0.9 : 0.8, 16, 0.02));
    for (const { step, pitch, steps } of low) add('sub', step, pitch, step ? 0.68 : 0.88, Math.min(steps, still ? 16 : 9));
    for (const { step, pitch, steps } of sing(measure.tune)) {
      const accent = step === 0 || steps > 4 ? 1 : 0.84;
      if (sung) { add('float', step, pitch, accent, steps + 0.3, 0.008); if (full && step === 0) add('soft', step, pitch - 12, 0.5, 6); } else {
        add('keys', step, pitch, accent, steps + 1, 0.01);
        if (section === 'return' && steps > 3) add('float', step, pitch - (pitch > 72 ? 12 : 0), 0.5, steps);
      }
      // Dotted echoes, one on each side. Long notes have room for both.
      if (steps > (carol ? 3 : 1)) { add('echoL', step + 3, pitch, sung ? 0.4 : 0.55, 3); if (steps > 3) add('echoR', step + 6, pitch, sung ? 0.25 : 0.36, 3); }
    }
    if (section === 'return' || carol) for (const { step, pitch, steps } of sing(measure.second)) { add('float', step, pitch, 0.5, steps); add('echoR', step + 3, pitch, 0.28, 3); }
    // The hand under the tune: the two inner voices, off the beat.
    if (!still) for (const [step, level] of (bar % 2 ? [[3, 0.6], [10, 0.45]] : [[0, 0.6], [7, 0.45]])) for (const n of measure.pad.slice(1, 3)) add('soft', step, n, sung ? level * 1.25 : level,
      4, 0.012);
    // Lights in the distance: chord notes two octaves up, always in the same rhythm, so that they read as something that turns.
    if (still || section === 'far' || section === 'night') for (const [i, step] of [1, 4, 7, 12].entries()) if (rnd() < 0.8) { const n = measure.pad[(i * 2 + bar) % 4] + 12;
      add(i % 2 ? 'dotR' : 'dotL', step, n, 0.5, 1); add(i % 2 ? 'dotL' : 'dotR', step + 3, n, 0.22, 1); }
    if (!still) {
      const [kick, snare, ghost, hat] = last ? SLOW_FILL : SLOW[section === 'orbit' && !turn ? bar % 2 : Math.floor(rnd() * SLOW.length)];
      beat('low', kick, 0.85); beat('wide', snare, last ? 0.85 : 0.9); beat('ghost', ghost, 1.3); beat('hat', hat, 0.9);
      if (xmas) beat('sleigh', carol ? 'x.o.x.o.x.o.x.o.' : 'x...o...x...o...', carol ? 1 : 0.7);
      if (full) beat('shake', '-.o.-.o.-.o.-.o.', 0.8);
      if (bar % 2) add('tick', 13, 0, 0.6); else if (rnd() < 0.5) add('tick', 5, 0, 0.45);
      if (bar % 4 === 3 && !last) add('open', 14, 0, 0.8);
    }
    if (fresh && !still) add('wash', 0, 0, 0.9);
    if (section === 'appear' ? bar === 1 : last && section === 'drift') add('rise', 0, 0, 0.8);
    return { seconds: STEP * 16, notes, section };
  };
};

/* ---- Match: one chord every two bars, written in quavers ---- */

const THEME: Measure[] = [
  { name: 'Abmaj9', pad: [55, 58, 60, 63], bass: 'Ab1', tune: 'Eb5 . . G5 . . Bb5 . . . . . . . G5 .' },
  { name: 'Bb6/9', pad: [53, 55, 60, 62], bass: 'Bb1', tune: 'C6 . . . . . Bb5 . . . . . G5 . F5 .' },
  { name: 'Gm11', pad: [53, 58, 60, 62], bass: 'G1', tune: 'F5 . . . . . D5 . . . F5 . . . . .' },
  { name: 'Cm9', pad: [51, 55, 58, 62], bass: 'C2', tune: 'G5 . . . . . . . . . . . Eb5 . F5 .' },
];
const ANSWER: Measure[] = [
  { name: 'Abmaj9', pad: [51, 55, 58, 60], bass: 'Ab1', tune: 'G5 . . Bb5 . . Eb6 . . . . . D6 . C6 .' },
  { name: 'Bb6/9', pad: [53, 55, 60, 62], bass: 'Bb1', tune: 'D6 . . . . . C6 . . . . . Bb5 . G5 .' },
  { name: 'Ebadd9/G', pad: [53, 55, 58, 63], bass: 'G1', tune: 'Bb5 . . . . . G5 . . . F5 . . . . .' },
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2', tune: 'G5 . . . . . . . . . . . . . . .' },
];
/** The chords go up by steps, and the tune with them. */
const CLIMB: Measure[] = [
  { name: 'Fm9', pad: [56, 60, 63, 67], bass: 'F1', tune: 'C5 . . . . . . . Eb5 . . . . . . .' },
  { name: 'Gm11', pad: [58, 62, 65, 67], bass: 'G1', tune: 'D5 . . . . . . . F5 . . . . . . .' },
  { name: 'Abmaj9', pad: [60, 63, 67, 70], bass: 'Ab1', tune: 'Eb5 . . . . . . . G5 . . . . . . .' },
  { name: 'Bb11', pad: [60, 63, 65, 68], bass: 'Bb1', tune: 'F5 . . . . . . . Ab5 . . . . . . .' },
];
/** Nobody sings. The bass and the drums have the floor, and what blinks above them is the opening of the tune. */
const CRUISE: Measure[] = [
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2', tune: '- . . . . . . . . . Eb5 . . G5 . .' },
  { name: 'Fm7', pad: [53, 56, 60, 63], bass: 'F1', tune: 'Ab5 . . - . . . . . . . . . . . .' },
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2', tune: '- . . . . . . . . . Eb5 . . G5 . .' },
  { name: 'Bb11', pad: [53, 56, 60, 63], bass: 'Bb1', tune: 'Bb5 . . - . . . . . . . . F5 . Ab5 .' },
];
/** Half the speed and the key of the menu, with the first half of its tune: for eleven seconds the match remembers where it came from. */
const WEIGHTLESS: Measure[] = ORBIT.slice(0, 4).map((m) => ({ ...m, bass: m.bass.split(' ')[0] }));
const APPROACH: Measure[] = [
  { name: 'Dbmaj9', pad: [56, 60, 63, 65], bass: 'Db2', tune: 'Ab5 . . F5 . . Eb5 . . . . . . . . .' },
  { name: 'Eb11', pad: [56, 58, 61, 65], bass: 'Eb2', tune: 'Bb4 . . Eb5 . . F5 . . . . . . . . .' },
];
/** The same carol a fifth higher. Its last two bars go home by themselves, so the bass changes in the middle. */
const FAST_CAROL: Measure[] = [
  { name: 'Ebmaj9', pad: [53, 55, 58, 62], bass: 'Eb2', tune: 'G5 . G5 . G5 . . . G5 . G5 . G5 . . .' },
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2', tune: 'G5 . Bb5 . Eb5 . . F5 G5 . . . . . . .' },
  { name: 'Ab6/9', pad: [51, 53, 58, 60], bass: 'Ab1', tune: 'Ab5 . Ab5 . Ab5 . . Ab5 Ab5 . G5 . G5 . G5 G5' },
  { name: 'Bb6/9', pad: [53, 55, 60, 62], bass: 'Bb1', tune: 'G5 . F5 . F5 . G5 . F5 . . . Bb5 . . .' },
  { name: 'Gm11', pad: [53, 58, 60, 62], bass: 'G1', tune: 'G5 . G5 . G5 . . . G5 . G5 . G5 . . .' },
  { name: 'Abmaj9', pad: [51, 55, 58, 60], bass: 'Ab1', tune: 'G5 . Bb5 . Eb5 . . F5 G5 . . . . . . .' },
  { name: 'Fm11', pad: [51, 53, 58, 60], bass: 'F1', tune: 'Ab5 . Ab5 . Ab5 . . Ab5 Ab5 . G5 . G5 . G5 G5' },
  { name: 'Bb11, Eb6/9', pad: [51, 53, 58, 60], bass: 'Bb1 . . . . . . . Eb2 . . . . . . .', tune: 'Bb5 . Bb5 . Ab5 . F5 . Eb5 . . . . . . .' },
];
const LAUNCH: Measure[] = [
  { name: 'Cm11', pad: [53, 55, 58, 63], bass: 'C2', tune: 'Eb5 . . G5 . . Bb5 . . . . . . . . .' },
  { name: 'Bb11', pad: [53, 56, 60, 63], bass: 'Bb1', tune: 'F5 . . . . . Eb5 . . . . . - . . .' },
];
const MATCH: Section[] = [{ name: 'launch', measures: LAUNCH }, { name: 'theme', measures: THEME }, { name: 'answer', measures: ANSWER }, { name: 'climb', measures: CLIMB },
  { name: 'cruise', measures: CRUISE }, { name: 'weightless', measures: WEIGHTLESS }, { name: 'approach', measures: APPROACH }, { name: 'carol', measures: FAST_CAROL }];

/** Kick, snare, ghosts and hats of one bar. The snare stays on two and four, except in the bars that close a phrase. */
const BREAKS = [
  ['x.........x.....', '....x.......x...', '.......-.o.....-', 'x.o.x.o.x.o.x.o.'],
  ['x.x.......x.....', '....x.......x...', '.......o.-....-.', 'x.o.x.o-x.o.x.oo'],
  ['x.........xo....', '....x.......x...', '.-.....-.o....-.', 'x.oox.o.x.o.x.o.'],
  ['x......o..x.....', '....x.......x...', '.........o.-...-', 'x.o.x.o.x.-ox.o.'],
];
const TURNS = [
  ['x.x.......x.....', '....x.........x.', '.......o.-..-...', 'x.o.x.o.x.o.x.o.'],
  ['x.....x...x.....', '....x.......x..o', '.-.....-.o....-.', 'x.o.x.-ox.o.x.o.'],
];
const FILLS = [
  ['x.x...x.........', '....x..o..x.x.oo', '..-..-..-..-.-..', 'x.o.x.o.x.......'],
  ['x.....x.........', '....x...x..x..x.', '.-.-..-..-..-..-', 'x.o.x.o.........'],
];
/** Two bars of bass in semiquavers: when, how far above the root, and for how long. Anything over three steps is held. */
const LINES: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0, 0, 9], [10, 0, 2], [13, 7, 3], [16, 0, 6], [23, 0, 2], [26, 12, 2], [29, 7, 3]],
  [[0, 0, 6], [6, 0, 3], [10, 0, 5], [16, 12, 2], [19, 7, 3], [22, 0, 8]],
  [[0, 0, 3], [3, 0, 3], [6, 0, 8], [16, 0, 3], [19, 0, 3], [22, 7, 2], [25, 0, 3], [28, 12, 3]],
];
const pick = <T>(from: readonly T[], rnd: () => number) => from[Math.floor(rnd() * from.length)];

const match: Song = (rnd, xmas) => {
  const STEP = 60 / 172 / 4, sections = new Map(MATCH.map((s) => [s.name, s.measures]));
  const next = dealer(withCarol(['launch', 'theme', 'answer', 'climb', 'cruise', 'weightless', 'approach', 'theme', 'answer', 'cruise', 'climb', 'weightless', 'approach'], xmas), [
    ['theme', 'answer', 'climb', 'cruise', 'weightless', 'approach'], ['answer', 'cruise', 'climb', 'theme', 'weightless', 'approach'], ['theme', 'climb', 'cruise', 'answer', 'weightless',
      'approach'],
  ].map((r) => withCarol(r, xmas)), (n) => sections.get(n)!.length * 2, rnd);
  const page = paper(STEP, 16, 0.009, rnd);
  const seen = new Map<string, number>();
  let line = LINES[0], played = false;
  return () => {
    const { section, bar, last, turn, fresh } = next(), measure = sections.get(section)![bar >> 1], second = bar % 2, { notes, add, settle, beat } = page(), root = sing(measure.bass).findLast((n) => n.step <= second * 8)!.pitch;
    settle(measure.pad, root);
    if (fresh || !seen.size) { seen.set(section, (seen.get(section) ?? 0) + 1); played = turn > 0 && section !== 'cruise' && rnd() < 0.4; line = pick(LINES, rnd); }
    // When the tune comes back the piano plays it too, an octave lower.
    const again = seen.get(section)! > 1 && (section === 'theme' || section === 'answer');
    const half = section === 'weightless', carol = section === 'carol', opening = section === 'launch', closing = section === 'approach', running = !half && !opening && !closing, keys = played || half || opening || closing || carol;

    if (!second) measure.pad.forEach((n, i) => add(i % 2 ? 'padR' : 'padL', 0, n, half ? 1.05 : section === 'climb' ? 0.68 : 0.74, 32, 0.015));
    for (const { step, pitch, steps } of sing(measure.tune)) {
      const at = step * 2 - second * 16;
      if (at < 0 || at >= 16) continue;
      if (section === 'cruise') { add('dotL', at, pitch, 1, 3); add('dotR', at + 3, pitch, 0.5, 3); add('dotL', at + 6, pitch, 0.25, 3); continue; }
      const accent = steps > 3 ? 1 : 0.85;
      if (keys) add('keys', at, pitch, accent * 0.95, steps * 2, 0.008); else add('float', at, pitch, accent, steps * 2 + 0.5, 0.008);
      if (again || carol) add('soft', at, pitch - 12, 0.6, steps * 2, 0.012);
      if (steps > 2) { add(step % 4 ? 'echoL' : 'echoR', at + 6, pitch, 0.42, 4); if (half || steps > 5) add(step % 4 ? 'echoR' : 'echoL', at + 12, pitch, 0.26, 4); }
    }
    // The piano answers the tune: three voices, late in the first bar and early in the second.
    if (running) for (const [step, level] of second ? [[6, 0.5]] : [[0, 0.75], [11, 0.5]]) for (const n of measure.pad.slice(0, 3)) add('soft', step, n,
      level * (section === 'cruise' ? 1 : 0.72), 5, 0.01);
    if (section === 'climb' || section === 'answer') for (const [i, step] of [0, 3, 6, 9, 12].entries()) add(i % 2 ? 'dotR' : 'dotL', step, measure.pad[(i + second * 2) % 4] + 12,
      section === 'climb' ? 0.6 + 0.05 * bar : 0.42, 2);

    if (running) {
      // The held bass is let go before the next note, so that they only overlap while it fades.
      for (const [at, up, steps] of line) if (at >= second * 16 && at < second * 16 + 16) add(steps > 3 ? 'sub' : 'roll', at - second * 16, root + up, up === 12 ? 0.72 : at ? 0.88 : 1,
        Math.max(1, steps - 1.5));
      if (!second) add('reese', 0, root + 12, section === 'cruise' ? 1.1 : 0.62, 31);
    } else if (!second) { add('sub', 0, root, 0.95, opening ? 28 : 22); if (half) add('roll', 26, root + 7, 0.6, 3); }

    if (running) {
      const [kick, snare, ghost, hat] = last ? pick(FILLS, rnd) : bar % 4 === 3 ? pick(TURNS, rnd) : fresh ? BREAKS[0] : pick(BREAKS, rnd);
      beat('kick', kick, 1); beat('snare', snare, 1); beat('ghost', ghost, 1.35); beat('hat', hat, 0.95);
      if (xmas) beat('sleigh', carol ? 'x...o...x...o...' : 'x.......o.......', carol ? 1 : 0.7);
      if (section !== 'theme' || again) beat('shake', '.-.o.-.-.o.-.-.o', 1);
      if (section === 'climb' || section === 'answer') beat('ride', section === 'climb' ? 'x...x...x...x...' : '..x...x...x...x.', 0.9);
      if (section === 'theme' && second) add('open', 14, 0, 0.9);
    }
    if (half) { beat('low', second ? '......o...o.....' : 'x...............', 0.95); if (second) add('wide', 0, 0, 0.95);
      beat('hat', '....o.......o...', 0.9); beat('ghost', second ? '......-......-..' : '...........-..-.', 1.2); }
    if (opening) { beat('hat', bar ? 'x.o.x.o.x.o.x.o.' : '....o.......o...', 0.4 + bar * 0.17); if (bar > 1) { beat('kick', 'x.........x.....', 0.8); beat('ghost',
      bar === 3 ? '....o..-.o..o.oo' : '....o..-.o..o..-', 1.4); } }
    if (closing) { beat('hat', 'x.o.x.o.x.o.x.o.', 0.4 + bar * 0.17); beat('kick', bar === 3 ? 'x.....x.........' : 'x.........x.....', 0.75); beat('ghost', ['....o.......o...',
      '....o..-....o..-', '....o..-.o..o.-.', '....o..o..o.o.oo'][bar], 1.4); }
    if (fresh && !opening) add('wash', 0, 0, section === 'cruise' || half ? 1 : 0.7);
    if ((opening || closing) && bar === 2) add('rise', 0, 0, 0.85);
    return { seconds: STEP * 16, notes, section };
  };
};

export const createSong = (name: SongName, season: Season, rnd: () => number = Math.random): (() => Bar) => (name === 'menu' ? menu : match)(rnd, season === 'christmas');
