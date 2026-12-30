/** The page behind sound-test.html: compare the sound directions, pick a favourite for each sound and copy the result. */
import { createEngine, renderSound } from './engine.ts';
import { arcade } from './kits/arcade.ts';
import { arena } from './kits/arena.ts';
import { digital } from './kits/digital.ts';
import { toy } from './kits/toy.ts';
import { type Kit, type SoundName, COIN_STEPS, SOUND_NAMES } from './sounds.ts';

const KITS = {
  arcade: { kit: arcade, title: 'Arcade', about: 'Pulse waves and chip noise. A console from 1988.' },
  toy: { kit: toy, title: 'Toy box', about: 'Corks, wood, rubber and a kalimba. Soft and round.' },
  digital: { kit: digital, title: 'Digital', about: 'FM, glitches and dropped samples. How an AI hears a fight.' },
  arena: { kit: arena, title: 'Arena', about: 'Crack, body and echo. The weight of a proper shooter.' },
} as const satisfies Record<string, { kit: Kit; title: string; about: string }>;
type KitId = keyof typeof KITS;
const KIT_IDS = Object.keys(KITS) as KitId[];

const GROUPS: [string, [SoundName, string, string][]][] = [
  ['Weapons', [
    ['knife', 'Knife', 'Every swing'], ['pistol', 'Pistol', 'The starting weapon'], ['shotgun', 'Shotgun', 'Slow and heavy'],
    ['rifle', 'Rifle', 'Twelve a second: the pad plays a burst'], ['raygun', 'Raygun', 'The most expensive one'],
  ]],
  ['Abilities', [
    ['dash', 'Dash', 'A quick burst of speed'], ['cloak', 'Cloak', 'Fading from view'], ['hook', 'Hook', 'Thrown and caught'],
    ['pulse', 'Pulse', 'A shockwave that pushes'], ['guard', 'Shield hit', 'A shot that does nothing'],
  ]],
  ['Hits', [
    ['impact', 'Bullet impact', 'On a wall or a body'], ['hurt', 'Damage', 'Someone is hurt'], ['gone', 'Bit deleted', 'Someone else is deleted'],
    ['blast', 'Bomb vest', 'The biggest explosion'], ['blip', 'Small ring', 'Patches, blinks and arrivals'],
  ]],
  ['Big bugs', [
    ['firewall', 'The Firewall', 'Warning: 0.9 seconds to get out'], ['goose', 'The Goose', 'It has seen you'],
  ]],
  ['Tokens and menus', [
    ['coin', 'Token', 'Press quickly: the pitch climbs'], ['buy', 'Purchase', 'From a machine'], ['take', 'Take', 'A weapon or an ability'],
    ['denied', 'Not possible', 'Not enough tokens'], ['upload', 'Uploaded', 'You left with everything'], ['deleted', 'You are deleted', 'You lost everything'],
  ]],
];

const STORE = 'bitlets-sound-picks';
const state: { picks: Partial<Record<SoundName, KitId>>; notes: string } = { picks: {}, notes: '' };
try { Object.assign(state, JSON.parse(localStorage.getItem(STORE) ?? '{}')); } catch { /* A broken save is the same as none. */ }

const engine = createEngine();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => { const e = document.createElement(tag); e.className = className; e.textContent = text; return e; };
const pads = new Map<string, HTMLElement>();
let distance = 0, pan = 0, streak = 0, lastCoin = 0, timers: number[] = [];

function sound(name: SoundName, id: KitId, more: { distance?: number; pan?: number; take?: number } = {}) {
  engine.play(name, KITS[id].kit[name], { distance, pan, ...more });
  const pad = pads.get(`${name}-${id}`);
  pad?.classList.remove('lit'); void pad?.offsetWidth; pad?.classList.add('lit');
}
const later = (seconds: number, run: () => void) => timers.push(window.setTimeout(run, seconds * 1000));
function stop() { timers.forEach(clearTimeout); timers = []; engine.stop(); }

function press(name: SoundName, id: KitId) {
  if (name === 'coin') { const now = performance.now(); streak = now - lastCoin < 800 ? Math.min(streak + 1, COIN_STEPS - 1) : 0; lastCoin = now; sound(name, id, { take: streak }); return; }
  stop();
  if (name === 'rifle') for (let i = 0; i < 9; i++) later(i * 0.085, () => sound(name, id));
  else sound(name, id);
}

/** Ten seconds of a match, so a direction can be judged as a whole. */
function fight(of: (name: SoundName) => KitId) {
  stop();
  const at = (t: number, name: SoundName, more = {}) => later(t, () => sound(name, of(name), more));
  for (let i = 0; i < 5; i++) at(i * 0.14, 'coin', { take: i });
  at(1.1, 'pistol'); at(1.22, 'impact', { distance: 200, pan: 0.3 }); at(1.46, 'pistol'); at(1.56, 'hurt', { distance: 180, pan: 0.3 }); at(1.82, 'pistol'); at(1.92, 'guard', { distance: 180, pan: 0.3 });
  at(2.3, 'dash');
  for (let i = 0; i < 9; i++) at(2.7 + i * 0.085, 'rifle', { distance: 260, pan: 0.6 });
  at(3.0, 'hurt'); at(3.25, 'hurt'); at(3.6, 'shotgun'); at(3.68, 'hurt', { distance: 90 }); at(4.5, 'raygun'); at(4.65, 'gone', { distance: 160, pan: 0.2 });
  for (let i = 0; i < 7; i++) at(5.4 + i * 0.1, 'coin', { take: i });
  at(6.3, 'take'); at(6.9, 'firewall', { distance: 120, pan: -0.4 }); at(7.8, 'pulse', { distance: 120, pan: -0.4 }); at(8.5, 'goose', { distance: 60, pan: 0.5 }); at(9.2, 'knife'); at(9.28, 'hurt', { distance: 60 });
  at(9.9, 'blast', { distance: 60, pan: 0.2 }); at(11.2, 'upload');
}

/** The kit with most picks fills the gaps of an unfinished mix. */
const favourite = () => KIT_IDS.toSorted((a, b) => count(b) - count(a))[0];
const count = (id: KitId) => Object.values(state.picks).filter((k) => k === id).length;
const summary = () => [
  'Bitlets sound picks',
  ...SOUND_NAMES.map((n) => `${n}: ${state.picks[n] ?? '-'}`),
  ...(state.notes.trim() ? [`notes: ${state.notes.trim()}`] : []),
].join('\n');

function refresh() {
  localStorage.setItem(STORE, JSON.stringify(state));
  for (const name of SOUND_NAMES) for (const id of KIT_IDS) {
    const on = state.picks[name] === id, cell = pads.get(`${name}-${id}`)!.parentElement!;
    cell.classList.toggle('picked', on);
    cell.querySelector('.pick')!.setAttribute('aria-pressed', String(on));
  }
  const done = Object.keys(state.picks).length;
  $('progress').textContent = `${done} of ${SOUND_NAMES.length} picked`;
  $<HTMLTextAreaElement>('result').value = summary();
}

function draw(canvas: HTMLCanvasElement, x: Float32Array) {
  const w = (canvas.width = 220), h = (canvas.height = 56), g = canvas.getContext('2d')!, seconds = 1.2, bars = 55;
  g.fillStyle = getComputedStyle(canvas).color;
  for (let i = 0; i < bars; i++) {
    const from = Math.floor((i / bars) * seconds * 24000), to = Math.floor(((i + 1) / bars) * seconds * 24000);
    let peak = 0;
    for (let j = from; j < to && j < x.length; j++) peak = Math.max(peak, Math.abs(x[j]));
    const tall = Math.max(peak > 0.002 ? 2 : 0, Math.sqrt(peak) * h);
    g.fillRect((i / bars) * w, (h - tall) / 2, 2.6, tall);
  }
}

function build() {
  const board = $('board'), head = el('div', 'row head');
  head.append(el('div'));
  for (const id of KIT_IDS) {
    const card = el('div', `card ${id}`), demo = el('button', 'demo', 'Play a fight'), all = el('button', 'all', 'Pick all');
    demo.onclick = () => fight(() => id);
    all.onclick = () => { for (const n of SOUND_NAMES) state.picks[n] = id; refresh(); };
    const actions = el('div', 'actions'); actions.append(demo, all);
    card.append(el('h2', '', KITS[id].title), el('p', '', KITS[id].about), actions);
    head.append(card);
  }
  board.append(head);
  const waves: (() => void)[] = [];
  for (const [title, sounds] of GROUPS) {
    board.append(el('h3', '', title));
    for (const [name, label, hint] of sounds) {
      const row = el('div', 'row'), about = el('div', 'about'), compare = el('button', 'compare', 'Compare');
      compare.setAttribute('aria-label', `Compare ${label} in all directions`);
      compare.onclick = () => { stop(); KIT_IDS.forEach((id, i) => later(i * (['upload', 'deleted', 'blast'].includes(name) ? 1.9 : 1.15), () => (name === 'rifle' ? Array.from({ length: 6 }, (_, j) => later(j * 0.085, () => sound(name, id))) : sound(name, id, name === 'coin' ? { take: 0 } : {})))); };
      const words = el('div'); words.append(el('strong', '', label), el('span', '', hint));
      about.append(words, compare);
      row.append(about);
      for (const id of KIT_IDS) {
        const cell = el('div', `cell ${id}`), pad = el('button', 'pad'), wave = el('canvas'), pick = el('button', 'pick', 'Pick');
        pad.setAttribute('aria-label', `Play ${label}, ${KITS[id].title}`);
        pick.setAttribute('aria-label', `Pick ${KITS[id].title} for ${label}`);
        pad.append(el('em', '', KITS[id].title), wave);
        pad.onclick = () => press(name, id);
        pick.onclick = () => { if (state.picks[name] === id) delete state.picks[name]; else state.picks[name] = id; refresh(); };
        pads.set(`${name}-${id}`, pad);
        cell.append(pad, pick); row.append(cell);
        waves.push(() => draw(wave, renderSound(name, KITS[id].kit[name], 0, 24000)));
      }
      board.append(row);
    }
  }
  // A few drawings per frame, so the page answers while it fills in.
  const next = () => { waves.splice(0, 4).forEach((w) => w()); if (waves.length) requestAnimationFrame(next); };
  next();
}

const slider = (id: string, run: (v: number) => string) => { const input = $<HTMLInputElement>(id), show = $(`${id}-value`); input.oninput = () => { show.textContent = run(+input.value); }; show.textContent = run(+input.value); };

build();
addEventListener('pointerdown', () => engine.unlock(), true);
addEventListener('keydown', () => engine.unlock(), true);
slider('volume', (v) => { engine.setVolume(v / 100); return `${v}%`; });
slider('distance', (v) => { distance = v * 40; return `${v} m`; });
slider('pan', (v) => { pan = v / 100; return v ? `${Math.abs(v)}% ${v < 0 ? 'left' : 'right'}` : 'centre'; });
$('mix').onclick = () => { const rest = favourite(); fight((n) => state.picks[n] ?? rest); };
$('stop').onclick = stop;
$('crowd').onclick = () => {
  stop();
  const rest = favourite(), guns = ['pistol', 'rifle', 'shotgun', 'raygun'] as const;
  for (let i = 0; i < 40; i++) { const gun = guns[i % 4]; sound(gun, state.picks[gun] ?? rest, { distance: Math.random() * 900, pan: Math.random() * 2 - 1 }); }
};
$('clear').onclick = () => { state.picks = {}; refresh(); };
$('copy').onclick = async () => {
  const button = $('copy'), result = $<HTMLTextAreaElement>('result');
  try { await navigator.clipboard.writeText(summary()); button.textContent = 'Copied'; }
  catch { result.focus(); result.select(); button.textContent = 'Press Ctrl+C'; }
  setTimeout(() => (button.textContent = 'Copy my picks'), 1600);
};
const notes = $<HTMLTextAreaElement>('notes');
notes.value = state.notes;
notes.oninput = () => { state.notes = notes.value; refresh(); };
refresh();
