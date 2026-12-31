/** What a player can suggest: how long it may be, and whether it says anything at all. The form and the server ask the same questions. */
export const SUGGESTION = { least: 20, most: 1000, /** An idea is deleted when it is this old, read or not. */ days: 365 } as const;
export type SuggestionProblem = 'too_short' | 'too_long' | 'nonsense';

/** The text as it is kept: without invisible characters, and with no more gaps than it needs. */
export function cleanSuggestion(text: unknown): string {
  if (typeof text !== 'string') return '';
  // Apart from tabs and line breaks, control characters mean nothing here. Neither do halves of a character. The rest cannot be
  // seen, and could hide something from whoever reads it or reverse its direction. Joiners stay: emojis and some languages need them.
  return text.replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/(?![\n\t])\p{Cc}|\p{Cs}|[\u00ad\u200b\u2060\ufeff\u202a-\u202e\u2066-\u2069\u{e0000}-\u{e007f}]/gu, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Counts what people see as letters more or less, and not what they take up: an emoji is not two. */
export const lengthOf = (text: string) => [...text].length;

/** Takes text that is already clean. */
export function suggestionProblem(text: string): SuggestionProblem | null {
  const n = lengthOf(text);
  return n < SUGGESTION.least ? 'too_short' : n > SUGGESTION.most ? 'too_long' : isNonsense(text) ? 'nonsense' : null;
}

/** Keys that are next to each other, as they come out when someone hits the keyboard. */
const ROWS = /asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|zxcv|xcvb|cvbn|vbnm|uiop|fdsa|gfds|lkjh|kjhg|poiu|rewq/;
/** Names of keys and keyboards look like that too, and people ask for them. */
const KEYS = /^(qwerty|qwertz|azerty|dvorak|wasd|zqsd|ctrl|shift|numpad|joystick)$/;
/**
 * Whether it is clearly not a sentence in any language. There is no dictionary, because it would refuse other languages, slang and typos. What it lets through can be
 * discarded by whoever reads it, and what it stops is lost: so when in doubt, it is not nonsense.
 */
export function isNonsense(text: string): boolean {
  const lower = text.normalize('NFKC').toLowerCase(), all = [...lower.replace(/\s/g, '')], letters = all.filter((c) => /[\p{L}\p{M}]/u.test(c));
  if (letters.length < all.length / 2 || new Set(letters).size < 7) return true;
  const words = lower.match(/[\p{L}\p{M}]+/gu) ?? [];
  if (words.length >= 6 && new Set(words).size < words.length * 0.35) return true;
  // The rest is about how words are written, and only holds for the Latin alphabet.
  if (letters.filter((c) => /\p{Script=Latin}|\p{M}/u.test(c)).length < letters.length * 0.8) return false;
  // Short words are left out, because half of them are abbreviations: "plz add pvp and tdm" is a good idea.
  const long = words.map((w) => w.normalize('NFD').replace(/\p{M}/gu, '')).filter((w) => w.length > 3 && !KEYS.test(w)), joined = long.join('');
  // Every language written with it has more vowels than this. Hitting keys at random gives fewer.
  if (long.length > 2 && (joined.match(/[aeiouyıæøœə]/g) ?? []).length < joined.length * 0.25) return true;
  const odd = long.filter((w) => /[^aeiouyıæøœə]{6}|[aeiou]{5}|(.)\1{4}/.test(w) || !/[aeiouyıæøœə]/.test(w) || ROWS.test(w));
  return odd.length > (words.length > 1 ? 1 : 0) && odd.length > long.length * 0.4;
}
