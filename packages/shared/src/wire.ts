/**
 * Snapshots in binary, the only message that is not JSON: they are nearly all the traffic.
 *
 * Everything in one is a row of whole numbers. Both ends remember the last row sent of each thing, and only the columns that changed
 * travel, as differences: a parked scooter takes nothing and a walking bit about seven bytes. The connection delivers everything and in
 * order, so both ends always remember the same. To skip a snapshot, do not write it: the next one starts from what was really sent. A
 * new connection needs a new writer and a new reader.
 *
 * Numbers take from one to five bytes, seven bits in each (LEB128). Signed ones are folded first, so small negatives are short too.
 */
import { ABILITY_IDS, AMMO_IDS, ARMOR_IDS, EXTRAS, PATCH_IDS, PET_IDS, WEAPON_IDS, type ItemId } from './content.ts';
import { angleTo } from './math.ts';
import { packArmor, unpackArmor } from './sim/armor.ts';
import { packFinish, unpackFinish } from './traits.ts';
import type { BitInfo, BitRow, BoxRow, BugRow, FriendRow, FxEvent, LootRow, MarketRow, MegaRow, RoundRow, Self, SmokeRow, Snapshot, UseHint, VehicleRow } from './protocol.ts';

type Row = readonly number[];
/** The parts that come in the first byte. */
const HAS = { me: 1, info: 2, top: 4, boxes: 8, mega: 16, friends: 32, market: 64, round: 128 } as const;
/** Position of the first ammunition count in the gear row. */
const AMMO_FROM = 16;
/** How many numbers each kind of row has, ids included. */
const COLUMNS = { me: 30, gear: AMMO_FROM + AMMO_IDS.length, bits: 13, bugs: 12, vehicles: 8, loot: 6, smokes: 4, boxes: 4, top: 4, strong: 3, mega: 6, market: 5, round: 14, friends: 4 } as const;

/* ---------- The player's own state as a row ---------- */
const ITEMS: readonly ItemId[] = [...WEAPON_IDS, ...PATCH_IDS, ...ARMOR_IDS, 'bomb', 'ammo', 'charge'];
const USES = ['take', 'ride', 'dismount', 'pact', 'accept', 'machine', 'open', 'market'] as const satisfies UseHint['k'][];
const to = (n: number, scale: number) => Math.round(n * scale);
const targetOf = (u: UseHint) => (u.k === 'take' ? u.loot : u.k === 'ride' ? u.vehicle : u.k === 'pact' || u.k === 'accept' ? u.bit : u.k === 'machine' ? u.machine : u.k === 'open' ? u.box : 0);

/** What changes all the time goes first: the list of changed columns is shorter when they are all at the beginning. At most 31. */
const selfRow = (s: Self): Row => [
  to(s.x, 100), to(s.y, 100), to(s.vx, 100), to(s.vy, 100), to(s.cooldowns[0], 100), to(s.cooldowns[1], 100), to(s.shield, 100), to(s.kx, 100), to(s.ky, 100), s.hp, packArmor(s.armor), s.tokens,
  to(s.fireWait, 10000), to(s.reload, 10000), s.loaded, s.burst, to(s.overclock, 100), to(s.encrypt, 100), to(s.cloak, 100), to(s.frost, 100),
  s.dash ? to(s.dash[0], 1000) : 0, s.dash ? to(s.dash[1], 1000) : 0, s.dash ? to(s.dash[2], 1000) : 0, s.upload ? to(s.upload[0], 100) : 0, s.upload?.[1] ?? 0,
  s.vehicle, s.use ? USES.indexOf(s.use.k) + 1 : 0, s.use ? targetOf(s.use) : 0, s.order ? to(s.order.left, 100) : 0, s.order ? ITEMS.indexOf(s.order.item) + 1 : 0,
];
/** What hardly ever changes goes apart, and takes a single byte while it does not. */
function gearRow(s: Self): Row {
  // Up to three patches in one number, in base 16: there is room for fifteen kinds. Zero is an empty place. The same for what is in the jars, in base 8.
  let patches = 0; for (let i = s.patches.length - 1; i >= 0; i--) patches = patches * 16 + PATCH_IDS.indexOf(s.patches[i]) + 1;
  let caught = 0; for (let i = s.caught.length - 1; i >= 0; i--) caught = caught * 8 + PET_IDS.indexOf(s.caught[i]) + 1;
  const row = [
    WEAPON_IDS.indexOf(s.weapon), packFinish(s), ABILITY_IDS.indexOf(s.abilities[0]), ABILITY_IDS.indexOf(s.abilities[1]), patches, s.bombs, s.vest ? 1 : 0, s.team,
    s.back ? WEAPON_IDS.indexOf(s.back.weapon) + 1 : 0, s.back ? packFinish(s.back) : 0, s.back?.loaded ?? 0, to(s.frozen, 100), s.opening, s.hunted, s.won, caught,
  ];
  for (const id of AMMO_IDS) row.push(s.ammo[id]);
  return row;
}
function selfOfRow(r: Row, gear: Row): Self {
  const [x, y, vx, vy, first, second, shield, kx, ky, hp, armor, tokens, fireWait, reload, loaded, burst, overclock, encrypt, cloak, frost, left, dx, dy, done, total, vehicle, use, n, arrives, item] = r, k = USES[use - 1];
  const [weapon, skin, a, b, patches, bombs, vest, team, back, backSkin, backLoaded, frozen, opening, hunted, won, jars] = gear;
  const ammo = {} as Self['ammo'], carried: Self['patches'] = [], caught: Self['caught'] = [];
  for (let i = 0; i < AMMO_IDS.length; i++) ammo[AMMO_IDS[i]] = gear[AMMO_FROM + i];
  for (let n = patches, i = 0; n && i < 3; i++, n >>>= 4) { const patch = PATCH_IDS[(n & 15) - 1]; if (patch) carried.push(patch); }
  for (let n = jars, i = 0; n && i < 3; i++, n >>>= 3) { const pet = PET_IDS[(n & 7) - 1]; if (pet) caught.push(pet); }
  return {
    x: x / 100, y: y / 100, vx: vx / 100, vy: vy / 100, kx: kx / 100, ky: ky / 100, hp, armor: unpackArmor(armor), tokens, weapon: WEAPON_IDS[weapon], abilities: [ABILITY_IDS[a], ABILITY_IDS[b]],
    cooldowns: [first / 100, second / 100], patches: carried, caught, bombs, vest: !!vest, vehicle, upload: total ? [done / 100, total] : null, order: item ? { item: ITEMS[item - 1], left: arrives / 100 } : null,
    overclock: overclock / 100, encrypt: encrypt / 100, shield: shield / 100, cloak: cloak / 100, frost: frost / 100, frozen: frozen / 100, dash: left ? [left / 1000, dx / 1000, dy / 1000] : null, team,
    fireWait: fireWait / 10000, reload: reload / 10000, loaded, burst, back: back ? { weapon: WEAPON_IDS[back - 1], ...unpackFinish(backSkin), loaded: backLoaded } : null, opening, hunted, won, ammo,
    use: !k ? null : k === 'take' ? { k, loot: n } : k === 'ride' ? { k, vehicle: n } : k === 'dismount' ? { k } : k === 'machine' ? { k, machine: n } : k === 'open' ? { k, box: n } : k === 'market' ? { k } : { k, bit: n },
    ...unpackFinish(skin),
  };
}

/* ---------- Effects ---------- */
const FX = {
  shot: ['x', 'y', 'a', 'w', 'o'], beam: ['x', 'y', 'x2', 'y2', 'o'], hook: ['x', 'y', 'x2', 'y2', 'o'], jar: ['x', 'y', 'x2', 'y2', 'o'], slash: ['x', 'y', 'a', 'o'], flash: ['x', 'y', 'a', 'o'], spark: ['x', 'y'], guard: ['x', 'y'], puff: ['x', 'y'], pry: ['x', 'y'], lid: ['x', 'y'], call: ['x', 'y'], fall: ['x', 'y', 'r'], lane: ['x', 'y', 'x2', 'y2', 'r'],
  boom: ['x', 'y', 'r', 'c', 'wipe'], ring: ['x', 'y', 'r', 'c', 'wide'], warn: ['x', 'y', 'r', 'c', 'left'], ghost: ['x', 'y', 'o'], freeze: ['x', 'y', 'o'], ray: ['x', 'y', 'x2', 'y2', 'r', 'o'], reload: ['x', 'y', 'o'], hurt: ['x', 'y', 'n', 'o', 'v', 'armor'], meteor: ['x', 'y', 'r'], frost: ['x', 'y', 'x2', 'y2', 'r', 'o'],
} as const satisfies Record<FxEvent['k'], readonly string[]>;
const FX_KINDS = Object.keys(FX) as FxEvent['k'][];
/** Angles go in milliradians, seconds in hundredths and colours as numbers. An absent colour is -1. */
const fxNumber = (column: string, v: unknown): number =>
  column === 'a' ? to(angleTo(0, v as number), 1000) : column === 'left' ? to(v as number, 100) : column === 'w' ? WEAPON_IDS.indexOf(v as never) : column === 'c' ? (v ? parseInt((v as string).slice(1), 16) : -1) : column === 'wipe' ? EXTRAS.wipe.indexOf(v as never) : Math.round((v as number | undefined) ?? 0);
const fxValue = (column: string, n: number): unknown =>
  column === 'a' ? n / 1000 : column === 'left' ? n / 100 : column === 'w' ? WEAPON_IDS[n] : column === 'c' ? (n < 0 ? undefined : `#${n.toString(16).padStart(6, '0')}`) : column === 'wipe' ? EXTRAS.wipe[n] : column === 'wide' || column === 'armor' ? n || undefined : n;

/* ---------- Server ---------- */
/** Everybody's snapshots go one after another in the same block of memory: asking for one each time would cost as much as writing them. */
const BLOCK = 16 * 1024;
let bytes: Uint8Array = new Uint8Array(BLOCK), start = 0, at = 0;
/** What was being written goes on in a new block. The full one lives until everything in it has been sent. */
function anotherBlock() { const next = new Uint8Array(Math.max(BLOCK, (at - start) * 2)); next.set(bytes.subarray(start, at)); bytes = next; at -= start; start = 0; }
function uint(n: number) {
  if (at + 5 > bytes.length) anotherBlock();
  for (n >>>= 0; n > 127; n >>>= 7) bytes[at++] = n | 128;
  bytes[at++] = n;
}
const int = (n: number) => uint((n << 1) ^ (n >> 31));
/** Which columns of a row are not as they were, as one bit each. The old row is part of a bigger block. */
function changed(row: Row, first: number, old: Int32Array, from: number): number {
  let mask = 0; for (let c = first; c < row.length; c++) if (row[c] !== old[from + c]) mask |= 1 << (c - first);
  return mask;
}
/** Send only the changed columns and remember their new values. NEW is the shared zero row for an unknown id. */
function difference(mask: number, row: Row, first: number, old: Int32Array, from: number) {
  uint(mask);
  for (let c = first; mask; c++, mask >>>= 1) if (mask & 1) {
    int(row[c] - old[from + c]);
    if (old !== NEW) old[from + c] = row[c];
  }
}
const NEW = new Int32Array(32), EMPTY = new Int32Array(0);

/**
 * Writes the snapshots of one connection. What was sent last is kept as numbers in blocks that live as long as the connection. Keeping
 * the rows themselves is simpler, but thousands of small arrays that live for one snapshot double the work of the garbage collector.
 */
export class SnapshotWriter {
  private head = new Int32Array(3);
  private me = new Int32Array(COLUMNS.me); private gear = new Int32Array(COLUMNS.gear);
  private top: Int32Array = EMPTY; private strong: Int32Array = EMPTY; private friends: Int32Array = EMPTY;
  private mega?: Int32Array; private market?: Int32Array; private round?: Int32Array;
  private tables = [COLUMNS.bits, COLUMNS.bugs, COLUMNS.vehicles, COLUMNS.loot, COLUMNS.smokes, COLUMNS.boxes].map((width) => ({ width, length: 0, rows: EMPTY }));

  write(s: Snapshot): Uint8Array {
    start = at;
    uint((s.me ? HAS.me : 0) | (s.info ? HAS.info : 0) | (s.top ? HAS.top : 0) | (s.mega ? HAS.mega : 0) | (s.friends ? HAS.friends : 0) | (s.market ? HAS.market : 0) | (s.round ? HAS.round : 0));
    this.single(this.head, [s.n, s.ack, to(s.day, 1000)]);
    if (s.me) { this.single(this.me, selfRow(s.me)); this.single(this.gear, gearRow(s.me)); }
    if (s.info) { const text = JSON.stringify(s.info); uint(text.length); for (let i = 0; i < text.length; i++) uint(text.charCodeAt(i)); }
    this.table(0, s.bits); this.table(1, s.bugs); this.table(2, s.vehicles); this.table(3, s.loot); this.table(4, s.smokes);
    // Boxes hardly ever change: the end of an empty list is a byte that is not worth sending each time.
    const size = at - start; this.table(5, s.boxes); if (at - start === size + 1) at--; else bytes[start] |= HAS.boxes;
    uint(s.fx.length); for (const e of s.fx) { uint(FX_KINDS.indexOf(e.k)); for (const c of FX[e.k]) int(fxNumber(c, (e as unknown as Record<string, unknown>)[c])); }
    // Names are not repeated: they come in `info`.
    if (s.top) {
      uint(s.rank ?? 0);
      this.top = this.list(this.top, s.top, COLUMNS.top);
      this.strong = this.list(this.strong, s.strong ?? [], COLUMNS.strong);
    }
    if (s.mega) this.single(this.mega ??= new Int32Array(COLUMNS.mega), s.mega); if (s.market) this.single(this.market ??= new Int32Array(COLUMNS.market), s.market); if (s.round) this.single(this.round ??= new Int32Array(COLUMNS.round), s.round);
    if (s.friends) this.friends = this.list(this.friends, s.friends, COLUMNS.friends);
    return bytes.subarray(start, at);
  }

  private single(old: Int32Array, row: Row, from = 0) { difference(changed(row, 0, old, from), row, 0, old, from); }

  /** The ranking, strong weapons and friends are compared by place. Keep even the last places while the list is shorter. */
  private list(old: Int32Array, rows: NonNullable<Snapshot['top' | 'strong' | 'friends']>, width: number) {
    uint(rows.length);
    if (rows.length * width > old.length) { const next = new Int32Array(rows.length * width); next.set(old); old = next; }
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      this.single(old, row.length === 3 ? row : [row[0], row[2], row[3], row[4]], i * width);
    }
    return old;
  }

  /**
   * What is new or changed, as its id and the difference. No difference at all means that it is gone. A zero instead of an id ends the
   * list. Both the old rows and the new ones are in order of id, so they are compared side by side.
   */
  private table(kind: number, rows: readonly Row[]) {
    const t = this.tables[kind], { width, length, rows: old } = t;
    let i = 0, j = 0, last = 0, moved = false;
    while (i < length || j < rows.length) {
      const was = i < length ? old[i] : Infinity, id = j < rows.length ? rows[j][0] : Infinity;
      if (was < id) { int(was - last); last = was; uint(0); i += width; moved = true; continue; }
      const row = rows[j++], known = was === id, base = known ? old : NEW, from = known ? i : 0, mask = changed(row, 1, base, from);
      if (mask || !known) { int(id - last); last = id; difference(mask, row, 1, base, from); }
      if (known) i += width; else moved = true;
    }
    int(0);
    // Usually the same things are still in sight. Their changed columns have been updated in place.
    // Only a new or missing id needs the rows packed again, after all the old ids have been read.
    if (!moved) return;
    t.length = rows.length * width;
    if (t.length > old.length) t.rows = new Int32Array(Math.max(t.length, old.length * 2));
    // Free large buffers after a crowd leaves, with room for things to come back into view.
    else if (old.byteLength > 4096 && t.length * 4 < old.length) t.rows = t.length ? new Int32Array(t.length * 2) : EMPTY;
    let end = 0; for (const row of rows) for (let c = 0; c < width; c++) t.rows[end++] = row[c];
  }
}

/* ---------- Client ---------- */
/** Reads what a SnapshotWriter wrote, all of it and in the same order. */
export class SnapshotReader {
  private head: Row = [0, 0, 0];
  private me: Row | undefined; private gear: Row | undefined;
  private top: Row[] = []; private mega: Row | undefined; private market: Row | undefined; private round: Row | undefined; private friends: Row[] = []; private strong: Row[] = [];
  private names = new Map<number, string>();
  private tables = [new Map<number, Row>(), new Map<number, Row>(), new Map<number, Row>(), new Map<number, Row>(), new Map<number, Row>(), new Map<number, Row>()];
  private bytes: Uint8Array = new Uint8Array(0); private at = 0;

  read(bytes: Uint8Array): Snapshot {
    this.bytes = bytes; this.at = 0;
    const has = this.uint(); this.head = this.difference(this.head, 3, 0);
    const [n, ack, day] = this.head as [number, number, number]; let info: BitInfo[] | undefined;
    if (has & HAS.me) { this.me = this.difference(this.me, COLUMNS.me, 0); this.gear = this.difference(this.gear, COLUMNS.gear, 0); }
    if (has & HAS.info) { let text = ''; for (let left = this.uint(); left > 0; left--) text += String.fromCharCode(this.uint()); info = JSON.parse(text) as BitInfo[]; for (const i of info) this.names.set(i.id, i.name); }
    const bits = this.table(0, COLUMNS.bits) as unknown as BitRow[], bugs = this.table(1, COLUMNS.bugs) as unknown as BugRow[], vehicles = this.table(2, COLUMNS.vehicles) as unknown as VehicleRow[], loot = this.table(3, COLUMNS.loot) as unknown as LootRow[], smokes = this.table(4, COLUMNS.smokes) as unknown as SmokeRow[], boxes = (has & HAS.boxes ? this.table(5, COLUMNS.boxes) : [...this.tables[5].values()]) as unknown as BoxRow[], fx: FxEvent[] = [];
    for (let left = this.uint(); left > 0; left--) {
      const k = FX_KINDS[this.uint()]; if (!k) throw new RangeError('Unknown effect');
      const e: Record<string, unknown> = { k }; for (const c of FX[k]) { const v = fxValue(c, this.int()); if (v !== undefined) e[c] = v; } fx.push(e as unknown as FxEvent);
    }
    const s: Snapshot = { t: 's', n, ack, day: day / 1000, me: has & HAS.me ? selfOfRow(this.me!, this.gear!) : null, bits, bugs, vehicles, loot, smokes, boxes, fx };
    if (info) s.info = info;
    if (has & HAS.top) {
      s.rank = this.uint(); s.top = [];
      for (let i = 0, count = this.uint(); i < count; i++) { const row = (this.top[i] = this.difference(this.top[i], COLUMNS.top, 0)); s.top.push([row[0], this.names.get(row[0]) ?? '', row[1], row[2], row[3]]); }
      s.strong = []; for (let i = 0, count = this.uint(); i < count; i++) s.strong.push((this.strong[i] = this.difference(this.strong[i], COLUMNS.strong, 0)) as unknown as [number, number, number]);
    }
    if (has & HAS.mega) s.mega = (this.mega = this.difference(this.mega, COLUMNS.mega, 0)) as unknown as MegaRow;
    if (has & HAS.market) s.market = (this.market = this.difference(this.market, COLUMNS.market, 0)) as unknown as MarketRow;
    if (has & HAS.round) s.round = (this.round = this.difference(this.round, COLUMNS.round, 0)) as unknown as RoundRow;
    if (has & HAS.friends) {
      s.friends = [];
      for (let i = 0, count = this.uint(); i < count; i++) { const [id, x, y, hp] = (this.friends[i] = this.difference(this.friends[i], COLUMNS.friends, 0)) as [number, number, number, number]; s.friends.push([id, this.names.get(id) ?? '', x, y, hp] satisfies FriendRow); }
    }
    return s;
  }

  private uint(): number {
    for (let n = 0, shift = 0; ; shift += 7) {
      if (this.at >= this.bytes.length || shift > 28) throw new RangeError('Broken snapshot');
      const b = this.bytes[this.at++]; n |= (b & 127) << shift; if (b < 128) return n >>> 0;
    }
  }
  private int(): number { const n = this.uint(); return (n >>> 1) ^ -(n & 1); }
  /** Unchanged rows can be shared. Copy before any change, since the client keeps earlier snapshots. */
  private difference(old: Row | undefined, columns: number, first: number, mask = this.uint()): Row {
    if (!mask && old) return old;
    const row = old ? [...old] : new Array<number>(columns).fill(0);
    for (let i = first; mask && i < columns; i++, mask >>>= 1) if (mask & 1) row[i] = (row[i] + this.int()) | 0;
    return row;
  }
  private table(kind: number, columns: number): Row[] {
    const known = this.tables[kind];
    for (let id = 0, step = this.int(); step; step = this.int()) {
      id += step; const old = known.get(id), mask = this.uint(); if (old && !mask) { known.delete(id); continue; }
      const row = this.difference(old, columns, 1, mask) as number[]; row[0] = id; known.set(id, row);
    }
    return [...known.values()];
  }
}
