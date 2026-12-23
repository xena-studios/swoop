// Hand-built PNGs for the reader's edge cases: any chunks, any header fields.
import { crc32 } from "../../src/png.ts";

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export function chunk(type: string, data: Uint8Array, badCrc = false): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  v.setUint32(8 + data.length, crc32(out, 4, 8 + data.length) ^ (badCrc ? 1 : 0));
  return out;
}

export function ihdr(
  width: number,
  height: number,
  depth = 8,
  colorType = 6,
  interlace = 0,
): Uint8Array {
  const d = new Uint8Array(13);
  const v = new DataView(d.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  d.set([depth, colorType, 0, 0, interlace], 8);
  return chunk("IHDR", d);
}

export async function zlib(data: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export function png(...chunks: Uint8Array[]): Uint8Array {
  const parts = [new Uint8Array(SIG), ...chunks];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export const iend = () => chunk("IEND", new Uint8Array(0));

/** Filtered scanlines: each row gets `filter` and raw bytes `rowBytes(y)`. */
export function scanlines(
  height: number,
  filter: (y: number) => number,
  row: (y: number) => Uint8Array,
): Uint8Array {
  const parts: number[] = [];
  for (let y = 0; y < height; y++) parts.push(filter(y), ...row(y));
  return new Uint8Array(parts);
}
