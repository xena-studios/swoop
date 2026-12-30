package com.swoopclient.mc.hud;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Brand;
import com.swoopclient.common.hud.JoinCache;
import com.swoopclient.common.hud.Rows;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.UiText;
import net.minecraft.client.MinecraftClient;

/**
 * Draws HUD content in any {@link Style}: the panel behind it, a labelled value ("FPS 144"),
 * and rows of them. Every element goes through here, so a new style needs no per-element work.
 * All sizes include the panel's padding and solid edge.
 */
public final class HudPainter {
	private static final int GAP = 4;
	private static final int LINE = 10;

	private HudPainter() {
	}

	// ---------------------------------------------------------------- panels

	/** The background for a {@code w×h} box (h without the edge). */
	public static void panel(Style s, int w, int h) {
		switch (s.kind) {
			case PANEL:
			case BADGE:
				if (s.opacity > 0) {
					if (s.smooth) {
						Draw.round(0, 0, w, h, Math.min(h / 2f, 5), s.fade(s.kind.background));
					} else {
						Draw.pixelRounded(0, s.edgeDepth(), w, h, s.fade(s.kind.edge));
						Draw.pixelRounded(0, 0, w, h, s.fade(s.kind.background));
					}
				}
				break;
			case BOX:
				Draw.rect(0, 0, w, h, s.fade(s.kind.background));
				break;
			default:
				break;
		}
	}

	/** One key or cell in the style's shape (keystrokes), lit by {@code fill} when given. */
	public static void cell(Style s, int x, int y, int w, int h, int fill) {
		boolean lit = fill != 0;
		switch (s.kind) {
			case BOX:
				Draw.rect(x, y, w, h, lit ? fill : s.fade(StyleKind.BOX.background));
				break;
			case TEXT:
				Draw.rect(x, y, w, h, lit ? fill : 0x40000000);
				break;
			default:
				if (s.smooth) {
					Draw.round(x, y, w, h, Math.min(Math.min(w, h) / 2f, 4), lit ? fill : s.fade(s.kind.background));
					break;
				}
				// Pixel panel and Badge: a chunky key with a solid edge, which sinks when pressed.
				int edge = s.fade(Brand.EDGE);
				if (lit) {
					Draw.pixelRounded(x, y + 1, w, h - 1, fill);
					Draw.rect(x + 2, y + 1, w - 4, 1, 0x40FFFFFF);
				} else {
					Draw.pixelRounded(x, y + h - 3, w, 3, edge);
					Draw.pixelRounded(x, y, w, h - 1, s.fade(s.kind.background));
				}
				break;
		}
	}

	// ---------------------------------------------------------------- text

	/**
	 * Joined text ("X: ", value + " " + label, brackets) is drawn every frame: kept here so the
	 * same parts don't build a new string each time. Render thread only.
	 */
	private static final JoinCache JOIN = new JoinCache(256);
	/** Scratch for sizes ({w, h}); render thread only, read right after the call that fills it. */
	private static final int[] SIZE = new int[2];

	public static void text(MinecraftClient client, Style s, String str, float x, float y, int color) {
		if (!s.smooth || !UiText.draw(str, x, y, UiText.SIZE, UiText.Face.BODY, color)) {
			Draw.text(client.textRenderer, str, x, y, color, s.shadow);
		}
	}

	/** Width of {@link #text} for this style. */
	public static int width(MinecraftClient client, Style s, String str) {
		if (s.smooth) {
			float w = UiText.width(str, UiText.SIZE, UiText.Face.BODY);
			if (w >= 0) {
				return (int) Math.ceil(w);
			}
		}
		return client.textRenderer.getStringWidth(str);
	}

	/** A line at half size, centred on {@code cx} (a key's clicks per second). */
	public static void small(MinecraftClient client, Style s, String str, float cx, float y, int color) {
		if (s.smooth) {
			float w = UiText.width(str, UiText.SIZE / 2, UiText.Face.STRONG);
			if (w >= 0 && UiText.draw(str, cx - w / 2, y, UiText.SIZE / 2, UiText.Face.STRONG, color)) {
				return;
			}
		}
		GlStateManager.pushMatrix();
		GlStateManager.translate(cx, y, 0);
		GlStateManager.scale(0.5F, 0.5F, 1);
		Draw.text(client.textRenderer, str, -client.textRenderer.getStringWidth(str) / 2f, 0, color, s.shadow);
		GlStateManager.popMatrix();
	}

	/** Size of a labelled value: {w, h}. An empty label shows the value alone. */
	public static int[] measure(MinecraftClient client, Style s, String label, String value) {
		int[] out = new int[2];
		measure(client, s, label, value, out);
		return out;
	}

	/** Size of a labelled value into {@code out} ({w, h}), allocation-free. */
	public static void measure(MinecraftClient client, Style s, String label, String value, int[] out) {
		String pos = label.isEmpty() ? "hidden" : s.labelPosition;
		int vw = width(client, s, value);
		int lw = width(client, s, label);
		if (s.kind == StyleKind.BADGE) {
			int bh = 8 + 2 * s.padY;
			int lb = lw + 2 * s.padX;
			int vb = vw + 2 * s.padX;
			if (pos.equals("hidden")) {
				out[0] = vb;
				out[1] = bh + s.edgeDepth();
			} else if (pos.equals("above")) {
				out[0] = Math.max(lb, vb);
				out[1] = 2 * bh + s.edgeDepth();
			} else {
				out[0] = lb + vb;
				out[1] = bh + s.edgeDepth();
			}
			return;
		}
		int cw;
		int ch = 8;
		if (pos.equals("hidden")) {
			cw = vw;
		} else if (pos.equals("above")) {
			cw = Math.max(lw, vw);
			ch = 8 + 2 + 8;
		} else {
			cw = lw + GAP + vw;
		}
		out[0] = cw + 2 * s.padX;
		out[1] = ch + 2 * s.padY + s.edgeDepth();
	}

	public static void labeled(MinecraftClient client, Style s, String label, String value) {
		String pos = label.isEmpty() ? "hidden" : s.labelPosition;
		measure(client, s, label, value, SIZE);
		int w = SIZE[0];
		int h = SIZE[1] - s.edgeDepth();
		int valueColor = s.valueColor(0);
		if (s.kind == StyleKind.BADGE) {
			badge(client, s, label, value, pos, w, h);
			return;
		}
		panel(s, w, h);
		int x = s.padX;
		int y = s.padY;
		if (pos.equals("hidden")) {
			text(client, s, value, x, y, valueColor);
		} else if (pos.equals("above")) {
			int cw = w - 2 * s.padX;
			text(client, s, label, x + (cw - width(client, s, label)) / 2f, y, s.label);
			text(client, s, value, x + (cw - width(client, s, value)) / 2f, y + 10, valueColor);
		} else if (pos.equals("after")) {
			text(client, s, value, x, y, valueColor);
			text(client, s, label, x + width(client, s, value) + GAP, y, s.label);
		} else {
			text(client, s, label, x, y, s.label);
			text(client, s, value, x + width(client, s, label) + GAP, y, valueColor);
		}
	}

	/** Two-part chip: an accent label block joined to a dark value block. */
	private static void badge(MinecraftClient client, Style s, String label, String value, String pos, int w, int h) {
		int valueColor = s.valueColor(0);
		int bh = 8 + 2 * s.padY;
		int edge = s.edgeDepth();
		int dark = s.fade(StyleKind.BADGE.background);
		int darkEdge = s.fade(Brand.EDGE);
		int swoop = s.fade(Brand.ACCENT);
		int swoopEdge = s.fade(Brand.ACCENT_EDGE);
		if (pos.equals("hidden")) {
			Draw.pixelRounded(0, edge, w, h, darkEdge);
			Draw.pixelRounded(0, 0, w, h, dark);
			text(client, s, value, s.padX, s.padY, valueColor);
			return;
		}
		int lw = width(client, s, label) + 2 * s.padX;
		if (pos.equals("above")) {
			// Label block on top, value block below, as one rounded chip.
			Draw.pixelRounded(0, edge, w, h, darkEdge);
			Draw.pixelRounded(0, 0, w, h, dark);
			Draw.pixelRounded(0, 0, w, bh, swoop);
			Draw.rect(0, bh - 2, w, 2, swoop);
			text(client, s, label, (w - width(client, s, label)) / 2f, s.padY, s.label);
			text(client, s, value, (w - width(client, s, value)) / 2f, bh + s.padY, valueColor);
			return;
		}
		boolean labelFirst = !pos.equals("after");
		int lx = labelFirst ? 0 : w - lw;
		int vx = labelFirst ? lw : 0;
		Draw.pixelRounded(0, edge, w, h, darkEdge);
		Draw.pixelRounded(0, 0, w, h, dark);
		// The label block, square where it meets the value.
		Draw.pixelRounded(lx, edge, lw, h, swoopEdge);
		Draw.pixelRounded(lx, 0, lw, h, swoop);
		int seam = labelFirst ? lx + lw - 2 : lx;
		Draw.rect(seam, edge, 2, h, swoopEdge);
		Draw.rect(seam, 0, 2, h, swoop);
		text(client, s, label, lx + s.padX, s.padY, s.label);
		text(client, s, value, vx + s.padX, s.padY, valueColor);
	}

	// ---------------------------------------------------------------- rows

	/** Size of rows of [label, value]: {w, h}. */
	public static int[] measureRows(MinecraftClient client, Style s, Rows rows) {
		int[] out = new int[2];
		measureRows(client, s, rows, out);
		return out;
	}

	/** Size of rows of [label, value] into {@code out} ({w, h}), allocation-free. */
	public static void measureRows(MinecraftClient client, Style s, Rows rows, int[] out) {
		int w = 0;
		for (int i = 0; i < rows.size(); i++) {
			w = Math.max(w, width(client, s, rowText(s, rows.label(i), rows.value(i))));
		}
		int n = Math.max(1, rows.size());
		out[0] = w + 2 * s.padX;
		out[1] = n * LINE - 2 + 2 * s.padY + s.edgeDepth();
	}

	public static void rows(MinecraftClient client, Style s, Rows rows) {
		measureRows(client, s, rows, SIZE);
		panel(s, SIZE[0], SIZE[1] - s.edgeDepth());
		float y = s.padY;
		for (int i = 0; i < rows.size(); i++) {
			String label = rows.label(i);
			String value = rows.value(i);
			String pos = label.isEmpty() ? "hidden" : s.labelPosition;
			float x = s.padX;
			int vc = s.valueColor(i * 0.08f);
			if (pos.equals("hidden")) {
				text(client, s, value, x, y, vc);
				x += width(client, s, value);
			} else if (pos.equals("after")) {
				text(client, s, value, x, y, vc);
				x += width(client, s, JOIN.of(value, " "));
				text(client, s, label, x, y, s.panelLabel());
				x += width(client, s, label);
			} else {
				text(client, s, JOIN.of(label, ":"), x, y, s.panelLabel());
				x += width(client, s, JOIN.of(label, ": "));
				text(client, s, value, x, y, vc);
				x += width(client, s, value);
			}
			y += LINE;
		}
	}

	private static String rowText(Style s, String label, String value) {
		String pos = label.isEmpty() ? "hidden" : s.labelPosition;
		String inner = pos.equals("hidden") ? value : pos.equals("after") ? JOIN.of(value, " ", label) : JOIN.of(label, ": ", value);
		return inner;
	}
}
