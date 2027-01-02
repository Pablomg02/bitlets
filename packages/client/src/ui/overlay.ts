import { t } from '../i18n/index.ts';
import { SEEN_MK, getWorld, ARMOR, BUGS, MAX_HP, METRE, PETS, isPet, clamp, type BotLevel, type Hat, type UseHint } from '@bitlets/shared';
import type { FloatingNumber, Match } from '../net/match.ts';
import { ARMOR_BLUE, HEALTH, PALETTE, PLACE_COLORS } from '../render/palette.ts';
import type { BitView } from '../render/scene.ts';
import type { GameView } from '../render/view.ts';
import type { Guide } from '../touch/thumbs.ts';
import { paintBadge } from './badges.ts';
import type { Hint } from './hud.ts';
import { toCatch } from './jars.ts';
import { paintMark } from './marks.ts';
import { NAME_FONT, writeName } from './names.ts';
import { destinations, spread, type Place, type PlaceKind } from './places.ts';

const INK = PALETTE.ink, TITLE = '"Titan One", "Figtree Variable", sans-serif';
type Shape = readonly (readonly [number, number])[];
const COIN: [Shape, string][] = [
  [[[-0.5, -1.12], [0.5, -1.12], [1.12, -0.5], [1.12, 0.5], [0.5, 1.12], [-0.5, 1.12], [-1.12, 0.5], [-1.12, -0.5]], INK], [[[-0.4, -0.9], [0.4, -0.9], [0.9, -0.4], [0.9, 0.4], [0.4, 0.9], [-0.4, 0.9], [-0.9, 0.4], [-0.9, -0.4]], '#ffcf4a'],
  [[[-0.4, -0.9], [0.4, -0.9], [0.2, -0.4], [-0.3, -0.3], [-0.9, 0.4], [-0.9, -0.4]], '#ffe48a'], [[[0.9, -0.4], [0.9, 0.4], [0.4, 0.9], [-0.4, 0.9], [0.3, 0.3], [0.4, -0.2]], '#e9a52c'],
];
/** Wide open, half closed and frowning, so that they can be told apart without the colour. */
const EYES: Record<BotLevel, [string, Shape[]]> = {
  easy: ['#9fe8ff', [[[-4.5, -2.5], [-1.5, -2.5], [-1.5, 2.5], [-4.5, 2.5]], [[1.5, -2.5], [4.5, -2.5], [4.5, 2.5], [1.5, 2.5]]]],
  normal: ['#ffcf5a', [[[-5, -0.5], [-1, -0.5], [-1, 2], [-5, 2]], [[1, -0.5], [5, -0.5], [5, 2], [1, 2]]]],
  hard: ['#ff7a6a', [[[-5.2, -3.6], [-0.8, 0.4], [-0.8, 3], [-5.2, 3]], [[5.2, -3.6], [0.8, 0.4], [0.8, 3], [5.2, 3]]]],
};
/** How high the name of each place goes, and how far apart their arrows are. */
const SIGN_HEIGHT: Record<PlaceKind, number> = { workshop: 205, market: 150, machine: 158 }, ARROWS = 86, LOW = 500;
/** The colour of our team on the map, too. */
const TEAM = '#7ef0b0';
/** A jar, drawn like the coins. */
const JAR_COLOR = '#9fe6c8', JAR: [Shape, string][] = [[[[-8, -14], [8, -14], [8, -8], [11, -5], [11, 14], [-11, 14], [-11, -5], [-8, -8]], INK], [[[-6, -12], [6, -12], [6, -8], [-6, -8]], '#ffb52e'], [[[-6, -6], [6, -6], [9, -3], [9, 12], [-9, 12], [-9, -3]], JAR_COLOR], [[[-6, -6], [-1, -6], [-4, 12], [-9, 12], [-9, -3]], '#e4fff5']];
type Away = { name: string; x: number; y: number };
const NONE: readonly Away[] = [];
const ARROW_EDGE: Shape = [[33, 0], [15, -15], [15, 15]], ARROW: Shape = [[28, 0], [17, -9], [17, 9]];
const SIGN_EDGE: Shape = [[-15, -16], [16, -15], [15, 16], [-16, 15]], SIGN: Shape = [[-12, -13], [13, -12], [12, 13], [-13, 12]];
const FRIEND_EDGE: Shape = [[17, 0], [-10, -14], [-5, 0], [-10, 14]], FRIEND: Shape = [[11, 0], [-5, -8], [-1, 0], [-5, 8]];
const LEVEL_EDGE: Shape = [[0, -7.5], [7, 0], [7, 5.5], [0, -0.5], [-7, 5.5], [-7, 0]], LEVEL: Shape = [[0, -4.5], [4.5, 0.4], [4.5, 2.6], [0, -1.6], [-4.5, 2.6], [-4.5, 0.4]];
const CIRCLE: Shape = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; });
const RAISE: Record<UseHint['k'], number> = { take: 34, dismount: 84, pact: 136, accept: 136, ride: 72, machine: 150, market: 150, open: 62 };
/** Hats that would hide the health if it were not higher. */
const TALL: ReadonlySet<Hat> = new Set<Hat>(['cone', 'plant', 'tinfoil', 'anvil', 'tophat']);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Health under which the picture warns, and seconds of each beat. */
const LOW_HEALTH = 30, BEAT = 1.5;
const BUG_HEIGHT = { leak: 58, daemon: 58, firewall: 150, goose: 125, trojan: 66, sniffer: 72, shell: 72, worm: 50, miner: 88, ransomware: 150, overflow: 140, monolith: 320 } as const;

/** How high what is written over a bit starts. */
const headOf = (b: BitView) => 74 + (b.ride ? 22 : 0) + (b.look.hat === 'none' ? 0 : TALL.has(b.look.hat) ? 22 : 12) + (b.crown ? 16 : 0);

/** Names, health, damage and hints, drawn over the 3D picture without boxes: an icon and an outlined number. */
export class Overlay {
  private canvas: HTMLCanvasElement; private c: CanvasRenderingContext2D; private w = 1; private h = 1;
  /** Red around the picture when there is little health left, and how much of it there is, from 0 to 1. */
  private edge = document.createElement('div'); private danger = 0; private shown = 0; private before = 0;
  /** Since when each flag is up. */
  private raised: Map<number, number> | null = null;
  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.c = canvas.getContext('2d')!; this.edge.className = 'danger'; this.edge.hidden = true; canvas.before(this.edge); }
  resize(w: number, h: number) { const r = Math.min(2, devicePixelRatio || 1); this.w = w; this.h = h; this.canvas.width = w * r; this.canvas.height = h * r; this.c.setTransform(r, 0, 0, r, 0, 0); }

  draw(match: Match, view: GameView, o: { names: boolean; /** Whether to show who is making the sign of peace. */ signs: boolean; /** Whether to say where to buy and to improve a weapon, and what covers the corners: no arrow goes under it. */ places: readonly DOMRect[] | null; hint: Hint | null; /** Whether a button on the screen already says what the hint does: it only has to show with what. */ button: boolean; /** Where the thumb is aiming. */ guide: Guide | null; /** Nothing may move that does not have to. */ still: boolean }) {
    const { c, w, h } = this, { scene, id } = match; c.clearRect(0, 0, w, h); c.textBaseline = 'middle'; c.lineJoin = 'round';
    const me = scene.bits.find((b) => b.id === id); if (o.guide && me) this.guide(me, o.guide, view);
    if (o.names) {
      for (const b of scene.bits) {
        const [x, y] = view.project(b.x, b.y, headOf(b));
        if (x < -60 || y < -40 || x > w + 60 || y > h + 60) continue;
        if (!b.me || b.hp < 100) this.bar(x, y, 40, b.hp / 100, b.me || b.ally ? HEALTH.ours : HEALTH.rivals);
        // On the same scale as health. An empty one is still in sight: it can be taken.
        const top = b.armor ? y - 9 : y; if (b.armor && (!b.me || b.armor.points < ARMOR[b.armor.id].points)) { const w = ARMOR[b.armor.id].points * 0.4; this.bar(x - 20 + w / 2, top, w, b.armor.points / ARMOR[b.armor.id].points, ARMOR_BLUE); }
        if (b.me || !b.name) continue;
        const wide = writeName(c, b.name, b.look.tag, x, top - 13, 14, b.ally ? TEAM : '#fff');
        if (b.league) paintBadge(c, b.league, x - wide / 2 - 12, top - 13, 18);
        if (b.lv) this.level(x - wide / 2 - (b.league ? 24 : 5), top - 13, b.lv);
        if (b.bot) this.face(x + wide / 2 + 4, top - 19, b.level);
        if (b.mk) { c.textAlign = 'left'; c.font = `13px ${TITLE}`; this.outlined(`MK${b.mk}`, x + wide / 2 + (b.bot ? 28 : 6), top - 13, 13, b.mk >= SEEN_MK ? '#ffcf4a' : '#8df2ff'); }
        if (b.tokens >= 60) this.money(x, top - 32, b.tokens, 16);
      }
      for (const b of scene.bugs) if (b.armor || b.pile) {
        // What they carry is always in sight.
        const [x, y] = view.project(b.x, b.y, BUG_HEIGHT[b.type]); if (x < -60 || y < -40 || x > w + 60 || y > h + 60) continue;
        if (b.armor) { const full = ARMOR[b.armor.id].points; this.bar(x - 17 + full * 0.2, y - 9, full * 0.4, b.armor.points / full, ARMOR_BLUE); } if (b.pile) this.money(x, y - 18, b.pile, b.type === 'ransomware' ? 22 : 14);
      }
      for (const b of scene.bugs) if (b.type === 'monolith') { if (match.nearMega) this.mega(b.hp, match.mega![5]); } else if (b.hp < 1) { const [x, y] = view.project(b.x, b.y, BUG_HEIGHT[b.type]); this.bar(x, y, BUGS[b.type].radius > 30 ? 90 : 34, b.hp, '#ffcf5a'); }
    }
    if (match.me) this.catches(match, view, o.button);
    const away = me && match.friends.length ? this.away(match, me, view) : NONE;
    if (o.places) this.named(match, view, o.hint);
    if (o.places && me && match.me) this.places(match, me, view, o.places, away);
    if (o.signs) this.signs(match, view, o.names, o.still);
    for (const n of match.numbers) this.damage(n, view);
    if (me && away.length) this.friends(away, me);
    this.warn(match.me?.hp ?? MAX_HP, o.still);
    if (o.hint && me && !(o.button && o.hint.use.k === 'dismount')) { const at = this.target(match, o.hint.use) ?? me, [x, y] = view.project(at.x, at.y, o.hint.use.k === 'machine' && scene.machines[o.hint.use.machine]?.kind === 'upgrades' ? SIGN_HEIGHT.workshop : RAISE[o.hint.use.k]); if (o.button) this.poly([[-11, -13], [11, -14], [1, 8]], x, y, 1, INK), this.poly([[-6.5, -10], [6.5, -10.5], [0.5, 3]], x, y, 1, '#ffcf4a'); else this.key(clamp(x, 90, w - 90), clamp(y, 60, h - 130), 'F', o.hint.text, o.hint.more); }
    if (match.me?.upload && me) { const [x, y] = view.project(me.x, me.y, 104), [done, total] = match.me.upload; c.textAlign = 'center'; this.outlined(String(Math.ceil(total - done)), x, y, 40, '#ffe48a'); }
    if (match.opening > 0 && me) { const [x, y] = view.project(me.x, me.y, 104); this.bar(x, y, 64, match.opening, '#ffcf4a'); }
    // The same for what is on its way, smaller.
    if (match.me?.order && me) { const [x, y] = view.project(me.x, me.y, 136); c.textAlign = 'center'; this.outlined(String(Math.max(1, Math.ceil(match.me.order.left))), x, y, 26, ARMOR_BLUE); }
  }
  /** A white flag over whoever says that it is not shooting, on top of whatever else is written there. It tells itself apart by its shape, so it needs no colour. */
  private signs({ scene, me }: Match, view: GameView, names: boolean, still: boolean) {
    const now = performance.now() / 1000, before = this.raised; this.raised = null;
    for (const b of scene.bits) if (b.peace) {
      const since = before?.get(b.id) ?? now, k = still ? 1 : Math.min(1, (now - since) / 0.18), [x, y] = view.project(b.x, b.y, headOf(b)); (this.raised ??= new Map()).set(b.id, since);
      if (x < -30 || y < -40 || x > this.w + 30 || y > this.h + 80) continue;
      // At the top of the picture it stays in sight.
      this.flag(x + (b.me && me?.upload ? 36 : 0), Math.max(50, y - (b.armor ? 9 : 0) - (b.me || !names ? 12 : b.tokens >= 60 ? 44 : 24)), k * (1 + Math.sin(k * Math.PI) * 0.25), still ? 0.6 : (now - since) * 7);
    }
  }
  /** With a jar at hand, a mark on the health of each hurt bug says where it gets weak enough, and then it has a jar over it. The one that is close enough says how to catch it. */
  private catches(match: Match, view: GameView, button: boolean) {
    const now = toCatch(match); if (!now) return; const { c } = this;
    for (const b of match.scene.bugs) if (isPet(b.type) && !b.helper && b.hp < 1) {
      const [x, y] = view.project(b.x, b.y, BUG_HEIGHT[b.type]); if (x < -60 || y < -40 || x > this.w + 60 || y > this.h + 60) continue;
      if (!now.weak.includes(b)) { c.fillStyle = JAR_COLOR; c.fillRect(x - 17 + 34 * PETS[b.type].weak - 1.5, y - 6, 3, 12); continue; }
      const near = b === now.near, k = near ? 1.25 : 0.85, up = y - (b.armor || b.pile ? 42 : 24) - (near ? 6 : 0);
      if (near && !button) { this.key(x + 12, up, String(now.slot + 1), t().catchIt); this.jar(x - 52, up, 1); } else this.jar(x, up, k);
    }
  }
  private jar(x: number, y: number, k: number) { for (const [p, fill] of JAR) this.poly(p, x, y, k, fill); }
  private flag(x: number, y: number, k: number, wave: number) {
    const { c } = this, fold = (i: number) => Math.sin(wave - i * 1.3) * 1.1 * i, top = [0, 1, 2, 3].map((i) => [2 + i * 11, -41 + fold(i)] as const), low = top.map(([a, b]) => [a, b + 22] as const), notch = [top[3]![0] - 7, (top[3]![1] + low[3]![1]) / 2] as const;
    const cloth: Shape = [...top, notch, ...low.toReversed()], pole: Shape = [[-2, -43], [2, -43], [2, 0], [-2, 0]];
    c.lineWidth = 6.5; c.strokeStyle = INK; for (const p of [pole, cloth]) { c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(x + a * k, y + b * k) : c.moveTo(x + a * k, y + b * k))); c.closePath(); c.stroke(); }
    this.poly(pole, x, y, k, '#c98c66'); for (let i = 0; i < 3; i++) this.poly([top[i]!, top[i + 1]!, ...(i === 2 ? [notch] : []), low[i + 1]!, low[i]!], x, y, k, i === 1 ? '#dfe3fb' : '#ffffff');
  }

  /** The name of each place that is in sight, over it. Whoever is close enough to use it already reads it in the hint. */
  private named({ scene, market }: Match, view: GameView, hint: Hint | null) {
    const x = t(), using = hint?.use, write = (at: { x: number; y: number }, kind: PlaceKind, text: string, size: number, color: string) => {
      const [px, py] = view.project(at.x, at.y, SIGN_HEIGHT[kind]); if (px < -90 || py < -30 || px > this.w + 90 || py > this.h + 30) return; this.c.textAlign = 'center'; this.outlined(text, px, Math.max(size, py), size, color);
    };
    scene.machines.forEach((m, i) => { if (using?.k === 'machine' && using.machine === i) return; if (m.kind === 'upgrades') write(m, 'workshop', x.workshop, 24, PLACE_COLORS.workshop); else write(m, 'machine', x.machine, 14, '#fff'); });
    if (scene.machines.length) getWorld().stalls.forEach(([sx, sy], i) => {
      const at = { x: sx, y: sy }, here = market?.[0] === i; if (here && market[1]) { if (using?.k !== 'market') write(at, 'market', `${x.market} ${clock(market[2])}`, 20, PLACE_COLORS.market); return; }
      write(at, 'market', here ? `${x.marketOpens} ${clock(market![2])}` : x.marketShut, 14, '#d5cfea');
    });
  }
  /** The same arrows as for friends, for the places that are out of the picture. They are faint until what we carry pays for something there. */
  private places(match: Match, me: { x: number; y: number }, view: GameView, corners: readonly DOMRect[], away: readonly Away[]) {
    const { c, w, h } = this, names = t(), [across, down] = this.oval();
    const out = destinations(me, match.me!, match.market, match.wares, match.scene.edge).filter((p) => !this.inPicture(p, me, view)), way = (p: { x: number; y: number }) => Math.atan2((p.y - me.y) * 0.75, p.x - me.x);
    // On a phone there is no room for the names next to the buttons: the drawing and the colour are those of the place.
    const low = h < LOW, angles = out.map(way);
    spread(angles, across, down, low ? 60 : ARROWS, away.map(way), (dx, dy) => { /* Where it is drawn, which is never below the bar. */ const y = Math.min(h / 2 + dy, h - (low ? 104 : 128)); return corners.some((r) => r.width > 0 && w / 2 + dx > r.left - 34 && w / 2 + dx < r.right + 34 && y > r.top - (low ? 36 : 54) && y < r.bottom + 22); }).forEach((a, i) => {
      const p = out[i]!, to = angles[i]!, ca = Math.cos(to), sa = Math.sin(to), px = w / 2 + Math.cos(a) * across, py = Math.min(h / 2 + Math.sin(a) * down, h - (low ? 104 : 128)), size = (p.worth ? 1.15 : 0.9) * (low ? 0.85 : 1), color = PLACE_COLORS[p.kind];
      c.globalAlpha = p.worth ? 1 : 0.62;
      this.poly(ARROW_EDGE, px, py, size, INK, ca, sa); this.poly(SIGN_EDGE, px, py, size, INK);
      this.poly(ARROW, px, py, size, color, ca, sa); this.poly(SIGN, px, py, size, '#fff4e2');
      paintMark(c, p.kind, px, py, 21 * size);
      const far = `${Math.round(Math.hypot(p.x - me.x, p.y - me.y) / METRE)} m`, under = Math.sin(a) <= 0.7, ty = py + (under ? 1 : -1) * (low ? 25 : 30); c.textAlign = 'center';
      if (low || !p.worth) this.outlined(far, px, ty, 12); else { c.font = `13px ${TITLE}`; const half = c.measureText(names[p.kind]).width / 2 + 6, tx = clamp(px, half, w - half); this.outlined(names[p.kind], tx, ty - (under ? 0 : 14), 13, color); this.outlined(far, tx, ty + (under ? 14 : 0), 12); }
      c.globalAlpha = 1;
    });
  }
  /** The friends who are out of the picture. */
  private away(match: Match, me: { x: number; y: number }, view: GameView): Away[] {
    const out: Away[] = [];
    for (const [id, name, fx, fy, hp] of match.friends) {
      if (!hp) continue;
      const at = match.scene.bits.find((b) => b.id === id) ?? { x: fx, y: fy };
      if (!this.inPicture(at, me, view)) out.push({ name, x: at.x, y: at.y });
    }
    return out;
  }
  /** Half of the width and of the height of the oval where arrows go, which leaves the corners to the map and the buttons. */
  private oval(): [number, number] { return [this.w / 2 - 64, this.h / 2 - Math.min(96, this.h * 0.17)]; }
  /** Far behind the camera the projection makes no sense. */
  private inPicture(at: { x: number; y: number }, me: { x: number; y: number }, view: GameView): boolean {
    if (Math.hypot(at.x - me.x, at.y - me.y) >= 1200) return false; const [x, y] = view.project(at.x, at.y, 30); return x > 0 && y > 0 && x < this.w && y < this.h;
  }

  /** Whoever is out of the picture: which way and how far. */
  private friends(away: readonly Away[], me: { x: number; y: number }) {
    const { c, w, h } = this, [across, down] = this.oval();
    for (const { name, x, y } of away) {
      const dx = x - me.x, dy = y - me.y, far = Math.hypot(dx, dy);
      const a = Math.atan2(dy * 0.75, dx), ca = Math.cos(a), sa = Math.sin(a), px = w / 2 + ca * across, py = h / 2 + sa * down;
      this.poly(FRIEND_EDGE, px, py, 1, INK, ca, sa); this.poly(FRIEND, px, py, 1, TEAM, ca, sa);
      c.textAlign = 'center'; const ty = py + (sa > 0.3 ? -34 : 22); c.font = `800 14px ${NAME_FONT}`; c.lineWidth = 4; c.strokeStyle = INK;
      const text = c.measureText(name).width / 2 + 6, tx = clamp(px, text, w - text); c.strokeText(name, tx, ty); c.fillStyle = TEAM; c.fillText(name, tx, ty);
      this.outlined(`${Math.round(far / METRE)} m`, tx, ty + 15, 12);
    }
  }
  /** Thumbs have no cursor: a strip on the ground shows where they aim, as far as it reaches. For what lands somewhere, the circle that it takes. */
  private guide(me: { x: number; y: number }, { a, length, radius, skill }: Guide, view: GameView) {
    const { c } = this, ca = Math.cos(a), sa = Math.sin(a), path = (points: Shape, circle = false) => {
      c.beginPath();
      for (let i = 0; i < points.length; i++) {
        const [u, v] = points[i]!, along = circle ? length + u * radius : u, side = circle ? v * radius : v;
        const [x, y] = view.project(me.x + ca * along - sa * side, me.y + sa * along + ca * side, 4);
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.closePath();
    };
    const from = 40, far = Math.max(from + 24, length - radius), tip = skill && !radius ? 34 : 0;
    path(tip ? [[from, -8], [far - tip, -8], [far - tip, -22], [far, 0], [far - tip, 22], [far - tip, 8], [from, 8]] : [[from, -3], [far, -7], [far, 7], [from, 3]]);
    c.lineWidth = 2.5; c.strokeStyle = INK; c.fillStyle = '#fff8ec'; c.globalAlpha = skill ? 0.8 : 0.34; c.fill(); if (skill) c.stroke();
    if (radius) { path(CIRCLE, true); c.globalAlpha = 0.3; c.fill(); c.globalAlpha = 0.8; c.stroke(); }
    c.globalAlpha = 1;
  }
  /** The Monolith is so big that its health would cover its face or be out of the picture: it goes at the top, with what our part would be if it fell now. */
  private mega(hp: number, share: number) {
    const { c } = this, wide = Math.min(320, this.w * 0.34), x = this.w / 2; c.textAlign = 'center'; this.outlined(t().bug.monolith, x, 22, 19); this.bar(x, 43, wide, hp, hp < 0.25 ? '#ff7a6a' : '#ffcf5a'); if (share) this.money(x, 64, share, 20);
  }
  /** The browser draws it by itself once, and then only how strong it is changes. It beats slowly unless it has to be still. */
  private warn(hp: number, still: boolean) {
    const now = performance.now() / 1000, dt = Math.min(0.1, now - this.before), want = hp < LOW_HEALTH ? 0.55 + 0.45 * (1 - hp / LOW_HEALTH) : 0; this.before = now;
    if (!want && !this.danger) return;
    this.danger += (want - this.danger) * Math.min(1, dt * 6); if (!want && this.danger < 0.02) this.danger = 0;
    const k = Math.round(this.danger * (still ? 0.9 : 0.8 + 0.2 * Math.sin((now * Math.PI * 2) / BEAT)) * 50) / 50; if (k === this.shown) return;
    this.shown = k; this.edge.hidden = !k; this.edge.style.opacity = String(k);
  }
  private target(m: Match, u: UseHint): { x: number; y: number } | undefined {
    const s = m.scene;
    return u.k === 'take' ? s.loot.find((l) => l.id === u.loot) : u.k === 'ride' ? s.vehicles.find((v) => v.id === u.vehicle) : u.k === 'pact' || u.k === 'accept' ? s.bits.find((b) => b.id === u.bit) : u.k === 'machine' ? s.machines[u.machine] : u.k === 'open' ? s.boxes.find((o) => o.id === u.box) : u.k === 'market' && m.market ? { x: getWorld().stalls[m.market[0]]![0], y: getWorld().stalls[m.market[0]]![1] } : undefined;
  }

  private outlined(text: string, x: number, y: number, size: number, fill = '#fff') { const { c } = this; c.font = `${size}px ${TITLE}`; c.lineWidth = size * 0.3; c.strokeStyle = INK; c.strokeText(text, x, y); c.fillStyle = fill; c.fillText(text, x, y); }
  private poly(points: Shape, x: number, y: number, k: number, fill: string, ca = 1, sa = 0) {
    const { c } = this; c.fillStyle = fill; c.beginPath();
    for (let i = 0; i < points.length; i++) {
      const [a, b] = points[i]!, px = x + (a * ca - b * sa) * k, py = y + (a * sa + b * ca) * k;
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.fill();
  }
  private money(x: number, y: number, n: number, size: number) {
    const { c } = this; c.font = `${size}px ${TITLE}`; c.textAlign = 'left'; const r = size * 0.5, left = x - (c.measureText(String(n)).width + r * 2.3) / 2;
    for (const [p, f] of COIN) this.poly(p, left + r, y, r, f); this.outlined(String(n), left + r * 2.4, y + size * 0.05, size);
  }
  /** The level of an account ends at `x`, before the name. With its arrow, or it would look like part of it. */
  private level(x: number, y: number, n: number) { const { c } = this; c.textAlign = 'right'; this.outlined(String(n), x, y, 12, '#d9c8ff'); const left = x - c.measureText(String(n)).width - 7; this.poly(LEVEL_EDGE, left, y, 1, INK); this.poly(LEVEL, left, y, 1, '#b79bf5'); }
  private bar(x: number, y: number, w: number, k: number, fill: string) {
    const { c } = this, half = w / 2;
    if (x + half < -5 || x - half > this.w + 5 || y < -7 || y > this.h + 7) return;
    c.fillStyle = INK; c.beginPath(); c.moveTo(x + (-half - 3), y - 4); c.lineTo(x + (half + 3), y - 5);
    c.lineTo(x + (half + 2), y + 5); c.lineTo(x + (-half - 2), y + 5); c.fill();
    c.fillStyle = fill; c.fillRect(x - half, y - 2, k > 0 ? Math.max(2, w * clamp(k, 0, 1)) : 0, 4.5);
  }
  /** The small face that marks a bot. The better it plays, the worse it looks at you. */
  private face(x: number, y: number, level: BotLevel = 'easy') { const { c } = this; c.fillStyle = INK; c.fillRect(x, y, 13, 13); const [fill, eyes] = EYES[level]; for (const e of eyes) this.poly(e, x + 6.5, y + 6.5, 1, fill); }
  private damage(n: FloatingNumber, view: GameView) { const k = n.age / 0.7, [x, y] = view.project(n.x + n.dx, n.y, 86 - (1 - k) ** 2 * 42), { c } = this; c.globalAlpha = 1 - k * k; c.textAlign = 'center'; this.outlined(String(n.n), x, y, n.n > 30 ? 26 : 19, n.kind === 'armor' ? ARMOR_BLUE : n.kind === 'mine' ? '#ff6a5a' : '#fff'); c.globalAlpha = 1; }
  /** The lines of a text, cut again where they do not fit. */
  private fit(text: string): string[] {
    this.c.font = `13px ${TITLE}`; const out: string[] = [];
    for (const line of text ? text.split('\n') : []) { let now = ''; for (const word of line.split(' ')) { const next = now ? `${now} ${word}` : word; if (now && this.c.measureText(next).width > this.w - 24) { out.push(now); now = word; } else now = next; } out.push(now); }
    return out;
  }
  private key(x: number, y: number, key: string, text: string, more = '') {
    // What is underneath must not fall on the name of somebody.
    const lines = this.fit(more); if (more) y = Math.max(60, y - 8 - 16 * lines.length);
    const { c } = this; c.font = `17px ${TITLE}`; const left = x - (c.measureText(text).width + 33) / 2;
    this.poly([[-1, -14], [26, -13], [25, 15], [0, 14]], left, y, 1, INK); this.poly([[2, -11], [23, -10], [22, 9], [3, 8]], left, y, 1, '#ffcf4a');
    c.fillStyle = INK; c.textAlign = 'center'; c.fillText(key, left + 12.5, y); c.textAlign = 'left'; this.outlined(text, left + 33, y + 1, 17); if (more) { c.textAlign = 'center'; c.font = `13px ${TITLE}`; lines.forEach((l, i) => { const half = c.measureText(l).width / 2 + 8; this.outlined(l, clamp(x, half, this.w - half), y + 26 + i * 17, 13, '#ffe48a'); }); }
  }
}
