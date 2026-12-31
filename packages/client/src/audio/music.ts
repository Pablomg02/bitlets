import type { Bank } from './bank.ts';
import { BAND_KEYS, placeOf, recordingOf } from './instruments.ts';
import { type Note, type Season, type SongName, createSong } from './song.ts';

export type MusicPlace = 'menu' | 'match' | 'off';
/** In a match the song stays behind the fight. The one in the menu is softer by itself. */
const LEVEL = { menu: 1.15, match: 0.35, off: 0 } as const;
const SONG: Record<Exclude<MusicPlace, 'off'>, SongName> = { menu: 'corrupt', match: 'hunted' };
/** Seconds written ahead. Browsers run timers of hidden pages only once a second, and the song must not trip over that. */
const AHEAD = 1.5, LOOK_EVERY = 400;
const RELEASE = 0.45;

/** One performance of a song. Changing songs fades one out and starts another. */
interface Player { song: SongName; season: Season; next: ReturnType<typeof createSong>; nextAt: number; out: GainNode; seats: Map<number, StereoPannerNode> }

/** Plays the song from its notes: some ten buffers at a time, already computed, which costs next to nothing. */
export function createMusic(bank: Bank, output: () => { ctx: AudioContext; out: AudioNode } | null) {
  let place: MusicPlace = 'off', level = 0, season: Season = 'normal', volume = 1, player: Player | null = null, master: GainNode | null = null, timer: ReturnType<typeof setInterval> | null = null;

  function strike(ctx: AudioContext, p: Player, note: Note, at: number) {
    const { key, speed } = recordingOf(note.by, note.pitch), { level: own, pan, held } = placeOf(note.by), buffer = bank.get(ctx, key);
    if (!buffer) return;
    let seat = p.seats.get(pan);
    if (!seat) { seat = ctx.createStereoPanner(); seat.pan.value = pan; seat.connect(p.out); p.seats.set(pan, seat); }
    const source = ctx.createBufferSource(), gain = ctx.createGain(), loud = note.level * own;
    source.buffer = buffer; source.playbackRate.value = speed;
    gain.gain.value = loud;
    source.connect(gain).connect(seat);
    source.onended = () => gain.disconnect();
    source.start(at);
    if (held) { gain.gain.setValueAtTime(loud, at + note.length); gain.gain.linearRampToValueAtTime(0, at + note.length + RELEASE); source.stop(at + note.length + RELEASE); }
  }

  function leave(ctx: AudioContext) {
    if (!player) return;
    const { out } = player;
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setTimeout(() => out.disconnect(), 1500);
    player = null;
  }

  function look() {
    const o = output();
    if (!o || o.ctx.state !== 'running') return;
    const { ctx } = o, now = ctx.currentTime;
    const wanted = LEVEL[place] * volume;
    if (!master) { master = ctx.createGain(); master.gain.value = 0; master.connect(o.out); }
    if (wanted !== level) { level = wanted; master.gain.setTargetAtTime(level, now, 0.4); }
    if (place === 'off') { leave(ctx); if (timer) clearInterval(timer); timer = null; return; }
    const song = SONG[place];
    if (player && (player.song !== song || player.season !== season)) leave(ctx);
    if (!player) {
      // A song with half the band is worse than one that starts a moment later.
      if (!bank.ready(BAND_KEYS)) return;
      const out = ctx.createGain();
      out.connect(master);
      player = { song, season, next: createSong(song, season), nextAt: now + 0.1, out, seats: new Map() };
    }
    if (player.nextAt < now) player.nextAt = now + 0.05;
    while (player.nextAt < now + AHEAD) {
      const bar = player.next();
      // Turned off, it only keeps count, so that it comes back where it would have been.
      if (level) for (const note of bar.notes) strike(ctx, player, note, player.nextAt + note.at);
      player.nextAt += bar.seconds;
    }
  }

  return {
    play(where: MusicPlace, when: Season) { place = where; season = when; timer ??= setInterval(look, LOOK_EVERY); look(); },
    /** To be called when the audio context wakes up. */
    woken() { if (timer) look(); },
    setVolume(v: number) { volume = Math.min(1, Math.max(0, v)); if (timer) look(); },
  };
}
