/** How the songs are written down, and the tools that turn a written bar into notes. */
export type Drum = 'kick' | 'low' | 'snare' | 'wide' | 'ghost' | 'hat' | 'shake' | 'open' | 'ride' | 'tick' | 'rise' | 'wash' | 'sleigh';
export type Tuned = 'padL' | 'padR' | 'keys' | 'soft' | 'echoL' | 'echoR' | 'float' | 'dotL' | 'dotR' | 'sub' | 'roll' | 'reese';
export interface Note {
  /** Seconds from the start of the bar. */
  at: number;
  by: Tuned | Drum;
  /** MIDI note; 0 for drums as they come. */
  pitch: number;
  level: number;
  /** Seconds. Only for the instruments that hold their notes: the others ring and fade by themselves. */
  length: number;
}
export interface Bar { seconds: number; notes: Note[]; section: string }

/** One chord: the pad's four voices from low to high, and what is written over it. A dot lets the last note ring and a dash stops it. */
export interface Measure { name: string; pad: number[]; bass: string; tune?: string; second?: string }
export interface Section { name: string; measures: Measure[] }
export interface Sung { step: number; pitch: number; steps: number }

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n: string) => LETTERS[n[0]] + (n[1] === 'b' ? -1 : n[1] === '#' ? 1 : 0) + 12 * (Number(n.at(-1)) + 1);
export function sing(line = ''): Sung[] {
  const out: Sung[] = [];
  let ringing = false;
  line.split(' ').forEach((word, step) => {
    if (word === '.') { if (ringing) out.at(-1)!.steps++; } else if (word === '-') ringing = false; else if (word) { out.push({ step, pitch: midi(word), steps: 1 }); ringing = true; }
  });
  return out;
}

/** Deals the sections again each round, never in the same order twice running. */
export function dealer(first: string[], rounds: string[][], length: (name: string) => number, rnd: () => number) {
  let round = first, place = 0, bar = -1, turn = 0, order: string[] | undefined;
  return () => {
    const fresh = ++bar >= length(round[place]);
    if (fresh) {
      bar = 0;
      if (++place >= round.length) { place = 0; turn++; const others = rounds.filter((r) => r !== order); order = round = others[Math.floor(rnd() * others.length)]; }
    }
    return { section: round[place], bar, last: bar === length(round[place]) - 1, turn, fresh };
  };
}

/** The pages of a song. Whatever is written past the end of a bar, such as an echo, is kept for the next one. */
export function paper(step: number, steps: number, swing: number, rnd: () => number) {
  let later: { at: number; note: Note }[] = [];
  return () => {
    const notes: Note[] = [], waiting = later;
    later = [];
    /** `late` is for whoever plays by hand. Every second semiquaver leans back by `swing`. */
    const add = (by: Note['by'], at: number, pitch: number, level: number, length = 1, late = 0) => {
      const whole = Math.floor(at + 1e-6), lean = whole % 2 ? swing : 0;
      const note = { at: Math.max(0, at * step + lean + late * rnd() + (rnd() - 0.5) * 0.004), by, pitch, level: level * (0.92 + rnd() * 0.16), length: Math.max(0.05, length * step * 0.96) };
      if (at < steps) notes.push({ ...note, at: Math.min(note.at, steps * step - 0.001) }); else later.push({ at: at - steps, note });
    };
    /** Echoes from the bar before are let in only if they belong to the chord that is there now. */
    const settle = (pad: number[], bass: number) => { const fits = new Set([...pad, bass].map((n) => n % 12)); for (const { at, note } of waiting) if (fits.has(note.pitch % 12)) add(note.by, at,
      note.pitch, note.level, note.length / step); };
    /** One character per semiquaver: `x` full, `o` softer, `-` a ghost. */
    const beat = (by: Drum, pattern: string, level: number, pitch = 0) => { for (let i = 0; i < pattern.length; i++) if (pattern[i] !== '.') add(by, i, pitch,
      level * (pattern[i] === 'x' ? 1 : pattern[i] === 'o' ? 0.6 : 0.3)); };
    return { notes, add, settle, beat };
  };
}
