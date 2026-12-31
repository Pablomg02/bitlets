import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SUGGESTION, cleanSuggestion, lengthOf, suggestionProblem } from '../src/suggestion.ts';

const problem = (text: unknown) => suggestionProblem(cleanSuggestion(text));
const LONG = `Llevo una semana jugando con mis hermanos y se me han ocurrido varias cosas. La primera es que la isla se queda pequeña cuando entra mucha gente: molaría tener cuevas debajo del suelo, con agua, estalactitas y algún bicho raro que
  viva allí. También echo en falta un barco para rodear la costa sin cruzarme siempre con los mismos bots. Otra idea: dejar notas pintadas en las paredes, aunque solo sean dibujos, porque así podríamos avisar de trampas o engañar al siguiente. En cuanto a las
  armas, el rayo me parece demasiado fuerte de lejos y la escopeta floja incluso pegado a alguien. Me encantaría además ver repeticiones cortas después de cada muerte, saber quién disparó y desde dónde, y poder compartirlas fuera del juego. Por último, faltan
  opciones para daltónicos: confundo el verde de los parches con el marrón del fondo, sobre todo por la noche. Gracias por hacerlo gratis, se nota el cariño que hay detrás, seguid así muchos años y contad conmigo para probar versiones nuevas cuando queráis`.replace(/\s+/g, ' ');
/** Text with sense and that many characters. */
const ofLength = (n: number) => LONG.slice(0, n - 1).trimEnd().padEnd(n, '!');

test('a suggestion has from 20 to 1,000 characters, both included', () => {
  for (const [n, expected] of [[SUGGESTION.least - 1, 'too_short'], [SUGGESTION.least, null], [500, null], [SUGGESTION.most, null], [SUGGESTION.most + 1, 'too_long']] as const) { assert.equal(lengthOf(ofLength(n)), n); assert.equal(problem(ofLength(n)), expected, String(n)); }
});

test('gaps and characters that nobody sees do not make it longer', () => {
  for (const text of ['', ' '.repeat(50), 'mapa\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\n\nnuevo', `mapa${' '.repeat(40)}nuevo`, `mapa${'\u0000\u0007\u202e'.repeat(20)}nuevo`, null, undefined, 7, {}, ['a map with caves and a boat']]) assert.equal(problem(text), 'too_short');
  assert.equal(problem(`Mapas y bots${'\u200b'.repeat(20)}`), 'too_short'); assert.equal(cleanSuggestion(`a map${[...'obey'].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('')} 👩‍🚀`), 'a map 👩‍🚀', 'nothing is hidden, and emojis stay whole');
  assert.equal(cleanSuggestion('  One idea:\r\n\r\n\r\n\r\n a\tboat \u001b[31m \n with  oars\u202e \ud800'), 'One idea:\n\na boat [31m\nwith oars');
  const once = cleanSuggestion(' a \r\n\r\n b \u0000 \n\n\n c \u2028 d'); assert.equal(cleanSuggestion(once), once, 'cleaning it again changes nothing');
});

test('an emoji counts as one, and the longest text fits in a request in any alphabet', () => {
  assert.equal(lengthOf('🚤🚤'), 2);
  for (const c of ['a', '"', 'ñ', '武', '🚤', '\n']) assert.ok(new TextEncoder().encode(JSON.stringify({ text: cleanSuggestion(`x${c.repeat(SUGGESTION.most - 2)}x`), as: '🚤'.repeat(16) })).length <= 4096, JSON.stringify(c));
});

test('ideas are welcome in any language, with slang, typos and abbreviations', () => {
  for (const text of [
    'Pondría un mapa más grande con cuevas', 'the raygun is too strong, please nerf it', 'Que se pueda jugar con mando estaría genial', 'Más armas!!! una katana por ejemplo', 'No me gusta que el ganso ataque sin avisar',
    'plz add pvp 1v1 tdm and ctf thx', 'kiero k aya un modo por ekipos xfa', 'xq no poneis tb 1v1 pls q mola', 'pls nerf rpg n smg dmg thx bro', 'hw abt vhcls w/ guns tht cn fly', 'jajajaja muy bueno el juego, más mapas', 'nooooooo pongan mas armas porfavor',
    'El juego va lento en mi móvil (Samsung A12), 15 fps', 'Bug: 1) entro 2) muero 3) pantalla negra', 'WASD keys dont work on azerty kbd', 'Support for AZERTY and QWERTZ keyboards', 'Let me remap WASD, CTRL and SHIFT', 'Mehr Schwerter und bessere Wertung', 'Controllerunterstützung!', 'hdr mode, 144fps cap, fsr/dlss, ssr', 'Añadid multijugador cooperativo', 'wifi drops => me saca del server siempre',
    'Ich möchte mehr Waffen und eine größere Karte', 'Mehr Geschwindigkeitsbegrenzungsschilder bitte sehr', 'J’aimerais pouvoir jouer en équipe avec mes amis', 'Chciałbym więcej broni i większą mapę, dzięki', 'Víc zbraní, prosím, a čtvrtá mapa', 'Daha fazla silah ve daha büyük harita lütfen', 'Thêm nhiều vũ khí và bản đồ lớn hơn nhé',
    'Добавьте больше оружия и новую карту', 'もっと武器を追加してください、お願いします、地図も', '请增加更多的武器和更大的地图，谢谢你们的努力工作和游戏', '더 많은 무기와 더 큰 지도를 추가해 주세요', 'أضف المزيد من الأسلحة وخريطة أكبر', 'अधिक हथियार और एक बड़ा नक्शा जोड़ें', 'กรุณาเพิ่มอาวุธและแผนที่ใหม่ให้มากขึ้น',
  ]) assert.equal(problem(text), null, text);
});

test('what is clearly not a sentence is refused', () => {
  for (const text of [
    'asdfasdf asdfasdf asdfasdf', 'jksdhfkjsdhf ksjdhfkjsdhf', 'sdkfj lwkej rlkwj erlkj wlkej', 'fjdksla fjdksla fjdksl afjdksl', 'ksjdf hskjdfh skdjfh ksjdhf', 'qwertyuiopasdfghjklñ', 'qwertyuiop qwertyuiop qwerty',
    'a'.repeat(40), 'jajajajajajajajajajajaja', '1234567890 1234567890 12', '!!!!!!!!!??????????!!!!!!', '🚤'.repeat(30), '武'.repeat(30), 'hola hola hola hola hola hola', 'the best the best the best the best the best',
  ]) assert.equal(problem(text), 'nonsense', text);
});

test('looking at the longest text takes no time that a match could notice', () => {
  for (const text of ['a', 'ab ', 'bcdfg', '武', ' \n', 'aeiou', 'qwer ']) { const long = text.repeat(4096 / text.length), start = performance.now(); for (let i = 0; i < 20; i++) problem(long); assert.ok((performance.now() - start) / 20 < 5, text); }
});
