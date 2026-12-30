import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = join(import.meta.dirname, '../public/guide');
const known = new Map<string, [number, number]>();
/** Width and height of a picture of the guide, read from its header. */
export function sizeOf(name: string): [number, number] {
  let size = known.get(name); if (size) return size;
  const b = readFileSync(join(folder, `${name}.webp`)), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') size = [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  else if (kind === 'VP8L') { const v = b.readUInt32LE(21); size = [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  else if (kind === 'VP8X') size = [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  else throw new Error(`${name}.webp is not a WebP picture`);
  known.set(name, size); return size;
}
