/** The logo as SVG. The bit comes from the models of the game, so it is the same character people play with. */
import * as THREE from 'three';
import { COLORS } from '@bitlets/shared';
import { BODY, bodyModel, eyesModel } from '../../client/src/render/models.ts';
import { PALETTE } from '../../client/src/render/palette.ts';

const INK = PALETTE.ink, SUN = new THREE.Vector3(-0.42, 0.62, 0.95).normalize(), WARM = new THREE.Color(1.06, 1.02, 0.97), COOL = new THREE.Color(0.68, 0.6, 0.8), SHINE = new THREE.Color('#fff3dc');
/** Outlines of Titan One, by Rodrigo Fuenzalida, under the SIL Open Font License. A thousand units are the size of the letter. */
const LETTERS: Record<string, string> = {
  B: 'M343 0L124 0Q74 0 57 -7Q40 -14 40 -29L40 -672Q40 -720 329 -720Q495 -720 558 -688Q622 -655 640 -604Q650 -574 650 -534Q650 -456 624 -417Q597 -378 566 -373Q613 -363 644 -327Q675 -291 675 -205Q675 -105 614 -57Q561 -15 452 -4Q406 0 343 0ZM344 -436Q395 -436 395 -504Q395 -538 382 -554Q368 -571 351 -571L319 -571L319 -436ZM319 -149L344 -149Q395 -149 395 -217Q395 -251 382 -267Q368 -284 351 -284L319 -284Z',
  ı: 'M306 -534L306 -24Q306 -13 249 -6Q191 0 131 0Q70 0 53 -5Q35 -11 35 -24L35 -516Q35 -538 92 -559Q149 -580 215 -580Q306 -580 306 -534Z',
  t: 'M346 8Q282 8 240 0Q198 -9 160 -34Q87 -83 87 -238L87 -394L37 -394Q26 -394 18 -417Q10 -440 10 -480Q10 -520 23 -550Q35 -581 55 -581L87 -581L87 -702Q87 -733 148 -752Q208 -771 266 -771Q357 -771 357 -726L357 -581L431 -581Q457 -581 457 -506Q457 -457 446 -425Q434 -394 416 -394L357 -394L357 -211Q357 -184 380 -172Q403 -161 421 -161Q438 -161 442 -144Q446 -127 446 -93Q446 -26 428 -9Q410 8 346 8Z',
  l: 'M305 -734L305 -24Q305 -13 248 -6Q191 0 131 0Q70 0 53 -5Q35 -11 35 -24L35 -716Q35 -738 92 -759Q148 -780 213 -780Q305 -780 305 -734Z',
  e: 'M298 -226Q298 -161 360 -161Q396 -161 454 -185Q512 -210 515 -210Q534 -210 565 -153Q596 -96 596 -69Q596 -30 516 -10Q436 10 360 10Q283 10 232 -2Q180 -14 148 -32Q115 -51 91 -78Q66 -105 54 -129Q42 -154 35 -184Q25 -228 25 -275Q25 -457 120 -526Q167 -561 225 -575Q283 -589 362 -589Q615 -589 615 -413Q615 -226 331 -226ZM296 -372L296 -306Q325 -306 344 -329Q362 -352 362 -385Q362 -445 331 -445Q296 -445 296 -372Z',
  s: 'M307 9Q141 9 64 -23Q25 -40 25 -56Q25 -97 49 -152Q73 -207 91 -207Q101 -207 159 -185Q216 -163 256 -163Q295 -163 308 -168Q320 -173 320 -187Q320 -202 300 -210Q280 -219 250 -222Q220 -225 186 -234Q151 -243 121 -257Q91 -271 71 -303Q51 -336 51 -373Q51 -411 53 -429Q55 -448 70 -481Q84 -515 111 -536Q137 -557 193 -574Q248 -591 317 -591Q386 -591 433 -586Q479 -582 506 -575Q532 -568 549 -559Q578 -544 578 -526Q578 -487 550 -436Q522 -385 506 -385Q489 -385 434 -402Q379 -420 353 -420Q311 -420 311 -396Q311 -381 340 -373Q368 -366 408 -358Q448 -350 489 -335Q529 -321 558 -283Q586 -245 586 -187Q586 9 307 9Z',
};
/** Where each letter starts. The i has no dot: the bit is the dot. */
const WORD: [letter: string, x: number][] = [['B', 0], ['ı', 705], ['t', 1045], ['l', 1527], ['e', 1867], ['t', 2507], ['s', 2989]];
const EDGE = 75;

interface Pose { yaw: number; pitch: number; /** Size of the eyes, how far apart and how high. */ eye: number; gap: number; up: number }
const LARGE: Pose = { yaw: 0.32, pitch: 0.2, eye: 1.5, gap: 1, up: 0.12 };
/** Looks straight ahead with bigger eyes, for sizes where little else can be seen. */
const SMALL: Pose = { yaw: 0.06, pitch: 0.12, eye: 2, gap: 0.86, up: 0.08 };

const n = (v: number) => String(Math.round(v * 10) / 10);
const triangle = (g: THREE.BufferGeometry, i: number, m: THREE.Matrix4) => [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i + k).applyMatrix4(m)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** The bit in two parts: the ink around it and the bit itself. `k` is its size and `edge` the width of the ink. */
function bit(x: number, y: number, k: number, edge: number, o: Pose): [ink: string, body: string] {
  const view = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.pitch, o.yaw, 0)), g = bodyModel('cube'), tints = g.attributes.color as THREE.BufferAttribute, faces: string[] = [], paths: string[] = [];
  for (let i = 0; i < tints.count; i += 3) {
    const t = triangle(g, i, view), face = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize(); if (!(face.z > 0.001)) continue;
    const lit = Math.max(0, face.dot(SUN)), c = new THREE.Color(tints.getX(i), tints.getY(i), tints.getZ(i)).multiply(new THREE.Color(COLORS[0])).multiply(COOL.clone().lerp(WARM, Math.min(1, lit * 0.85 + (face.y + 1) * 0.09)));
    if (lit > 0.86) c.lerp(SHINE, (lit - 0.86) * 1.9);
    const d = `M${t.map((v) => `${n(x + v.x * k)} ${n(y - v.y * k)}`).join('L')}Z`, tint = `#${c.getHexString()}`;
    // The line of its own colour hides the seams between triangles.
    paths.push(d); faces.push(`<path d="${d}" fill="${tint}" stroke="${tint}" stroke-width="${n(k * 0.014)}" stroke-linejoin="round"/>`);
  }
  // Seen from the front an eye is an ellipse, and so is its glint. In the model they are the dark triangles and the white ones.
  const [forward, , tilt] = BODY.cube.face, place = new THREE.Matrix4().compose(new THREE.Vector3(0, o.up, forward + 0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, 0, 0)), new THREE.Vector3(o.eye * o.gap, o.eye, o.eye)).premultiply(view), e = eyesModel('dots', 'calm'), light = e.attributes.color as THREE.BufferAttribute;
  for (const white of [false, true]) for (const side of [-1, 1]) {
    const box = new THREE.Box2(); for (let i = 0; i < light.count; i += 3) if (light.getX(i) > 0.9 === white && Math.sign((e.attributes.position as THREE.BufferAttribute).getX(i)) === side) for (const v of triangle(e, i, place)) box.expandByPoint(new THREE.Vector2(v.x, v.y));
    const at = box.getCenter(new THREE.Vector2()), size = box.getSize(new THREE.Vector2());
    faces.push(`<ellipse cx="${n(x + at.x * k)}" cy="${n(y - at.y * k)}" rx="${n((size.x / 2) * k)}" ry="${n((size.y / 2) * k)}" fill="${white ? '#fff' : INK}"/>`);
  }
  return [`<path d="${paths.join('')}" fill="${INK}" stroke="${INK}" stroke-width="${n(edge * 2)}" stroke-linejoin="round"/>`, faces.join('')];
}
const svg = (x: number, y: number, w: number, h: number, inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">${inside}</svg>\n`;

/** The name, with a bit for the dot of the i. */
export function logo(): string {
  const text = WORD.map(([c, x]) => `<path transform="translate(${x})" d="${LETTERS[c]}"/>`).join(''), [ink, body] = bit(877, -835, 195, EDGE, LARGE);
  // The rectangle fills the small gaps that the edges leave between letters.
  return svg(-50, -1116, 3720, 1222, `<title>Bitlets</title><g fill="${INK}" stroke="${INK}" stroke-width="${EDGE * 2}" stroke-linejoin="round">${text}<path d="M200-500H3400V-60H200Z"/></g>${ink}<g fill="#fff">${text}</g>${body}`);
}
/** Only the bit. */
export const symbol = () => svg(0, 0, 512, 512, `<title>Bitlets</title>${bit(256, 256, 206, 28, LARGE).join('')}`);
/** For the tabs of the browser. */
export const icon = () => svg(0, 0, 512, 512, `<title>Bitlets</title>${bit(256, 256, 216, 32, SMALL).join('')}`);
/** For the screen of a phone, which cuts the corners in its own way. */
export const tile = () => svg(0, 0, 512, 512, `<title>Bitlets</title><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#ffd98a"/><stop offset="1" stop-color="#ffb98a"/></linearGradient><path d="M0 0H512V512H0Z" fill="url(#sky)"/>${bit(256, 256, 152, 22, LARGE).join('')}`);
/** All of it on a light and a dark background, for `docs/brand.md`. */
export function sheet(): string {
  const put = (picture: string, x: number, y: number, w: number, h: number) => picture.trim().replace(/^<svg ([^>]*?) width="\d+" height="\d+">/, `<svg $1 x="${x}" y="${y}" width="${w}" height="${h}">`);
  const half = (x: number, back: string) => `<path d="M${x} 0H${x + 600}V460H${x}Z" fill="${back}"/>${put(logo(), x + 75, 50, 450, 148)}${put(symbol(), x + 75, 250, 160, 160)}${[64, 32, 16].map((size, i) => put(icon(), x + [290, 390, 455][i]!, 330 - size / 2, size, size)).join('')}`;
  return svg(0, 0, 1200, 460, half(0, '#fffaf4') + half(600, INK));
}
