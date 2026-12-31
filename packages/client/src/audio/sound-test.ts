/** The page behind sound-test.html. Every button sends what the server would send, so it tests the same path as the game. */
import { type FxEvent, WEAPONS, type Weapon, type WeaponId, secondsFor } from '@bitlets/shared';
import { type UiSound, createAudio } from './index.ts';
import type { MusicPlace } from './music.ts';
import { renderSound } from './render.ts';
import { type Season, seasonOf } from './song.ts';
import type { SoundName } from './sounds.ts';

const audio = createAudio();
let distance = 0, pan = 0, shooter = 0, timers: number[] = [];

interface Place { distance?: number; pan?: number }
/** Only the fields that sound uses: the rest of an event is for drawing. */
const send = (fx: { k: FxEvent['k']; [field: string]: unknown }, at: Place = {}) => audio.play({ x: 0, y: 0, ...fx } as unknown as FxEvent, at.distance ?? distance, at.pan ?? pan);
const later = (seconds: number, run: () => void) => { timers.push(window.setTimeout(run, seconds * 1000)); };
const times = (n: number, every: number, run: (i: number) => void) => { for (let i = 0; i < n; i++) if (every) later(i * every, () => run(i)); else run(i); };
const ui = (name: UiSound) => () => audio.ui(name);

/** Shots in a row, as far apart as in the game. */
const volley = (w: WeaponId, n: number, at?: Place) => { for (let i = 1; i <= n; i++) later(secondsFor(w, i), () => { shooter++; const o = shooter; times((WEAPONS[w] as Weapon).pellets ?? 1, 0, () => send({ k: 'shot', w, o }, at)); }); };

const EVENTS = {
  knife: (at) => send({ k: 'slash' }, at),
  pistol: (at) => send({ k: 'shot', w: 'pistol', o: 1 }, at),
  shotgun: (at) => { shooter++; times(WEAPONS.shotgun.pellets, 0, () => send({ k: 'shot', w: 'shotgun', o: shooter }, at)); },
  rifle: (at) => times(9, WEAPONS.rifle.cooldown, () => send({ k: 'shot', w: 'rifle', o: 1 }, at)),
  reload: (at) => send({ k: 'reload', o: 1 }, at),
  sniper: (at) => send({ k: 'shot', w: 'sniper', o: 1 }, at),
  smg: (at) => volley('smg', 14, at), double: (at) => volley('double', 2, at), burst: (at) => volley('burst', 6, at),
  raygun: (at) => send({ k: 'beam', o: 1 }, at),
  freezer: (at) => volley('freezer', 6, at), freeze: (at) => send({ k: 'freeze', o: 1 }, at),
  laser: (at) => { for (let i = 0; i < 24; i++) later(i * WEAPONS.laser.cooldown, () => send({ k: 'ray', o: 1, r: Math.min(10, Math.round((i * WEAPONS.laser.cooldown * 10) / WEAPONS.laser.heat.seconds)) }, at)); },
  dash: (at) => { shooter++; const o = shooter; times(6, 0.03, () => send({ k: 'ghost', o }, at)); },
  cloak: (at) => times(7, 0, () => send({ k: 'puff', x: Math.random() * 44 - 22, y: Math.random() * 44 - 22 }, at)),
  hook: (at) => send({ k: 'hook', o: 1 }, at),
  pulse: (at) => send({ k: 'ring', r: 170, wide: 1 }, at),
  guard: (at) => send({ k: 'guard' }, at),
  pry: (at) => { times(4, 0.5, () => send({ k: 'pry' }, at)); later(2, () => send({ k: 'lid' }, at)); },
  lid: (at) => send({ k: 'lid' }, at),
  call: (at) => send({ k: 'call' }, at),
  meteor: (at) => send({ k: 'meteor', r: 62 }, at),
  frost: (at) => send({ k: 'frost', r: 110, o: 1 }, at),
  impact: (at) => send({ k: 'spark' }, at),
  hurt: (at) => send({ k: 'hurt', n: 15 }, at),
  gone: (at) => send({ k: 'boom', r: 34 }, at),
  blast: (at) => { send({ k: 'boom', r: 64 }, at); send({ k: 'ring', r: 130, wide: 1 }, at); },
  blip: (at) => send({ k: 'ring', r: 50 }, at),
  firewall: (at) => { send({ k: 'warn', r: 150 }, at); later(0.9, () => send({ k: 'ring', r: 150, wide: 1 }, at)); },
  goose: (at) => send({ k: 'warn', r: 60 }, at),
  coin: ui('coin'), buy: ui('buy'), take: ui('take'), denied: ui('denied'), upload: ui('upload'), deleted: ui('deleted'),
} satisfies Record<SoundName, (at?: Place) => void>;

const GROUPS: [string, [SoundName, string, string][]][] = [
  ['Weapons', [
    ['knife', 'Knife', 'A swing'], ['pistol', 'Pistol', 'One shot'], ['shotgun', 'Shotgun', 'Many pellets, one sound'],
    ['rifle', 'Rifle', 'A burst'], ['raygun', 'Raygun', 'One beam'], ['sniper', 'Sniper rifle', 'One shot, from far away'], ['reload', 'Reload', 'A new magazine'],
    ['smg', 'Machine pistol', 'Half a magazine'], ['double', 'Double barrel', 'Both barrels'], ['burst', 'Burst rifle', 'Two bursts'], ['freezer', 'Freezer', 'Six shots, enough to freeze'], ['freeze', 'Frozen', 'Somebody stops on the spot'], ['laser', 'Laser', 'Getting hotter on the same target'],
  ]],
  ['Abilities', [
    ['dash', 'Dash', 'A burst of speed'], ['cloak', 'Cloak', 'Fading from view'], ['hook', 'Hook', 'Thrown'],
    ['pulse', 'Pulse', 'A shockwave that pushes'], ['guard', 'Shield hit', 'A shot that does nothing'], ['meteor', 'Meteor', 'Falling, then the blow'], ['frost', 'Frost grenade', 'Thrown, then the ice'],
  ]],
  ['Hits', [
    ['impact', 'Bullet impact', 'On a wall or a body'], ['hurt', 'Damage', 'Someone is hurt'], ['gone', 'Deleted', 'A bit or a bug'],
    ['blast', 'Bomb vest', 'The biggest explosion'], ['blip', 'Small ring', 'Consumables, blinks and arrivals'],
  ]],
  ['Boxes', [['pry', 'Opening a box', 'Two seconds of it, and it opens'], ['lid', 'Opened', 'The lid gives way']]],
  ['Bugs', [['call', 'The miner', 'It calls for help'], ['firewall', 'The Firewall', 'Warning, then the blow'], ['goose', 'The Goose', 'It is about to bite']]],
  ['Tokens and menus', [
    ['coin', 'Token', 'Press quickly: the pitch climbs'], ['buy', 'Purchase', 'From a machine'], ['take', 'Take', 'A weapon or an ability'],
    ['denied', 'Not possible', 'Not enough tokens'], ['upload', 'Uploaded', 'You left with everything'], ['deleted', 'You are deleted', 'You lost everything'],
  ]],
];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => { const e = document.createElement(tag); e.className = className; e.textContent = text; return e; };
const pads = new Map<SoundName, HTMLElement>();
const stop = () => { timers.forEach(clearTimeout); timers = []; };

function press(name: SoundName, at?: Place) {
  EVENTS[name](at);
  const pad = pads.get(name)!;
  pad.classList.remove('lit'); void pad.offsetWidth; pad.classList.add('lit');
}

/** Twelve seconds of a match. */
function fight() {
  stop();
  const at = (t: number, name: SoundName, place: Place = { distance: 0, pan: 0 }) => later(t, () => press(name, place));
  const them = { distance: 180, pan: 0.3 }, bug = { distance: 120, pan: -0.4 };
  for (let i = 0; i < 5; i++) at(i * 0.14, 'coin');
  at(1.1, 'pistol'); at(1.22, 'impact', them); at(1.46, 'pistol'); at(1.56, 'hurt', them); at(1.82, 'pistol'); at(1.92, 'guard', them);
  at(2.3, 'dash'); at(2.7, 'rifle', { distance: 260, pan: 0.6 }); at(3, 'hurt'); at(3.25, 'hurt');
  at(3.6, 'shotgun'); at(3.68, 'hurt', them); at(4.5, 'raygun'); at(4.65, 'gone', them);
  for (let i = 0; i < 7; i++) at(5.4 + i * 0.1, 'coin');
  at(6.3, 'take'); at(6.9, 'firewall', bug); at(8.5, 'goose', { distance: 60, pan: 0.5 }); at(9.2, 'knife'); at(9.28, 'hurt', { distance: 60, pan: 0.4 });
  at(9.9, 'blast', { distance: 60, pan: 0.2 }); at(11.2, 'upload');
}

function crowd() {
  stop();
  const guns = ['pistol', 'rifle', 'shotgun', 'raygun'] as const;
  for (let i = 0; i < 40; i++) {
    const at = { distance: Math.random() * 900, pan: Math.random() * 2 - 1 }, w = guns[i % 4];
    if (w === 'raygun') send({ k: 'beam', o: i }, at); else send({ k: 'shot', w, o: 1000 + shooter++ }, at);
  }
}

function draw(canvas: HTMLCanvasElement, x: Float32Array, rate: number) {
  const w = (canvas.width = 260), h = (canvas.height = 64), g = canvas.getContext('2d')!, bars = 65, step = (1.4 * rate) / bars;
  g.fillStyle = getComputedStyle(canvas).color;
  for (let i = 0; i < bars; i++) {
    let peak = 0;
    for (let j = Math.floor(i * step); j < (i + 1) * step && j < x.length; j++) peak = Math.max(peak, Math.abs(x[j]));
    const tall = Math.max(peak > 0.002 ? 2 : 0, Math.sqrt(peak) * h);
    g.fillRect(i * 4, (h - tall) / 2, 2.6, tall);
  }
}

const waves: (() => void)[] = [];
for (const [title, sounds] of GROUPS) {
  const row = el('div', 'row');
  for (const [name, label, hint] of sounds) {
    const pad = el('button', 'pad'), wave = el('canvas');
    pad.append(el('strong', '', label), el('span', '', hint), wave);
    pad.onclick = () => press(name);
    pads.set(name, pad); row.append(pad);
    waves.push(() => draw(wave, renderSound(name, 0, 24000), 24000));
  }
  $('board').append(el('h2', '', title), row);
}
const next = () => { waves.splice(0, 2).forEach((w) => w()); if (waves.length) requestAnimationFrame(next); };
next();

const slider = (id: string, run: (v: number) => string) => { const input = $<HTMLInputElement>(id), show = $(`${id}-value`); input.oninput = () => { show.textContent = run(+input.value); }; show.textContent = run(+input.value); };
slider('volume', (v) => { audio.setVolume(v / 100); return `${v}%`; });
slider('music', (v) => { audio.setMusicVolume(v / 100); return `${v}%`; });
slider('distance', (v) => { distance = v * 40; return `${v} m`; });
slider('pan', (v) => { pan = v / 100; return v ? `${Math.abs(v)}% ${v < 0 ? 'left' : 'right'}` : 'centre'; });
for (const gesture of ['pointerdown', 'pointerup', 'keydown']) addEventListener(gesture, () => audio.unlock(), true);
$('fight').onclick = fight;
$('crowd').onclick = crowd;

let place: MusicPlace = 'off', season: Season = seasonOf(new Date());
/** One button of each group is down at a time, and any of them starts the music. */
function tune(nextPlace: MusicPlace, nextSeason: Season) {
  place = nextPlace; season = nextSeason;
  audio.music(place, season);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-season]')) b.setAttribute('aria-pressed', String(b.dataset.season === season));
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-place]')) b.setAttribute('aria-pressed', String(b.dataset.place === place));
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-season]')) b.onclick = () => tune(place === 'off' ? 'menu' : place, b.dataset.season as Season);
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-place]')) b.onclick = () => tune(b.dataset.place as MusicPlace, season);
tune('off', season);
