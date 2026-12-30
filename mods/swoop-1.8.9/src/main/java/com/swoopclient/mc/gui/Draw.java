package com.swoopclient.mc.gui;

import com.swoopclient.common.Glyph;
import com.mojang.blaze3d.platform.GlStateManager;
import net.minecraft.client.gui.DrawableHelper;
import org.lwjgl.opengl.GL11;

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

	/**
	 * Text with the current opacity applied. Minecraft treats nearly transparent text colours
	 * as opaque, so text that has almost faded out is skipped instead.
	 */
	public static void text(net.minecraft.client.font.TextRenderer font, String s, float x, float y, int argb, boolean shadow) {
		// Like Minecraft: a colour written without alpha (0xRRGGBB) means opaque.
		if ((argb & 0xFC000000) == 0) {
			argb |= 0xFF000000;
		}
		int c = fade(argb);
		if ((c >>> 24) < 8) {
			return;
		}
		GlStateManager.enableBlend();
		//? if <1.8 {
		/*font.draw(s, Math.round(x), Math.round(y), c, shadow);
		*///?} else {
		font.draw(s, x, y, c, shadow);
		//?}
	}

	private static final Glyph.Painter QUAD = new Glyph.Painter() {
		@Override
		public void rect(int x, int y, int w, int h) {
			GL11.glVertex2f(x, y);
			GL11.glVertex2f(x, y + h);
			GL11.glVertex2f(x + w, y + h);
			GL11.glVertex2f(x + w, y);
		}
	};

	/** One of the menu's own icons, in one colour, all in one go. */
	public static void glyph(Glyph icon, int x, int y, int argb) {
		int c = fade(argb);
		if ((c >>> 24) == 0) {
			return;
		}
		GlStateManager.enableBlend();
		GlStateManager.disableTexture();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		color(c);
		GL11.glBegin(GL11.GL_QUADS);
		icon.paint(x, y, QUAD);
		GL11.glEnd();
		GlStateManager.enableTexture();
		GlStateManager.color(1, 1, 1, 1);
	}

	public static void rect(int x, int y, int w, int h, int argb) {
		if (w > 0 && h > 0) {
			int c = fade(argb);
			if ((c >>> 24) == 0) {
				return;
			}
			DrawableHelper.fill(x, y, x + w, y + h, c);
		}
	}

	/**
	 * A rounded rectangle: in the Swoop theme a smooth one, rounded to suit its size like the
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
	 * The corner radius the Swoop theme gives a box of this size, in GUI pixels: about the
	 * launcher's (small controls 3, buttons 6, cards and panels 10), never more than half its
	 * shorter side.
	 */
	public static float radius(int w, int h) {
		int m = Math.min(w, h);
		float r = m <= 30 ? m * 0.3f : m <= 60 ? 8 : 10;
		return Math.max(1, Math.min(m / 2f, r));
	}

	/** Whether {@link #rounded} draws smooth corners (the Swoop theme). */
	public static boolean smooth() {
		try {
			return Theme.smooth();
		} catch (Throwable t) {
			return true; // config not read yet (the startup splash): Swoop's look is the default
		}
	}

	/** A smooth rounded rectangle with corner radius {@code r}, placed on whole screen pixels. */
	public static void round(float x, float y, float w, float h, float r, int argb) {
		if (w <= 0 || h <= 0) {
			return;
		}
		int c = fade(argb);
		if ((c >>> 24) == 0) {
			return;
		}
		int gui = Math.max(1, window(net.minecraft.client.MinecraftClient.getInstance()).getScaleFactor());
		float x0 = Math.round(x * gui) / (float) gui;
		float y0 = Math.round(y * gui) / (float) gui;
		float x1 = Math.round((x + w) * gui) / (float) gui;
		float y1 = Math.round((y + h) * gui) / (float) gui;
		int rd = Math.max(0, Math.round(Math.min(r, Math.min(x1 - x0, y1 - y0) / 2) * gui));
		if (rd == 0) {
			rect(Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0), argb);
			return;
		}
		float rr = rd / (float) gui;
		GlStateManager.enableTexture();
		GlStateManager.bindTexture(Corners.texture(rd));
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ONE_MINUS_SRC_ALPHA);
		GlStateManager.disableAlphaTest();
		color(c);
		// Nine quads in one go: the four corners from the quarter-discs of the texture, the
		// rest from its solid middle.
		float[] xs = {x0, x0 + rr, x1 - rr, x1};
		float[] ys = {y0, y0 + rr, y1 - rr, y1};
		float[] us = {0, 0.5f, 0.5f, 1};
		GL11.glBegin(GL11.GL_QUADS);
		for (int j = 0; j < 3; j++) {
			for (int i = 0; i < 3; i++) {
				if (xs[i + 1] <= xs[i] || ys[j + 1] <= ys[j]) {
					continue;
				}
				GL11.glTexCoord2f(us[i], us[j]);
				GL11.glVertex2f(xs[i], ys[j]);
				GL11.glTexCoord2f(us[i], us[j + 1]);
				GL11.glVertex2f(xs[i], ys[j + 1]);
				GL11.glTexCoord2f(us[i + 1], us[j + 1]);
				GL11.glVertex2f(xs[i + 1], ys[j + 1]);
				GL11.glTexCoord2f(us[i + 1], us[j]);
				GL11.glVertex2f(xs[i + 1], ys[j]);
			}
		}
		GL11.glEnd();
		GlStateManager.enableAlphaTest();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		GlStateManager.color(1, 1, 1, 1);
	}

	/** A card: a smooth rounded face of radius {@code r} on a solid bottom edge {@code depth} deep. */
	public static void card(float x, float y, float w, float h, float r, float depth, int face, int edge) {
		if (depth > 0) {
			round(x, y + depth, w, h - depth, r, edge);
		}
		round(x, y, w, h - depth, r, face);
	}

	/** A texture drawn at {@code w×h}, tinted (ARGB; white keeps its colours). */
	public static void texture(Textures.Tex tex, float x, float y, int w, int h, int tint) {
		if (!tex.bind()) {
			return;
		}
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		color(fade(tint));
		GlStateManager.pushMatrix();
		GlStateManager.translate(x, y, 0);
		DrawableHelper.drawTexture(0, 0, 0, 0, tex.width, tex.height, w, h, tex.width, tex.height);
		GlStateManager.popMatrix();
		GlStateManager.color(1, 1, 1, 1);
	}

	/** Part of a texture ({@code u, v, uw×vh} in texture pixels) drawn at {@code w×h}, tinted. */
	public static void region(Textures.Tex tex, float x, float y, int w, int h, int u, int v, int uw, int vh, int tint) {
		if (!tex.bind()) {
			return;
		}
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		color(fade(tint));
		GlStateManager.pushMatrix();
		GlStateManager.translate(x, y, 0);
		DrawableHelper.drawTexture(0, 0, u, v, uw, vh, w, h, tex.width, tex.height);
		GlStateManager.popMatrix();
		GlStateManager.color(1, 1, 1, 1);
	}

	/** A soft additive glow, centred on (cx, cy). */
	public static void glow(float cx, float cy, int size, int tint) {
		if (!Textures.GLOW.bind()) {
			return;
		}
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_LINEAR);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_LINEAR);
		GlStateManager.enableBlend();
		GlStateManager.blendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE);
		color(fade(tint));
		GlStateManager.pushMatrix();
		GlStateManager.translate(cx - size / 2f, cy - size / 2f, 0);
		DrawableHelper.drawTexture(0, 0, 0, 0, 256, 256, size, size, 256, 256);
		GlStateManager.popMatrix();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		GlStateManager.color(1, 1, 1, 1);
	}

	private static void color(int argb) {
		GlStateManager.color(
				(argb >> 16 & 255) / 255f,
				(argb >> 8 & 255) / 255f,
				(argb & 255) / 255f,
				(argb >>> 24) / 255f);
	}

	private static net.minecraft.client.util.Window window;
	private static int windowWidth;
	private static int windowHeight;
	private static int windowScale;
	private static boolean windowUnicode;

	/** The scaled window, made again only when what it depends on changes (not every frame). */
	public static net.minecraft.client.util.Window window(net.minecraft.client.MinecraftClient client) {
		boolean unicode = client.forcesUnicodeFont();
		if (window == null || client.width != windowWidth || client.height != windowHeight
				|| client.options.guiScale != windowScale || unicode != windowUnicode) {
			window = com.swoopclient.mc.core.Mc.window(client);
			windowWidth = client.width;
			windowHeight = client.height;
			windowScale = client.options.guiScale;
			windowUnicode = unicode;
		}
		return window;
	}
}
