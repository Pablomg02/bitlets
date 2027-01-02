import { WEAPONS, type FxEvent, type Weapon } from '@bitlets/shared';
import { createBank } from './bank.ts';
import { createEngine } from './engine.ts';
import { type MusicPlace, createMusic } from './music.ts';
import { type Season, seasonOf } from './song.ts';
import { COIN_STEPS } from './sounds.ts';

export type UiSound = 'coin' | 'buy' | 'take' | 'denied' | 'upload' | 'deleted' | 'call';
export interface Audio {
  /**
   * Call it on `pointerdown`, `pointerup` and `keydown`: browsers do not accept the start of a touch, only its end. Until then the game
   * is silent. Calling it again is free, and wakes the sound up after an interruption.
   */
  unlock(): void;
  /** `distance` in world units from the listener; `pan` from -1, left, to 1, right. */
  play(fx: FxEvent, distance: number, pan: number): void;
  ui(name: UiSound): void;
  /** Everything, music included. From 0 to 1. */
  setVolume(v: number): void;
  /** Each place has its song, and in a match it stays behind the fight. Without `season`, the date decides. It may be called before `unlock`. */
  music(where: MusicPlace, season?: Season): void;
  /** Only the music. From 0 to 1. */
  setMusicVolume(v: number): void;
}

/** Seconds without a token before the pitch starts again from the bottom. */
const STREAK_SECONDS = 0.8;
/** The simulation announces some things in pieces: six pellets, a trail of ghosts, seven puffs. Each is one sound. */
const PELLETS_SECONDS = 0.05, TRAIL_SECONDS = 0.2, PUFFS_SECONDS = 0.05, PUFFS_SPREAD = 65;
/** Radius of a deleted bit's burst: smaller ones are quieter, and those well above it are real explosions. */
const BIT_BURST = 34, BLAST_BURST = 50;
/** Wide rings below this celebrate an upload; the others push people away. */
const SHOCKWAVE = 125;
/** Warnings smaller than this come from the Goose, the others from the Firewall. */
const GOOSE_WARNING = 100;

/** A ray is made of pieces that overlap. */
const RAY_SECONDS = 0.26;

export function createAudio(): Audio {
  const bank = createBank(), engine = createEngine(bank, () => song.woken()), song = createMusic(bank, engine.output), last = new Map<string, number>();
  let streak = 0, lastCoin = -Infinity, cloaks: { x: number; y: number; at: number }[] = [];

  /** False when the same thing happened less than `seconds` ago. A trail that keeps coming, even late, stays one sound. */
  function fresh(key: string, seconds: number) {
    const now = performance.now() / 1000;
    const before = last.get(key) ?? -Infinity;
    if (last.size > 200) last.clear();
    last.set(key, now);
    return now - before >= seconds;
  }
  /** True once every so many seconds while something goes on. */
  function due(key: string, seconds: number) {
    const now = performance.now() / 1000; if (now - (last.get(key) ?? -Infinity) < seconds) return false;
    last.set(key, now); return true;
  }
  /** Puffs do not say whose they are, so those that appear together count as one cloak. */
  function newCloak(x: number, y: number) {
    const now = performance.now() / 1000;
    cloaks = cloaks.filter((c) => now - c.at < PUFFS_SECONDS);
    if (cloaks.some((c) => Math.hypot(c.x - x, c.y - y) < PUFFS_SPREAD)) return false;
    cloaks.push({ x, y, at: now });
    return true;
  }

  return {
    unlock: engine.unlock,
    setVolume: engine.setVolume,
    setMusicVolume: song.setVolume,
    music: (where, season = seasonOf(new Date())) => song.play(where, season),
    play(fx, distance, pan) {
      const at = { distance, pan };
      switch (fx.k) {
        case 'shot': if (!(WEAPONS[fx.w] as Weapon).pellets || fresh(`shot${fx.o}`, PELLETS_SECONDS)) engine.play(fx.w === 'katana' ? 'knife' : fx.w, at); break;
        case 'beam': engine.play('raygun', at); break;
        case 'ray': if (due(`ray${fx.o}`, RAY_SECONDS)) engine.play('laser', { ...at, take: Math.min(3, Math.floor(fx.r / 2.6)) }); break;
        case 'freeze': engine.play('freeze', at); break;
        case 'slash': engine.play('knife', at); break;
        case 'reload': engine.play('reload', at); break;
        case 'hook': engine.play('hook', at); break;
        case 'ghost': if (fresh(`ghost${fx.o}`, TRAIL_SECONDS)) engine.play('dash', at); break;
        case 'puff': if (newCloak(fx.x, fx.y)) engine.play('cloak', at); break;
        case 'meteor': engine.play('meteor', at); break;
        case 'frost': engine.play('frost', at); break;
        case 'spark': engine.play('impact', at); break;
        case 'guard': engine.play('guard', at); break;
        case 'pry': engine.play('pry', at); break;
        case 'lid': case 'jar': engine.play('lid', at); break;
        case 'call': engine.play('call', at); break;
        case 'fall': case 'lane': engine.play('firewall', at); break;
        case 'hurt': engine.play('hurt', at); break;
        case 'boom': if (fx.r >= BLAST_BURST) engine.play('blast', at); else engine.play('gone', { ...at, gain: Math.min(1, fx.r / BIT_BURST) }); break;
        case 'ring': engine.play(fx.wide && fx.r >= SHOCKWAVE ? 'pulse' : 'blip', at); break;
        case 'warn': engine.play(fx.r < GOOSE_WARNING ? 'goose' : 'firewall', at); break;
        // A flash is only light: whatever makes it has its own event.
        case 'flash': break;
      }
    },
    ui(name) {
      if (name !== 'coin') { engine.play(name); return; }
      const now = performance.now() / 1000;
      streak = now - lastCoin < STREAK_SECONDS ? Math.min(streak + 1, COIN_STEPS - 1) : 0;
      lastCoin = now;
      engine.play('coin', { take: streak });
    },
  };
}
