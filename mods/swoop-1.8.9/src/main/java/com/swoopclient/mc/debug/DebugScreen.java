package com.swoopclient.mc.debug;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Brand;
import com.swoopclient.common.debug.FrameStats;
import com.swoopclient.common.debug.Level;
import com.swoopclient.common.debug.Section;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Theme;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.util.Window;
import net.minecraft.util.MetricsData;

import java.util.ArrayList;
import java.util.List;

/** Draws Better F3: two columns of sections, then the graphs along the bottom. */
final class DebugScreen {
	// Value colours (both themes): green, yellow, red for good, warning, bad, as in the tokens' ok,
	// warn and danger. Status colours, not the brand: titles and edges use the accent.
	static final int GOOD = com.swoopclient.common.Brand.OK;
	static final int WARN = com.swoopclient.common.Brand.WARN;
	static final int BAD = com.swoopclient.common.Brand.DANGER;

	private static final int MARGIN = 4;
	private static final int SECTION_GAP = 4;
	private static final int MAX_VALUE_WIDTH = 220;
	/** When F3 was last opened (see {@link #onOpened}). */
	private static long openedAt;
	private static boolean wasOpen;

	private DebugScreen() {
	}

	static int levelColor(Level level, int plain) {
		switch (level) {
			case GOOD: return GOOD;
			case WARN: return WARN;
			case BAD: return BAD;
			default: return plain;
		}
	}

	/** Every client tick: notice F3 opening, so the sections animate in. */
	static void tick(MinecraftClient client) {
		boolean open = client.options.debugEnabled;
		if (open && !wasOpen) {
			openedAt = Motion.nanos();
		}
		wasOpen = open;
	}

	/** A section laid out and measured, ready to draw. */
	private static final class Placed {
		final Section section;
		final List<Line> lines;
		final int w;
		final int h;

		Placed(Section section, List<Line> lines, int w, int h) {
			this.section = section;
			this.lines = lines;
			this.w = w;
			this.h = h;
		}
	}

	static void render(MinecraftClient client, Window window, BetterF3 f3) {
		boolean reduced = BetterF3.reducedDebugInfo(client);
		boolean swoop = Theme.swoop();
		TextRenderer font = client.textRenderer;
		boolean compact = f3.compact.isOn();
		int gap = SECTION_GAP + (swoop && f3.backgrounds.is("panels") ? 2 : 0);

		List<Placed> left = place(client, f3, f3.column("left"), reduced, compact, font);
		List<Placed> right = place(client, f3, f3.column("right"), reduced, compact, font);

		boolean showGraphs = f3.graphs.is("always") || f3.graphs.is("key") && client.options.debugFpsEnabled;
		int leftGraphs = showGraphs ? DebugGraphs.leftHeight(f3) : 0;
		int rightGraphs = showGraphs && !client.options.debugProfilerEnabled ? DebugGraphs.rightHeight(f3) : 0;

		// When a column doesn't fit, move its last sections to the other column while that
		// lets everything show bigger; then scale down (never below half) so both fit.
		int sh = window.getHeight();
		rebalance(left, right, gap, sh - leftGraphs, sh - rightGraphs);
		float scale = f3.textSize.getFloat();
		scale = Math.min(scale, fit(left, gap, sh - leftGraphs));
		scale = Math.min(scale, fit(right, gap, sh - rightGraphs));
		scale = Math.max(0.5f, scale);
		int w = (int) (window.getWidth() / scale);

		GlStateManager.pushMatrix();
		GlStateManager.scale(scale, scale, 1);
		int stagger = draw(font, f3, left, true, w, swoop, compact, gap, 0);
		draw(font, f3, right, false, w, swoop, compact, gap, stagger);
		GlStateManager.popMatrix();

		if (showGraphs) {
			DebugGraphs.render(client, window, f3, swoop, client.options.debugProfilerEnabled);
		}
		GlStateManager.color(1, 1, 1, 1);
	}

	private static void rebalance(List<Placed> left, List<Placed> right, int gap, int leftRoom, int rightRoom) {
		for (int guard = 0; guard < 8; guard++) {
			float now = Math.min(fit(left, gap, leftRoom), fit(right, gap, rightRoom));
			if (now >= 1) {
				return;
			}
			boolean fromLeft = fit(left, gap, leftRoom) < fit(right, gap, rightRoom);
			List<Placed> from = fromLeft ? left : right;
			List<Placed> to = fromLeft ? right : left;
			if (from.size() < 2) {
				return;
			}
			Placed moved = from.remove(from.size() - 1);
			to.add(moved);
			float after = Math.min(fit(left, gap, leftRoom), fit(right, gap, rightRoom));
			if (after <= now) {
				to.remove(to.size() - 1); // no better: put it back
				from.add(moved);
				return;
			}
		}
	}

	/** The largest scale at which {@code column} fits in {@code height} GUI pixels. */
	private static float fit(List<Placed> column, int gap, int height) {
		int total = MARGIN;
		for (Placed p : column) {
			total += p.h + gap;
		}
		return total <= MARGIN ? Float.MAX_VALUE : Math.max(1, height - MARGIN) / (float) total;
	}

	private static List<Placed> place(MinecraftClient client, BetterF3 f3, List<String> ids, boolean reduced, boolean compact,
			TextRenderer font) {
		List<Placed> out = new ArrayList<Placed>(ids.size());
		int pad = compact ? 3 : 5;
		int titleH = compact ? 0 : 12;
		int lineH = compact ? 9 : 10;
		for (String id : ids) {
			Section s = DebugData.build(id, client, f3, reduced);
			if (s == null || s.isEmpty()) {
				continue;
			}
			List<Line> lines = layout(font, s, compact);
			int contentW = compact ? 0 : font.getStringWidth(upper(s.title));
			for (Line l : lines) {
				contentW = Math.max(contentW, l.width);
			}
			out.add(new Placed(s, lines, contentW + pad * 2, titleH + lines.size() * lineH + pad * 2 - 1));
		}
		return out;
	}

	/** Draws one column; returns the stagger index for the next. */
	private static int draw(TextRenderer font, BetterF3 f3, List<Placed> column, boolean left, int screenW, boolean swoop,
			boolean compact, int gap, int stagger) {
		int pad = compact ? 3 : 5;
		int titleH = compact ? 0 : 12;
		int lineH = compact ? 9 : 10;
		int y = MARGIN;
		for (Placed p : column) {
			int x = left ? MARGIN : screenW - MARGIN - p.w;
			// Opening: each section slides in from its side and fades, one after another.
			float t = Ease.out(Motion.progress(openedAt, stagger * 35f, Motion.MEDIUM));
			stagger++;
			float slide = (1 - t) * 10 * (left ? -1 : 1);
			Draw.pushAlpha(t);
			GlStateManager.pushMatrix();
			GlStateManager.translate(slide, 0, 0);
			drawSection(font, p.section, p.lines, x, y, p.w, p.h, pad, titleH, lineH, compact, swoop, f3);
			GlStateManager.popMatrix();
			Draw.popAlpha();
			y += p.h + gap;
		}
		return stagger;
	}

	private static void drawSection(TextRenderer font, Section s, List<Line> lines, int x, int y, int boxW, int boxH,
			int pad, int titleH, int lineH, boolean compact, boolean swoop, BetterF3 f3) {
		String bg = f3.backgrounds.get();
		if ("panels".equals(bg)) {
			if (swoop) {
				Draw.pixelBlock(x, y, boxW, boxH + 2, 2, 0xD81C1C1C, 0xD80A0A0A);
			} else {
				Draw.rect(x, y, boxW, boxH, 0x90505050);
			}
		}
		int ty = y + pad;
		if (!compact) {
			String title = upper(s.title);
			if ("lines".equals(bg)) {
				Draw.rect(x + pad - 1, ty - 1, font.getStringWidth(title) + 2, lineH, 0x90505050);
			}
			Draw.text(font, title, x + pad, ty, swoop ? Brand.ACCENT : 0xFFFFFF55, !swoop);
			if (swoop && "panels".equals(bg)) {
				Draw.rect(x + pad, ty + 10, boxW - pad * 2, 1, 0x40FFFFFF);
			}
			ty += titleH;
		}
		int labelColor = swoop ? Brand.TEXT_MUTED : 0xFFAAAAAA;
		int valueColor = swoop ? Brand.TEXT : 0xFFE0E0E0;
		boolean shadow = !swoop || !"panels".equals(bg);
		for (Line l : lines) {
			if ("lines".equals(bg)) {
				Draw.rect(x + pad - 1, ty - 1, l.width + 2, lineH, 0x90505050);
			}
			int cx = x + pad;
			for (int i = 0; i < l.cells.size(); i++) {
				Cell c = l.cells.get(i);
				if (!c.label.isEmpty()) {
					Draw.text(font, c.label, cx, ty, labelColor, shadow);
					cx += l.labelWidth[i] + 6;
				}
				Draw.text(font, c.value, cx, ty, levelColor(c.level, valueColor), shadow);
				if (c.bar >= 0) {
					int bw = font.getStringWidth(c.value);
					Draw.rect(cx, ty + 9, bw, 1, swoop ? 0x40FFFFFF : 0x60000000);
					Draw.rect(cx, ty + 9, Math.round(bw * c.bar), 1, levelColor(c.level, valueColor));
				}
				cx += font.getStringWidth(c.value) + 10;
			}
			ty += lineH;
		}
	}

	// ---------------------------------------------------------------- layout

	private static final class Cell {
		final String label;
		final String value;
		final Level level;
		final float bar;

		Cell(String label, String value, Level level, float bar) {
			this.label = label;
			this.value = value;
			this.level = level;
			this.bar = bar;
		}
	}

	private static final class Line {
		final List<Cell> cells = new ArrayList<Cell>(2);
		int[] labelWidth;
		int width;
	}

	/**
	 * Rows to lines. Normally one row per line with the labels in an aligned column; compact
	 * packs two short rows per line and drops the title.
	 */
	private static List<Line> layout(TextRenderer font, Section s, boolean compact) {
		List<Line> lines = new ArrayList<Line>();
		int labelCol = 0;
		for (Section.Row r : s.rows) {
			labelCol = Math.max(labelCol, font.getStringWidth(r.label));
		}
		Line current = null;
		for (Section.Row r : s.rows) {
			String value = font.trimToWidth(r.value, MAX_VALUE_WIDTH);
			if (value.length() < r.value.length()) {
				value = font.trimToWidth(r.value, MAX_VALUE_WIDTH - font.getStringWidth("...")) + "...";
			}
			Cell cell = new Cell(r.label, value, r.level, r.bar);
			boolean shortRow = font.getStringWidth(r.label) + font.getStringWidth(value) < 90 && r.bar < 0;
			if (compact && current != null && current.cells.size() == 1 && shortRow
					&& current.cells.get(0).bar < 0
					&& font.getStringWidth(current.cells.get(0).label + current.cells.get(0).value) < 90) {
				current.cells.add(cell);
			} else {
				current = new Line();
				current.cells.add(cell);
				lines.add(current);
			}
		}
		for (Line l : lines) {
			l.labelWidth = new int[l.cells.size()];
			int width = 0;
			for (int i = 0; i < l.cells.size(); i++) {
				Cell c = l.cells.get(i);
				int lw = compact ? font.getStringWidth(c.label) : (i == 0 ? labelCol : font.getStringWidth(c.label));
				l.labelWidth[i] = lw;
				width += (c.label.isEmpty() ? 0 : lw + 6) + font.getStringWidth(c.value) + (i > 0 ? 10 : 0);
			}
			l.width = width;
		}
		return lines;
	}

	/** Section titles in capitals, made once per title rather than twice a frame. */
	private static final java.util.Map<String, String> UPPER = new java.util.HashMap<String, String>();

	private static String upper(String title) {
		String u = UPPER.get(title);
		if (u == null) {
			u = title.toUpperCase();
			UPPER.put(title, u);
		}
		return u;
	}

	// For the graphs, which share the colours.
	static FrameStats stats(MinecraftClient client) {
		return DebugData.frameStats(client);
	}

	static MetricsData metrics(MinecraftClient client) {
		//? if <1.8.2 {
		/*return MetricsData.INSTANCE;
		*///?} else {
		return client.metricsData;
		//?}
	}
}
