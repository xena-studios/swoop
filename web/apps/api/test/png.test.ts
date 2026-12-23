import { describe, expect, it } from "vitest";
import { decodeSkinPng, encodePng, PngError, sanitizeSkin } from "../src/png.ts";
import { skinPng } from "./helpers/api.ts";
import { chunk, iend, ihdr, png, scanlines, zlib } from "./helpers/png.ts";

describe("skin PNGs", () => {
  it("round-trips RGBA pixels", async () => {
    const rgba = new Uint8Array(64 * 64 * 4).map((_, i) => (i * 7) & 255);
    const out = await decodeSkinPng(await encodePng({ width: 64, height: 64, rgba }));
    expect(out.width).toBe(64);
    expect(out.rgba).toEqual(rgba);
  });

  it("undoes every filter type", async () => {
    // RGB rows; each row uses filter y % 5, with bytes chosen so the filters matter.
    const want = new Uint8Array(64 * 32 * 4);
    const rows: Uint8Array[] = [];
    for (let y = 0; y < 32; y++) {
      const r = new Uint8Array(64 * 3);
      for (let x = 0; x < 64 * 3; x++) r[x] = (x * 13 + y * 31) & 255;
      rows.push(r);
      for (let x = 0; x < 64; x++)
        want.set(
          [r[x * 3] as number, r[x * 3 + 1] as number, r[x * 3 + 2] as number, 255],
          (y * 64 + x) * 4,
        );
    }
    const filtered = (y: number): Uint8Array => {
      const f = y % 5;
      const cur = rows[y] as Uint8Array;
      const prev = y > 0 ? (rows[y - 1] as Uint8Array) : new Uint8Array(cur.length);
      return cur.map((v, x) => {
        const a = x >= 3 ? (cur[x - 3] as number) : 0;
        const b = prev[x] as number;
        const c = x >= 3 ? (prev[x - 3] as number) : 0;
        const paeth = () => {
          const p = a + b - c;
          const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
          return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        };
        const pred = [0, a, b, (a + b) >> 1, paeth()][f] as number;
        return (v - pred) & 255;
      });
    };
    const data = await zlib(scanlines(32, (y) => y % 5, filtered));
    const img = await decodeSkinPng(png(ihdr(64, 32, 8, 2), chunk("IDAT", data), iend()));
    expect(img.rgba).toEqual(want);
  });

  it("reads palette skins with transparency and drops metadata", async () => {
    const plte = chunk("PLTE", new Uint8Array([255, 0, 0, 0, 0, 255]));
    const trns = chunk("tRNS", new Uint8Array([0]));
    const text = chunk("tEXt", new TextEncoder().encode("Comment\0hello"));
    const data = await zlib(
      scanlines(
        64,
        () => 0,
        (y) => new Uint8Array(64).fill(y & 1),
      ),
    );
    const { png: clean, image } = await sanitizeSkin(
      png(ihdr(64, 64, 8, 3), plte, trns, text, chunk("IDAT", data), iend()),
    );
    expect(Array.from(image.rgba.subarray(0, 4))).toEqual([255, 0, 0, 0]);
    expect(Array.from(image.rgba.subarray(64 * 4, 64 * 4 + 4))).toEqual([0, 0, 255, 255]);
    const asText = new TextDecoder("latin1").decode(clean);
    expect(asText).not.toContain("tEXt");
    expect(asText).not.toContain("hello");
    expect(asText).not.toContain("PLTE");
  });

  it("refuses anything that isn't plainly a skin", async () => {
    const good = await skinPng();
    const idat = chunk("IDAT", await zlib(new Uint8Array(64 * 65 * 4 + 64)));
    const cases: [string, Uint8Array][] = [
      ["not a png", new TextEncoder().encode("GIF89a........")],
      ["wrong size", await encodePng({ width: 32, height: 32, rgba: new Uint8Array(32 * 32 * 4) })],
      ["trailing bytes", new Uint8Array([...good, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])],
      ["bad crc", png(ihdr(64, 64), chunk("IDAT", new Uint8Array(4), true), iend())],
      ["16-bit", png(ihdr(64, 64, 16, 6), idat, iend())],
      ["interlaced", png(ihdr(64, 64, 8, 6, 1), idat, iend())],
      ["unknown critical chunk", png(ihdr(64, 64), chunk("ZZZZ", new Uint8Array(1)), idat, iend())],
      ["too much pixel data", png(ihdr(64, 64), idat, iend())],
      ["no end", png(ihdr(64, 64), idat)],
      ["too big", new Uint8Array(30 * 1024)],
    ];
    for (const [what, bytes] of cases) {
      await expect(decodeSkinPng(bytes), what).rejects.toBeInstanceOf(PngError);
    }
  });

  it("accepts the old 64×32 size", async () => {
    const img = await decodeSkinPng(await skinPng(32));
    expect([img.width, img.height]).toEqual([64, 32]);
  });
});
