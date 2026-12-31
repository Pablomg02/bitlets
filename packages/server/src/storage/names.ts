const NAME = /^[\p{L}\p{N}_-]{3,16}$/u;
/** Whether some account may have this name. What the rules of today would refuse still gets its owner in. */
export const isName = (n: unknown): n is string => typeof n === 'string' && NAME.test(n);

/** Letters that take up room and show nothing. */
const HIDDEN = /\p{Default_Ignorable_Code_Point}/u;
/** With Latin letters, only the scripts that people do mix with them. The rest have letters that are drawn the same, and nobody would see which is which. */
const LATIN = /\p{Script=Latin}/u, STRANGER_TO_LATIN = /[^\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\p{Script=Common}]/u;
/**
 * Whether someone may take this name from now on, or play with it as a guest. Written in its plain form it also has to be a name: some single letters stand for a
 * whole sentence, and would cover the screens of the others.
 */
export function isNewName(n: unknown): n is string {
  if (!isName(n) || HIDDEN.test(n)) return false;
  const plain = n.normalize('NFKC'); return isName(plain) && !(LATIN.test(plain) && STRANGER_TO_LATIN.test(plain));
}

/** The same letter in capitals or not. Going through the capital first also joins the ones that share it, such as σ and ς, or ß and ss. */
const fold = (c: string) => c.toUpperCase().toLowerCase();
/**
 * Letters that are drawn like a Latin one or a number, small or as a capital, and what they pass for. The two forms go together, because a name is the same in capitals.
 * That is also why i, l and 1 are all the same: a capital i is drawn like a small L. Ian and Lan cannot both exist, which is a small price.
 */
const LOOKS = new Map(Object.entries({
  a: 'аαɑᴀ', b: 'вьβʙ', c: 'сϲᴄ', d: 'ԁᴅ', e: 'еεᴇ', f: 'ϝꜰ', g: 'ԍɡɢ', h: 'нһηʜ', j: 'јϳᴊ', k: 'кκᴋ', l: 'i1іιɪɩİӏǀʟ', m: 'мμᴍ', n: 'пνɴ', o: '0оοօᴏ', p: 'рρᴘ', q: 'ԛ', r: 'ʀ', s: 'ѕꜱտ', t: 'тτᴛ', u: 'սᴜ', v: 'ѵᴠ',
  w: 'ԝωᴡ', x: 'хχ', y: 'уүυγʏ', z: 'ζᴢ', ë: 'ё', ï: 'ї', 3: 'зӡ', 6: 'б',
}).flatMap(([plain, drawn]) => [...drawn].map((c) => [fold(c), plain] as const)));
/**
 * What two names have in common when people would take one for the other: the same but for capitals, accents included, for the way each letter is written, or for
 * letters of other scripts. Only one account can take the names with the same key. The database keeps it, and looks at all of them again when the server starts.
 */
export const nameKey = (name: string) => [...name.normalize('NFKC')].map((c) => LOOKS.get(fold(c)) ?? fold(c)).join('');
