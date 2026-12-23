package com.swoopclient.common.menus;

import java.util.ArrayList;
import java.util.List;

/**
 * Where everything in a menu goes, for a preset, the player's layout and a screen size. Pure
 * arithmetic in GUI pixels, so it's shared by every Minecraft version and easy to test; the
 * game side only draws at the boxes this returns.
 */
public final class MenuGeometry {
	/** How a button is drawn. */
	public enum Style {
		/** Label centred, no icon. */
		CENTER,
		/** Icon on the left, label after it. */
		ROW,
		/** A square icon tile; the label shows on hover. */
		TILE
	}

	/** How the logo is drawn: the mark above the wordmark, or beside it. */
	public enum LogoStyle {
		STACKED,
		INLINE
	}

	/** Decoration drawn behind the buttons. */
	public enum PanelStyle {
		/** A raised block with a solid bottom edge. */
		BLOCK,
		/** A full-height strip down the left side. */
		STRIP,
		/** A rounded bar holding the dock icons. */
		DOCK
	}

	public static final class Box {
		public final int x;
		public final int y;
		public final int w;
		public final int h;

		public Box(int x, int y, int w, int h) {
			this.x = x;
			this.y = y;
			this.w = w;
			this.h = h;
		}

		public boolean contains(int px, int py) {
			return px >= x && py >= y && px < x + w && py < y + h;
		}

		public Box at(int nx, int ny) {
			return new Box(nx, ny, w, h);
		}

		@Override
		public String toString() {
			return "[" + x + "," + y + " " + w + "x" + h + "]";
		}
	}

	/** One button's place. */
	public static final class ButtonBox {
		public final MenuItem item;
		public final Box box;
		public final Style style;

		ButtonBox(MenuItem item, Box box, Style style) {
			this.item = item;
			this.box = box;
			this.style = style;
		}
	}

	public static final class Logo {
		public final Box box;
		public final LogoStyle style;
		/** Pixel scale of the mark (16x16) and the wordmark (43x10). */
		public final int markScale;
		public final int wordScale;

		Logo(Box box, LogoStyle style, int markScale, int wordScale) {
			this.box = box;
			this.style = style;
			this.markScale = markScale;
			this.wordScale = wordScale;
		}

		/** The same logo in another box of the same size (a menu that keeps the game's own positions). */
		public Logo at(Box moved) {
			return new Logo(moved, style, markScale, wordScale);
		}
	}

	public static final class Result {
		public final List<ButtonBox> buttons = new ArrayList<ButtonBox>();
		/** Null when the logo is off. */
		public Logo logo;
		/** Null when the preset has no panel. */
		public Box panel;
		public PanelStyle panelStyle = PanelStyle.BLOCK;
		/** Space for information cards (Sidebar), or null when there's no room. */
		public Box cards;

		public ButtonBox find(String id) {
			for (ButtonBox b : buttons) {
				if (b.item.id.equals(id)) {
					return b;
				}
			}
			return null;
		}
	}

	public static final int MARK = 16;
	public static final int WORD_W = 43;
	public static final int WORD_H = 10;
	public static final int GAP = 4;
	public static final int PANEL_DEPTH = 3;

	private MenuGeometry() {
	}

	/**
	 * @param buttonH the height of a normal button in this theme (22 for Swoop's)
	 */
	public static Result compute(MenuPreset preset, MenuLayout layout, int w, int h, int buttonH) {
		return compute(preset, layout, w, h, buttonH, 0, 0);
	}

	/**
	 * @param keepW the width of a corner at the bottom left the buttons keep clear of (Forge's and
	 *     NeoForge's version lines on the title screen), 0 for none
	 * @param keepH that corner's height
	 */
	public static Result compute(MenuPreset preset, MenuLayout layout, int w, int h, int buttonH, int keepW, int keepH) {
		// Small windows: shrink the logo, then drop it, then make buttons shorter, until it fits.
		int[][] tries = {{0, 0}, {-1, 0}, {-2, 0}, {NO_LOGO, 0}, {NO_LOGO, 4}, {NO_LOGO, 6}};
		Result r = null;
		for (int[] t : tries) {
			if (t[0] == NO_LOGO && !layout.logo && r != null && t[1] == 0) {
				continue;
			}
			Ctx c = new Ctx(layout, w, h, Math.max(14, buttonH - t[1]), t[0] == NO_LOGO ? false : layout.logo,
					t[0] == NO_LOGO ? 0 : t[0], keepW, keepH);
			r = once(preset, c);
			if (fits(r, w, h)) {
				break;
			}
		}
		applyPlacements(r, layout, w, h);
		return r;
	}

	private static final int NO_LOGO = Integer.MIN_VALUE;

	/** The inputs of one attempt at a layout. */
	private static final class Ctx {
		final MenuLayout layout;
		final int w;
		final int h;
		final int bh;
		final boolean logo;
		final int logoAdjust;
		final int keepW;
		final int keepH;

		Ctx(MenuLayout layout, int w, int h, int bh, boolean logo, int logoAdjust, int keepW, int keepH) {
			this.keepW = keepW;
			this.keepH = keepH;
			this.layout = layout;
			this.w = w;
			this.h = h;
			this.bh = bh;
			this.logo = logo;
			this.logoAdjust = logoAdjust;
		}

		int scale(int base) {
			return Math.max(1, base + layout.logoStep + logoAdjust);
		}
	}

	private static Result once(MenuPreset preset, Ctx c) {
		Result r = new Result();
		List<MenuItem> items = c.layout.visible();
		switch (preset) {
			case CLASSIC:
				classic(r, c, items);
				break;
			case SIDEBAR:
				sidebar(r, c, items);
				break;
			case DOCK:
				dock(r, c, items);
				break;
			case COMPACT:
				compact(r, c, items);
				break;
			case CENTRED:
			default:
				swoop(r, c, items);
				break;
		}
		return r;
	}

	private static boolean fits(Result r, int w, int h) {
		for (ButtonBox b : r.buttons) {
			if (b.box.y < 0 || b.box.y + b.box.h > h - 2 || b.box.x < 0 || b.box.x + b.box.w > w) {
				return false;
			}
		}
		if (r.panel != null && r.panelStyle == PanelStyle.BLOCK && r.panel.y + r.panel.h > h) {
			return false;
		}
		return r.logo == null || r.logo.box.y >= 0;
	}

	// ------------------------------------------------------------------ presets

	private static void swoop(Result r, Ctx c, List<MenuItem> items) {
		MenuLayout layout = c.layout;
		int w = c.w;
		int h = c.h;
		int bh = c.bh;
		boolean roomy = h >= 300;
		int markScale = c.scale(roomy ? 3 : 2);
		int wordScale = c.scale(roomy ? 4 : 3);
		int pad = roomy ? 10 : 8;
		int markGap = roomy ? 8 : 6;
		int panelW = Math.min(w - 16, layout.panelWidth > 0 ? layout.panelWidth : 204);
		List<List<MenuItem>> rows = rows(items, true);
		int panelH = pad * 2 + rows.size() * bh + Math.max(0, rows.size() - 1) * GAP + PANEL_DEPTH;
		int header = c.logo ? MARK * markScale + markGap + WORD_H * wordScale : 0;
		int gapToPanel = c.logo ? (roomy ? 18 : 9) : 0;
		int total = header + gapToPanel + panelH;
		int top = Math.max(6, (h - total) / 2 - 6);
		if (c.logo) {
			int lw = Math.max(MARK * markScale, WORD_W * wordScale);
			r.logo = new Logo(new Box((w - lw) / 2, top, lw, header), LogoStyle.STACKED, markScale, wordScale);
		}
		int px = (w - panelW) / 2;
		int py = top + header + gapToPanel;
		r.panel = new Box(px, py, panelW, panelH);
		r.panelStyle = PanelStyle.BLOCK;
		stack(r, rows, px + pad, py + pad, panelW - pad * 2, bh, GAP, Style.CENTER);
	}

	private static void classic(Result r, Ctx c, List<MenuItem> items) {
		MenuLayout layout = c.layout;
		int w = c.w;
		int h = c.h;
		int bh = c.bh;
		int s = c.scale(3);
		int logoH = MARK * s;
		int bw = Math.min(w - 16, layout.panelWidth > 0 ? layout.panelWidth : 200);
		int y = layout.screen == MenuScreen.TITLE ? h / 4 + 48 : h / 4 + 8;
		if (c.logo) {
			int lw = MARK * s + 6 + WORD_W * s;
			int ly = layout.screen == MenuScreen.TITLE ? 30 : Math.max(8, h / 4 - 8 - logoH - 14);
			r.logo = new Logo(new Box((w - lw) / 2, ly, lw, logoH), LogoStyle.INLINE, s, s);
			y = Math.max(y, ly + logoH + 12);
		} else if (layout.screen == MenuScreen.PAUSE) {
			y = h / 4 + 8;
		}
		int x = (w - bw) / 2;
		boolean sawFull = false;
		boolean spaced = false;
		for (List<MenuItem> row : rows(items, true)) {
			// Vanilla's title screen leaves a gap above its pair of half-width buttons.
			if (row.size() == 2 && sawFull && !spaced && layout.screen == MenuScreen.TITLE) {
				y += 12;
				spaced = true;
			}
			row(r, row, x, y, bw, bh, GAP, Style.CENTER);
			sawFull |= row.size() == 1;
			y += bh + 2;
		}
	}

	private static void sidebar(Result r, Ctx c, List<MenuItem> items) {
		MenuLayout layout = c.layout;
		int w = c.w;
		int h = c.h;
		int bh = c.bh;
		int m = Math.max(12, w / 28);
		int colW = layout.panelWidth > 0 ? Math.min(layout.panelWidth, w - 2 * m) : clamp(Math.round(w * 0.3f), 140, 190);
		int s = c.scale(2);
		int logoH = c.logo ? MARK * s : 0;
		if (c.logo) {
			int lw = MARK * s + 6 + WORD_W * s;
			r.logo = new Logo(new Box(m, m, lw, logoH), LogoStyle.INLINE, s, s);
		}
		int rowH = bh + 2;
		int gap = 4;
		int listH = items.size() * rowH + Math.max(0, items.size() - 1) * gap;
		int start = Math.max(m + logoH + 18, (h - listH) / 2);
		// The column sits on the left: it ends above the kept corner (Forge's version lines).
		int bottom = h - Math.max(m, c.keepH > 0 ? c.keepH + 4 : 0);
		if (start + listH > bottom) {
			start = Math.max(m + logoH + 8, bottom - listH);
		}
		int y = start;
		for (MenuItem i : items) {
			r.buttons.add(new ButtonBox(i, new Box(m, y, colW, rowH), Style.ROW));
			y += rowH + gap;
		}
		r.panel = new Box(0, 0, colW + 2 * m, h);
		r.panelStyle = PanelStyle.STRIP;
		int cx = colW + 3 * m;
		int cw = w - cx - m;
		if (cw >= 150) {
			r.cards = new Box(cx, start, Math.min(cw, 260), Math.max(40, Math.min(h - start - m, 200)));
		}
	}

	private static void dock(Result r, Ctx c, List<MenuItem> items) {
		int w = c.w;
		int h = c.h;
		int n = Math.max(1, items.size());
		int gap = 6;
		int pad = 8;
		int tile = 30;
		int avail = w - 16 - pad * 2 - (n - 1) * gap;
		if (tile * n > avail) {
			tile = Math.max(18, avail / n);
		}
		int dockW = n * tile + (n - 1) * gap + pad * 2;
		int dockH = tile + pad * 2;
		int dockX = (w - dockW) / 2;
		int dockY = h - dockH - Math.max(10, h / 20);
		if (c.keepH > 0 && dockX < c.keepW) {
			dockY = Math.min(dockY, h - c.keepH - 4 - dockH); // above the kept corner it would cover
		}
		r.panel = new Box(dockX, dockY, dockW, dockH);
		r.panelStyle = PanelStyle.DOCK;
		int x = dockX + pad;
		for (MenuItem i : items) {
			r.buttons.add(new ButtonBox(i, new Box(x, dockY + pad, tile, tile), Style.TILE));
			x += tile + gap;
		}
		if (c.logo) {
			int ms = c.scale(h >= 300 ? 4 : 3);
			int ws = c.scale(h >= 300 ? 5 : 4);
			int lw = Math.max(MARK * ms, WORD_W * ws);
			int lh = MARK * ms + 8 + WORD_H * ws;
			int ly = Math.max(8, (dockY - lh) / 2 - 4);
			r.logo = new Logo(new Box((w - lw) / 2, ly, lw, lh), LogoStyle.STACKED, ms, ws);
		}
	}

	private static void compact(Result r, Ctx c, List<MenuItem> items) {
		MenuLayout layout = c.layout;
		int w = c.w;
		int h = c.h;
		int bh = Math.min(18, c.bh);
		int gap = 3;
		int bw = Math.min(w - 16, layout.panelWidth > 0 ? layout.panelWidth : 150);
		int s = c.scale(2);
		List<List<MenuItem>> rows = rows(items, true);
		int listH = rows.size() * bh + Math.max(0, rows.size() - 1) * gap;
		int logoH = c.logo ? MARK * s + 4 + WORD_H * s : 0;
		int gapToList = c.logo ? 10 : 0;
		int top = Math.max(6, (h - logoH - gapToList - listH) / 2);
		if (c.logo) {
			int lw = Math.max(MARK * s, WORD_W * s);
			r.logo = new Logo(new Box((w - lw) / 2, top, lw, logoH), LogoStyle.STACKED, s, s);
		}
		stack(r, rows, (w - bw) / 2, top + logoH + gapToList, bw, bh, gap, Style.CENTER);
	}

	// ------------------------------------------------------------------ helpers

	/** Group items into rows: two consecutive half-width items share a row when {@code pair}. */
	static List<List<MenuItem>> rows(List<MenuItem> items, boolean pair) {
		List<List<MenuItem>> rows = new ArrayList<List<MenuItem>>();
		for (int i = 0; i < items.size(); i++) {
			MenuItem a = items.get(i);
			List<MenuItem> row = new ArrayList<MenuItem>();
			row.add(a);
			if (pair && a.half && i + 1 < items.size() && items.get(i + 1).half) {
				row.add(items.get(++i));
			}
			rows.add(row);
		}
		return rows;
	}

	private static void stack(Result r, List<List<MenuItem>> rows, int x, int y, int width, int bh, int gap, Style style) {
		for (List<MenuItem> row : rows) {
			row(r, row, x, y, width, bh, gap, style);
			y += bh + gap;
		}
	}

	private static void row(Result r, List<MenuItem> row, int x, int y, int width, int bh, int gap, Style style) {
		if (row.size() == 1) {
			r.buttons.add(new ButtonBox(row.get(0), new Box(x, y, width, bh), style));
		} else {
			int half = (width - gap) / 2;
			r.buttons.add(new ButtonBox(row.get(0), new Box(x, y, half, bh), style));
			r.buttons.add(new ButtonBox(row.get(1), new Box(x + half + gap, y, width - half - gap, bh), style));
		}
	}

	/** Things the player dragged go where they put them; the rest stay where the preset put them. */
	private static void applyPlacements(Result r, MenuLayout layout, int w, int h) {
		for (int i = 0; i < r.buttons.size(); i++) {
			ButtonBox b = r.buttons.get(i);
			Placement p = b.item.placement;
			if (p != null) {
				r.buttons.set(i, new ButtonBox(b.item, b.box.at(p.x(b.box.w, w), p.y(b.box.h, h)), b.style));
			}
		}
		if (r.logo != null && layout.logoAt != null) {
			Box lb = r.logo.box;
			r.logo = new Logo(lb.at(layout.logoAt.x(lb.w, w), layout.logoAt.y(lb.h, h)), r.logo.style, r.logo.markScale, r.logo.wordScale);
		}
	}

	private static int clamp(int v, int lo, int hi) {
		return Math.max(lo, Math.min(hi, v));
	}
}
