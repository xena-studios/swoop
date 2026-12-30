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

	/** The filled runs, as x, y, length, one after another. */
	private final int[] runs;
	private final int width;
	private final int height;

	Glyph(String... rows) {
		width = rows[0].length();
		height = rows.length;
		int[] out = new int[width * height * 3];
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
				if (x > from) {
					out[n++] = from;
					out[n++] = y;
					out[n++] = x - from;
				}
			}
		}
		runs = java.util.Arrays.copyOf(out, n);
	}

	public int width() {
		return width;
	}

	public int height() {
		return height;
	}

	/** Draws one run of pixels. */
	public interface Painter {
		void run(int x, int y, int length);
	}

	/** Every run of filled pixels, with the icon's top left at (x, y). */
	public void paint(int x, int y, Painter painter) {
		for (int i = 0; i < runs.length; i += 3) {
			painter.run(x + runs[i], y + runs[i + 1], runs[i + 2]);
		}
	}
}
