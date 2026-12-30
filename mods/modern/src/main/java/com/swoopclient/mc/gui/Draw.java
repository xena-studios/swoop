package com.swoopclient.mc.gui;

import com.swoopclient.common.Glyph;
import com.swoopclient.common.hud.WidthCache;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;

/** Swoop's chunky, pixel-rounded drawing primitives (GUI coordinates). */
public final class Draw {
	/**
	 * Opacity applied to everything drawn here (0..1), so a whole group can fade in or out.
	 * Set it around the group with {@link #pushAlpha} / {@link #popAlpha}.
	 */
	private static float alpha = 1;
	private static final float[] ALPHA_STACK = new float[16];
	private static int depth;

	private Draw() {
	}

	/** Multiply the current opacity by {@code a} until the matching {@link #popAlpha}. */
	public static void pushAlpha(float a) {
		if (depth < ALPHA_STACK.length) {
			ALPHA_STACK[depth] = alpha;
		}
		depth++;
		alpha *= Math.max(0, Math.min(1, a));
	}

	public static void popAlpha() {
		depth = Math.max(0, depth - 1);
		alpha = depth < ALPHA_STACK.length ? ALPHA_STACK[depth] : alpha;
		if (depth == 0) {
			alpha = 1;
		}
	}

	public static float alpha() {
		return alpha;
	}

	/** {@code argb} with the current opacity applied. */
	public static int fade(int argb) {
		if (alpha >= 1) {
			return argb;
		}
		int a = Math.round((argb >>> 24) * alpha);
		return a << 24 | (argb & 0x00FFFFFF);
	}

	/** Text with the current opacity applied; fully faded text is skipped. */
	public static void text(String s, float x, float y, int argb, boolean shadow) {
		// Like Minecraft: a colour written without alpha (0xRRGGBB) means opaque.
		if ((argb & 0xFC000000) == 0) {
			argb |= 0xFF000000;
		}
		int c = fade(argb);
		if ((c >>> 24) < 8) {
			return;
		}
		Gfx.text(Mc.font(), s, x, y, c, shadow);
	}

	private static final WidthCache WIDTHS = new WidthCache(512);
	private static int widthGen = -1;

	/** Width of {@code s} in the game font, remembered until the font changes. */
	public static int width(String s) {
		int gen = Gfx.fontGeneration();
		if (gen != widthGen) {
			WIDTHS.clear();
			widthGen = gen;
		}
		int w = WIDTHS.get(s);
		if (w == WidthCache.MISSING) {
			w = Mc.font().width(s);
			WIDTHS.put(s, w);
		}
		return w;
	}

	public static int lineHeight() {
		return Mc.font().lineHeight;
	}

	/** One of the menu's own icons, in one colour. */
	public static void glyph(Glyph icon, int x, int y, final int argb) {
		icon.paint(x, y, new Glyph.Painter() {
			@Override
			public void rect(int px, int py, int w, int h) {
				Draw.rect(px, py, w, h, argb);
			}
		});
	}

	public static void rect(int x, int y, int w, int h, int argb) {
		if (w > 0 && h > 0) {
			int c = fade(argb);
			if ((c >>> 24) == 0) {
				return;
			}
			Gfx.fill(x, y, x + w, y + h, c);
		}
	}

	/**
	 * A rounded rectangle: in the Swoop style a smooth one, rounded to suit its size like the
	 * launcher's (see {@link #radius}); otherwise stepped two-pixel corners, like a game sprite.
	 */
	public static void rounded(int x, int y, int w, int h, int argb) {
		if (smooth()) {
			round(x, y, w, h, radius(w, h), argb);
		} else {
			pixelRounded(x, y, w, h, argb);
		}
	}

	/** A panel or button face with a solid bottom edge {@code depth} pixels deep (included in h). */
	public static void block(int x, int y, int w, int h, int depth, int face, int edge) {
		rounded(x, y + depth, w, h - depth, edge);
		rounded(x, y, w, h - depth, face);
	}

	/** A rectangle with stepped, two-pixel corners, like a game sprite (HUD and F3 keep these). */
	public static void pixelRounded(int x, int y, int w, int h, int argb) {
		rect(x + 2, y, w - 4, 1, argb);
		rect(x + 1, y + 1, w - 2, 1, argb);
		rect(x, y + 2, w, h - 4, argb);
		rect(x + 1, y + h - 2, w - 2, 1, argb);
		rect(x + 2, y + h - 1, w - 4, 1, argb);
	}

	/** As {@link #block}, always with stepped corners. */
	public static void pixelBlock(int x, int y, int w, int h, int depth, int face, int edge) {
		pixelRounded(x, y + depth, w, h - depth, edge);
		pixelRounded(x, y, w, h - depth, face);
	}

	/**
	 * The corner radius the Swoop style gives a box of this size, in GUI pixels: about the
	 * launcher's (small controls 3, buttons 6, cards and panels 10), never more than half its
	 * shorter side.
	 */
	public static float radius(int w, int h) {
		int m = Math.min(w, h);
		float r = m <= 30 ? m * 0.3f : m <= 60 ? 8 : 10;
		return Math.max(1, Math.min(m / 2f, r));
	}

	/** Whether {@link #rounded} draws smooth corners (the Swoop style). */
	public static boolean smooth() {
		try {
			return Theme.smooth();
		} catch (Throwable t) {
			return true; // config not read yet (the loading screen): Swoop's look is the default
		}
	}

	/**
	 * A smooth rounded rectangle with corner radius {@code r}, on whole screen pixels: the corners
	 * come from an anti-aliased disc texture ({@link Corners}) drawn texel for texel.
	 */
	public static void round(float x, float y, float w, float h, float r, int argb) {
		if (w <= 0 || h <= 0) {
			return;
		}
		int c = fade(argb);
		if ((c >>> 24) == 0) {
			return;
		}
		int gui = Math.max(1, (int) Math.round(Mc.guiScale()));
		int x0 = Math.round(x * gui);
		int y0 = Math.round(y * gui);
		int x1 = Math.round((x + w) * gui);
		int y1 = Math.round((y + h) * gui);
		int rd = Math.max(0, Math.min(Math.round(r * gui), Math.min(x1 - x0, y1 - y0) / 2));
		if (rd == 0) {
			rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), argb);
			return;
		}
		String tex = Corners.texture(rd);
		int n = 2 * rd;
		int iw = x1 - x0 - n;
		int ih = y1 - y0 - n;
		Gfx.push();
		Gfx.scale(1f / gui, 1f / gui);
		// Corners, then the edges and middle stretched from the disc's middle row and column.
		Gfx.texture(tex, x0, y0, rd, rd, 0, 0, rd, rd, n, n, c);
		Gfx.texture(tex, x1 - rd, y0, rd, rd, rd, 0, rd, rd, n, n, c);
		Gfx.texture(tex, x0, y1 - rd, rd, rd, 0, rd, rd, rd, n, n, c);
		Gfx.texture(tex, x1 - rd, y1 - rd, rd, rd, rd, rd, rd, rd, n, n, c);
		if (iw > 0) {
			Gfx.texture(tex, x0 + rd, y0, iw, rd, rd - 1, 0, 1, rd, n, n, c);
			Gfx.texture(tex, x0 + rd, y1 - rd, iw, rd, rd - 1, rd, 1, rd, n, n, c);
		}
		if (ih > 0) {
			Gfx.texture(tex, x0, y0 + rd, rd, ih, 0, rd - 1, rd, 1, n, n, c);
			Gfx.texture(tex, x1 - rd, y0 + rd, rd, ih, rd, rd - 1, rd, 1, n, n, c);
		}
		if (iw > 0 && ih > 0) {
			if (Gfx.joinsTextures()) {
				// The disc's solid centre texel: the same colour, and the whole box stays one element.
				Gfx.texture(tex, x0 + rd, y0 + rd, iw, ih, rd - 1, rd - 1, 1, 1, n, n, c);
			} else {
				Gfx.fill(x0 + rd, y0 + rd, x1 - rd, y1 - rd, c);
			}
		}
		Gfx.pop();
	}

	/** A one-pixel outline. */
	public static void outline(int x, int y, int w, int h, int argb) {
		rect(x, y, w, 1, argb);
		rect(x, y + h - 1, w, 1, argb);
		rect(x, y + 1, 1, h - 2, argb);
		rect(x + w - 1, y + 1, 1, h - 2, argb);
	}

	/**
	 * A soft round glow centred on (cx, cy): nested translucent ellipses drawn as scanlines,
	 * so the light falls off toward the edge without needing a texture.
	 */
	public static void glow(float cx, float cy, int size, int tint) {
		int a = tint >>> 24;
		int rgb = tint & 0xFFFFFF;
		int rings = 10;
		int stepA = Math.max(1, Math.round(a * 0.22f));
		float r0 = size / 2f;
		for (int i = rings; i >= 1; i--) {
			float r = r0 * i / rings;
			int band = Math.max(2, Math.round(r / 14));
			for (float dy = -r; dy < r; dy += band) {
				float mid = dy + band / 2f;
				float half = (float) Math.sqrt(Math.max(0, r * r - mid * mid));
				if (half < 1) {
					continue;
				}
				rect(Math.round(cx - half), Math.round(cy + dy), Math.round(half * 2), band, stepA << 24 | rgb);
			}
		}
	}

	/** Push the matrix and move/scale; pair with {@link #pop}. */
	public static void push() {
		Gfx.push();
	}

	public static void pop() {
		Gfx.pop();
	}

	public static void translate(float x, float y) {
		Gfx.translate(x, y);
	}

	public static void scale(float sx, float sy) {
		Gfx.scale(sx, sy);
	}
}
