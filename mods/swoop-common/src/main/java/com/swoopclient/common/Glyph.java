package com.swoopclient.common;

/**
 * One-colour pixel icons for the menu's own parts (its sections, the search box, a favourite's
 * star), drawn in whatever colour the text beside them has. Shared by every Minecraft version;
 * modules have their own, coloured icons (tools/module_icons.py).
 */
public enum Glyph {
	MODS(
			"#####..#####",
			"#####..#####",
			"#####..#####",
			"#####..#####",
			"#####..#####",
			"............",
			"............",
			"#####..#####",
			"#####..#...#",
			"#####..#...#",
			"#####..#...#",
			"#####..#####"),
	HUD(
			"############",
			"#..........#",
			"#.####.....#",
			"#.####..##.#",
			"#.......##.#",
			"#.......##.#",
			"#..........#",
			"#.######...#",
			"#..........#",
			"############",
			"....####....",
			"..########.."),
	PROFILES(
			"....####....",
			"...######...",
			"...######...",
			"...######...",
			"...######...",
			"....####....",
			"............",
			"..########..",
			".##########.",
			"############",
			"############",
			"############"),
	FRIENDS(
			"............",
			"...###......",
			"..#####.##..",
			"..#####.###.",
			"..#####.###.",
			"...###..##..",
			"............",
			".######.###.",
			"########.###",
			"########.###",
			"########.###",
			"............"),
	SETTINGS(
			"....####....",
			".##.####.##.",
			".##########.",
			"..###..###..",
			"####....####",
			"###......###",
			"###......###",
			"####....####",
			"..###..###..",
			".##########.",
			".##.####.##.",
			"....####...."),
	SEARCH(
			".####....",
			"#....#...",
			"#....#...",
			"#....#...",
			"#....#...",
			".#####...",
			".....##..",
			"......##.",
			".......##"),
	STAR(
			"....#....",
			"....#....",
			"...###...",
			"#########",
			".#######.",
			"..#####..",
			"..#####..",
			".###.###.",
			".#.....#."),
	STAR_EMPTY(
			"....#....",
			"....#....",
			"...#.#...",
			"####.####",
			".#.....#.",
			"..#...#..",
			"..#.#.#..",
			".##.#.##.",
			".#.....#."),
	BACK(
			"...#",
			"..##",
			".##.",
			"##..",
			".##.",
			"..##",
			"...#"),
	LOCK(
			"..####..",
			".#....#.",
			".#....#.",
			".#....#.",
			"########",
			"########",
			"###..###",
			"###..###",
			"########",
			"########");

	/** The filled pixels as few rectangles: x, y, width, height, one after another. */
	private final int[] rects;
	private final int width;
	private final int height;

	Glyph(String... rows) {
		width = rows[0].length();
		height = rows.length;
		int[] out = new int[width * height * 4];
		int n = 0;
		for (int y = 0; y < height; y++) {
			String row = rows[y];
			if (row.length() != width) {
				throw new IllegalArgumentException(name() + ": row " + y + " isn't " + width + " wide");
			}
			for (int x = 0; x < width; x++) {
				int from = x;
				while (x < width && row.charAt(x) == '#') {
					x++;
				}
				if (x == from) {
					continue;
				}
				// The same run on the row above: that rectangle grows down.
				int above = 0;
				while (above < n && !(out[above] == from && out[above + 2] == x - from && out[above + 1] + out[above + 3] == y)) {
					above += 4;
				}
				if (above < n) {
					out[above + 3]++;
				} else {
					out[n++] = from;
					out[n++] = y;
					out[n++] = x - from;
					out[n++] = 1;
				}
			}
		}
		rects = java.util.Arrays.copyOf(out, n);
	}

	public int width() {
		return width;
	}

	public int height() {
		return height;
	}

	/** Draws one rectangle of pixels. */
	public interface Painter {
		void rect(int x, int y, int w, int h);
	}

	/** Every filled pixel once, as rectangles, with the icon's top left at (x, y). */
	public void paint(int x, int y, Painter painter) {
		for (int i = 0; i < rects.length; i += 4) {
			painter.rect(x + rects[i], y + rects[i + 1], rects[i + 2], rects[i + 3]);
		}
	}
}
