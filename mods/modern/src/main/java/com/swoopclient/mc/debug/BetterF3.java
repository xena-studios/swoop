package com.swoopclient.mc.debug;

import com.swoopclient.common.Brand;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.mc.gui.Draw;

import java.util.ArrayList;
import java.util.List;

/**
 * Better F3: vanilla's debug screen in Swoop's look. Vanilla still decides every line, so it
 * shows exactly what vanilla's F3 would, reduced debug info included (no position or target
 * when the server or the player asks for less). On 26.x, whose F3 already groups its lines,
 * Swoop recolours the groups; on 1.20.1 it splits the lines into panels at vanilla's blank lines
 * and colours "Name: value" pairs. Left to the BetterF3 mod when it's installed.
 */
public final class BetterF3 {
	public static Module module;
	public static BoolSetting colourValues;

	private BetterF3() {
	}

	public static void register(Modules modules) {
		module = modules.register(new Module("betterf3", "Better F3", Category.QOL, true)
				.describe("A clearer F3 with panels and colours. Shows what vanilla's would.")
				.notServerBlockable());
		colourValues = module.add(new BoolSetting("colours", "Coloured values", true));
	}

	public static boolean active() {
		return module != null && module.isActive();
	}

	// ---- 26.x: colours for vanilla's own groups ----

	public static int titleBackground(int vanilla) {
		return active() ? 0xE0221A0E : vanilla;
	}

	public static int body(int vanilla) {
		return active() ? 0xC8121212 : vanilla;
	}

	public static int title(int vanilla) {
		return active() ? Brand.ACCENT : vanilla;
	}

	public static int name(int vanilla) {
		return active() && colourValues.isOn() ? Brand.TEXT_MUTED : vanilla;
	}

	public static int value(int vanilla) {
		return active() ? Brand.TEXT : vanilla;
	}

	// ---- 1.20.1: panels from vanilla's lines ----

	/** Where the last panels drawn on each side end (for other mods' lines, below them). */
	private static int bottomLeft;
	private static int bottomRight;
	/** Panels were drawn on each side since {@link #drawExtra} last ran (once per frame). */
	private static boolean drawnLeft;
	private static boolean drawnRight;

	/** Draw one side of vanilla's F3 lines as Swoop panels (Gfx active). */
	public static void drawLines(List<String> lines, boolean left, int screenWidth) {
		if (left) {
			LEFT_PANELS.clear(); // a new frame: vanilla draws the left side first
		}
		int end = drawFrom(lines, left, screenWidth, 2);
		if (left) {
			bottomLeft = end;
			drawnLeft = true;
		} else {
			bottomRight = end;
			drawnRight = true;
		}
	}

	/**
	 * Lines other mods add to F3 (Forge's debug-text event; Embeddium's renderer lines): drawn
	 * as panels under Swoop's on the same side, so nothing overlaps. When nothing was drawn yet
	 * this frame (no mod routed vanilla's lines through {@link #drawLines}), they start at the top.
	 */
	public static void drawExtra(List<String> lines, boolean left, int screenWidth) {
		boolean drawn = left ? drawnLeft : drawnRight;
		if (left && !drawn) {
			LEFT_PANELS.clear();
		}
		int y = drawn ? (left ? bottomLeft : bottomRight) + 4 : 2;
		List<String> trimmed = TRIMMED;
		trimmed.clear();
		trimmed.addAll(lines);
		while (drawn && !trimmed.isEmpty() && (trimmed.get(0) == null || trimmed.get(0).isEmpty())) {
			trimmed.remove(0);
		}
		drawFrom(trimmed, left, screenWidth, y);
		trimmed.clear();
		if (left) {
			drawnLeft = false;
		} else {
			drawnRight = false;
		}
	}

	/** Scratch lists, reused every frame (render thread). */
	private static final List<String> TRIMMED = new ArrayList<String>();
	private static final List<String> GROUP = new ArrayList<String>();

	private static int drawFrom(List<String> lines, boolean left, int screenWidth, int y) {
		int lh = 9;
		List<String> group = GROUP;
		group.clear();
		for (int i = 0; i <= lines.size(); i++) {
			String s = i < lines.size() ? lines.get(i) : null;
			if (s == null || s.isEmpty()) {
				if (!group.isEmpty()) {
					y = panel(group, left, screenWidth, y) + 4;
					group.clear();
				} else if (s != null) {
					y += lh / 2;
				}
				continue;
			}
			group.add(s);
		}
		return y;
	}

	/** The left panels drawn this frame (x, y, w, h): right panels never cover them. */
	private static final Panels LEFT_PANELS = new Panels();

	/** Rectangles (x, y, w, h) in one growing array: no new array per panel per frame. */
	private static final class Panels {
		int[] xywh = new int[4 * 16];
		int size;

		void clear() {
			size = 0;
		}

		void add(int x, int y, int w, int h) {
			if (4 * size == xywh.length) {
				xywh = java.util.Arrays.copyOf(xywh, xywh.length * 2);
			}
			int o = 4 * size++;
			xywh[o] = x;
			xywh[o + 1] = y;
			xywh[o + 2] = w;
			xywh[o + 3] = h;
		}
	}

	/** "Name:" and the rest of F3 lines, by line: most lines are the same from frame to frame. */
	private static final String[] SPLIT_LINE = new String[256];
	private static final String[] SPLIT_NAME = new String[256];
	private static final String[] SPLIT_VALUE = new String[256];

	/** Index into the split cache for {@code s} (split at {@code colon}), filling it on a miss. */
	private static int split(String s, int colon) {
		int i = (s.hashCode() ^ (s.hashCode() >>> 16)) & 255;
		String k = SPLIT_LINE[i];
		if (k == null || !(k == s || k.equals(s))) {
			SPLIT_LINE[i] = s;
			SPLIT_NAME[i] = s.substring(0, colon + 1);
			SPLIT_VALUE[i] = s.substring(colon + 1);
		}
		return i;
	}

	private static int panel(List<String> group, boolean left, int screenWidth, int y) {
		int w = 0;
		for (int i = 0; i < group.size(); i++) {
			w = Math.max(w, Draw.width(group.get(i)));
		}
		int pad = 3;
		int h = group.size() * 9 + pad * 2 - 1;
		int x = left ? 3 : screenWidth - 3 - w - pad * 2;
		if (left) {
			LEFT_PANELS.add(x, y, w + pad * 2, h);
		} else {
			// On narrow windows the two columns meet: a right panel that would cover a left one
			// (Embeddium's long renderer lines, block tags) moves down below it.
			boolean moved = true;
			while (moved) {
				moved = false;
				int[] r = LEFT_PANELS.xywh;
				for (int p = 0; p < LEFT_PANELS.size; p++) {
					int o = 4 * p;
					if (x < r[o] + r[o + 2] + 2 && r[o] < x + w + pad * 2 && y < r[o + 1] + r[o + 3] + 2 && r[o + 1] < y + h) {
						y = r[o + 1] + r[o + 3] + 4;
						moved = true;
					}
				}
			}
		}
		Draw.rect(x, y, w + pad * 2, h, 0xC8121212);
		Draw.rect(left ? x : x + w + pad * 2 - 1, y, 1, h, Brand.ACCENT);
		int ty = y + pad;
		for (int i = 0; i < group.size(); i++) {
			String s = group.get(i);
			int tx = left ? x + pad : x + pad + w - Draw.width(s);
			int colon = s.indexOf(": ");
			if (colourValues.isOn() && colon > 0 && colon < 28) {
				int k = split(s, colon);
				String name = SPLIT_NAME[k];
				Draw.text(name, tx, ty, Brand.TEXT_MUTED, false);
				Draw.text(SPLIT_VALUE[k], tx + Draw.width(name), ty, Brand.TEXT, false);
			} else {
				Draw.text(s, tx, ty, Brand.TEXT, false);
			}
			ty += 9;
		}
		return y + h;
	}
}
