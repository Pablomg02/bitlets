/** Computes every sound away from the main thread, so that the game never loses a frame to it. */
import { renderSound } from './engine.ts';
import { type SoundName, SOUND_NAMES, takesOf } from './sounds.ts';

export interface Rendered { name: SoundName; take: number; samples: Float32Array<ArrayBuffer> }

const post = postMessage as (message: Rendered, transfer: Transferable[]) => void;
addEventListener('message', (e: MessageEvent<number>) => {
  // Menus come first: they are what the player touches while the rest is on its way.
  for (const name of SOUND_NAMES.toReversed()) for (let take = 0; take < takesOf(name); take++) {
    const samples = renderSound(name, take, e.data);
    post({ name, take, samples }, [samples.buffer]);
  }
});
