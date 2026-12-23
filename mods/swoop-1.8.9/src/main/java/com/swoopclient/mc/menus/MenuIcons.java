package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Textures;

import java.util.HashMap;
import java.util.Map;

/** Small 8x8 pixel icons for menu buttons, drawn in one colour. */
public final class MenuIcons {
	public static final int SIZE = 8;
	private static final Map<String, String[]> ICONS = new HashMap<String, String[]>();

	static {
		ICONS.put("world", new String[] {
				"########",
				"########",
				"#.#.#.##",
				"#......#",
				"#.#..#.#",
				"#......#",
				"#..#...#",
				"########"});
		ICONS.put("server", new String[] {
				"########",
				"#.#....#",
				"########",
				"........",
				"########",
				"#.#....#",
				"########",
				"........"});
		ICONS.put("options", new String[] {
				"...##...",
				".######.",
				".##..##.",
				"###..###",
				"###..###",
				".##..##.",
				".######.",
				"...##..."});
		ICONS.put("mods", new String[] { // a puzzle piece
				"...##...",
				"...##...",
				"######..",
				"#.....##",
				"#.....##",
				"######..",
				"...##...",
				"...##..."});
		ICONS.put("quit", new String[] {
				"...##...",
				".#.##.#.",
				"#..##..#",
				"#......#",
				"#......#",
				"#......#",
				".#....#.",
				"..####.."});
		ICONS.put("resume", new String[] {
				".#......",
				".##.....",
				".###....",
				".####...",
				".####...",
				".###....",
				".##.....",
				".#......"});
		ICONS.put("trophy", new String[] {
				"########",
				"#.####.#",
				"#.####.#",
				".######.",
				"..####..",
				"...##...",
				"..####..",
				".######."});
		ICONS.put("stats", new String[] {
				"......##",
				"......##",
				"...##.##",
				"...##.##",
				"##.##.##",
				"##.##.##",
				"##.##.##",
				"########"});
		ICONS.put("lan", new String[] {
				"####....",
				"#..#....",
				"####....",
				".#......",
				".#..####",
				".####..#",
				"....####",
				"........"});
		ICONS.put("folder", new String[] {
				"###.....",
				"########",
				"#......#",
				"#......#",
				"#......#",
				"#......#",
				"########",
				"........"});
		ICONS.put("dot", new String[] {
				"........",
				"..####..",
				".######.",
				".######.",
				".######.",
				".######.",
				"..####..",
				"........"});
	}

	private MenuIcons() {
	}

	/** Draw {@code icon} with its top-left at (x, y), each icon pixel {@code px} screen pixels. */
	public static void draw(String icon, int x, int y, int px, int argb) {
		if ("swoop".equals(icon)) {
			// The real mark (16x16 art at half the scale fills 8x8 icon pixels), in the icon's
			// colour, so it reads on a light button as well as a dark one.
			Draw.texture(Textures.MARK, x, y, SIZE * px, SIZE * px, Draw.fade(argb));
			return;
		}
		String[] rows = ICONS.get(icon);
		if (rows == null) {
			rows = ICONS.get("dot");
		}
		for (int r = 0; r < rows.length; r++) {
			String row = rows[r];
			int run = -1;
			for (int c = 0; c <= row.length(); c++) {
				boolean on = c < row.length() && row.charAt(c) == '#';
				if (on && run < 0) {
					run = c;
				} else if (!on && run >= 0) {
					Draw.rect(x + run * px, y + r * px, (c - run) * px, px, argb);
					run = -1;
				}
			}
		}
	}
}
