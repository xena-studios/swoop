// Skin pictures: a strict PNG reader and a plain RGBA PNG writer, so every stored skin is the
// Worker's own re-encoding (IHDR, IDAT, IEND and nothing else). Text chunks, colour profiles,
// trailing bytes and anything else a file carried are gone, and a file that isn't plainly a
// small 8-bit PNG is refused rather than guessed at. Pure Web APIs (CompressionStream), so it
// runs the same in the Worker and the tests.

export class PngError extends Error {}

export interface Image {
  width: number;
  height: number;
  /** width × height × 4 bytes, row by row. */
  rgba: Uint8Array;
}

/** Sizes Minecraft draws as a skin: 64×64, and the old 64×32. */
export const SKIN_SIZES: [number, number][] = [
  [64, 64],
  [64, 32],
];

/** Uploads bigger than this are refused before decoding (a 64×64 skin is a few KiB). */
export const MAX_PNG_BYTES = 24 * 1024;

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array, start = 0, end = bytes.length): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++)
    c = (CRC_TABLE[(c ^ (bytes[i] as number)) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Channels per pixel by PNG colour type (8-bit only). */
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/**
 * Reads a skin PNG into RGBA. Refuses: a bad signature or chunk CRC, unknown critical chunks,
 * anything but 8 bits per channel, interlacing, sizes other than `SKIN_SIZES`, pixel data that
 * doesn't inflate to exactly the right length, and bytes after IEND.
 */
export async function decodeSkinPng(bytes: Uint8Array): Promise<Image> {
  return decodePng(bytes, {
    maxBytes: MAX_PNG_BYTES,
    tooBig: "The file is too big for a skin.",
    fits: (w, h) => SKIN_SIZES.some(([sw, sh]) => sw === w && sh === h),
    wrongSize: "Skins are 64×64 (or the old 64×32).",
  });
}

/** What a PNG must be to be read: its size in bytes and its dimensions. */
export interface PngRules {
  maxBytes: number;
  tooBig: string;
  fits: (width: number, height: number) => boolean;
  wrongSize: string;
}

/** The strict reader behind `decodeSkinPng`, for other pictures (cosmetic textures) with
 *  their own size rules. */
export async function decodePng(bytes: Uint8Array, rules: PngRules): Promise<Image> {
  if (bytes.length > rules.maxBytes) throw new PngError(rules.tooBig);
  if (bytes.length < 8 || SIGNATURE.some((b, i) => bytes[i] !== b)) {
    throw new PngError("That isn't a PNG.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = -1;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  let ended = false;
  let first = true;

  while (pos < bytes.length) {
    if (ended) throw new PngError("The file has data after its end.");
    if (pos + 12 > bytes.length) throw new PngError("The file is cut short.");
    const length = view.getUint32(pos);
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
    const dataStart = pos + 8;
    const dataEnd = dataStart + length;
    if (length > bytes.length || dataEnd + 4 > bytes.length)
      throw new PngError("The file is cut short.");
    if (crc32(bytes, pos + 4, dataEnd) !== view.getUint32(dataEnd)) {
      throw new PngError("The file is damaged (bad checksum).");
    }
    const data = bytes.subarray(dataStart, dataEnd);
    if (first && type !== "IHDR") throw new PngError("The file doesn't start with a header.");
    first = false;

    switch (type) {
      case "IHDR": {
        if (length !== 13) throw new PngError("The header is malformed.");
        width = view.getUint32(dataStart);
        height = view.getUint32(dataStart + 4);
        const depth = data[8] as number;
        colorType = data[9] as number;
        const [compression, filter, interlace] = [data[10], data[11], data[12]];
        if (!rules.fits(width, height)) throw new PngError(rules.wrongSize);
        if (depth !== 8 || !(colorType in CHANNELS)) {
          throw new PngError("Only 8-bit PNGs are accepted.");
        }
        if (compression !== 0 || filter !== 0) throw new PngError("The header is malformed.");
        if (interlace !== 0) throw new PngError("Interlaced PNGs aren't accepted.");
        break;
      }
      case "PLTE":
        if (length % 3 !== 0 || length === 0 || length > 768)
          throw new PngError("The palette is malformed.");
        palette = data;
        break;
      case "tRNS":
        trns = data;
        break;
      case "IDAT":
        idat.push(data);
        break;
      case "IEND":
        ended = true;
        break;
      default:
        // Ancillary chunks (lowercase first letter: text, gamma, profiles) are dropped;
        // an unknown critical one means a file this reader can't trust.
        if ((type.charCodeAt(0) & 0x20) === 0) throw new PngError(`Unsupported PNG chunk ${type}.`);
    }
    pos = dataEnd + 4;
  }
  if (!ended) throw new PngError("The file is cut short.");
  if (colorType === 3 && !palette) throw new PngError("The palette is missing.");
  if (idat.length === 0) throw new PngError("The file has no pixels.");

  const channels = CHANNELS[colorType] as number;
  const stride = width * channels;
  const expected = height * (1 + stride);
  const raw = await inflate(concat(idat), expected);
  if (raw.length !== expected) throw new PngError("The pixel data has the wrong length.");
  unfilter(raw, width, height, channels);
  return { width, height, rgba: toRgba(raw, width, height, colorType, palette, trns) };
}

/** Writes RGBA pixels as a plain PNG: 8-bit RGBA, no filter, nothing but IHDR/IDAT/IEND. */
export async function encodePng(img: Image): Promise<Uint8Array> {
  const { width, height, rgba } = img;
  const raw = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (1 + width * 4) + 1);
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const idat = await deflate(raw);
  return concat([
    new Uint8Array(SIGNATURE),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  v.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** zlib-inflates `data`, stopping (and refusing) past `limit` bytes: no inflation bombs. */
async function inflate(data: Uint8Array, limit: number): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"));
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) {
        await reader.cancel();
        throw new PngError("The pixel data has the wrong length.");
      }
      parts.push(value);
    }
  } catch (e) {
    if (e instanceof PngError) throw e;
    throw new PngError("The pixel data is damaged.");
  }
  return concat(parts);
}

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Undoes PNG's per-row filters in place (filter types 0–4), leaving filter bytes as they are. */
function unfilter(raw: Uint8Array, width: number, height: number, bpp: number): void {
  const stride = width * bpp;
  for (let y = 0; y < height; y++) {
    const row = y * (stride + 1);
    const filter = raw[row];
    const prev = row - (stride + 1);
    for (let x = 0; x < stride; x++) {
      const i = row + 1 + x;
      const a = x >= bpp ? (raw[i - bpp] as number) : 0;
      const b = y > 0 ? (raw[prev + 1 + x] as number) : 0;
      const c = y > 0 && x >= bpp ? (raw[prev + 1 + x - bpp] as number) : 0;
      let add: number;
      switch (filter) {
        case 0:
          add = 0;
          break;
        case 1:
          add = a;
          break;
        case 2:
          add = b;
          break;
        case 3:
          add = (a + b) >> 1;
          break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          break;
        }
        default:
          throw new PngError("The pixel data is damaged (bad filter).");
      }
      raw[i] = ((raw[i] as number) + add) & 0xff;
    }
  }
}

function toRgba(
  raw: Uint8Array,
  width: number,
  height: number,
  colorType: number,
  palette: Uint8Array | null,
  trns: Uint8Array | null,
): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  const ch = CHANNELS[colorType] as number;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const s = y * (width * ch + 1) + 1 + x * ch;
      const d = (y * width + x) * 4;
      switch (colorType) {
        case 0: {
          const g = raw[s] as number;
          const transparent =
            trns && trns.length >= 2 && (((trns[0] as number) << 8) | (trns[1] as number)) === g;
          out.set([g, g, g, transparent ? 0 : 255], d);
          break;
        }
        case 2: {
          const [r, g, b] = [raw[s] as number, raw[s + 1] as number, raw[s + 2] as number];
          const transparent =
            trns &&
            trns.length >= 6 &&
            (((trns[0] as number) << 8) | (trns[1] as number)) === r &&
            (((trns[2] as number) << 8) | (trns[3] as number)) === g &&
            (((trns[4] as number) << 8) | (trns[5] as number)) === b;
          out.set([r, g, b, transparent ? 0 : 255], d);
          break;
        }
        case 3: {
          const idx = raw[s] as number;
          if (!palette || idx * 3 + 2 >= palette.length)
            throw new PngError("The palette is too short.");
          out.set(
            [
              palette[idx * 3] as number,
              palette[idx * 3 + 1] as number,
              palette[idx * 3 + 2] as number,
              trns && idx < trns.length ? (trns[idx] as number) : 255,
            ],
            d,
          );
          break;
        }
        case 4: {
          const g = raw[s] as number;
          out.set([g, g, g, raw[s + 1] as number], d);
          break;
        }
        case 6:
          out.set(raw.subarray(s, s + 4), d);
          break;
      }
    }
  }
  return out;
}

/**
 * Checks a skin upload and returns the PNG to store: decoded strictly, then re-encoded by the
 * Worker, so nothing from the original file survives but its pixels. Old 64×32 skins stay
 * 64×32 (Minecraft converts them itself).
 */
export async function sanitizeSkin(bytes: Uint8Array): Promise<{ png: Uint8Array; image: Image }> {
  const image = await decodeSkinPng(bytes);
  return { png: await encodePng(image), image };
}
