package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.*;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.Brand;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gl.Framebuffer;
import net.minecraft.client.texture.TextureManager;
import net.minecraft.client.util.Window;
import org.lwjgl.opengl.GL11;

/**
 * The startup screen, shown while the game loads (in place of the Mojang logo). Mirrors
 * vanilla's own splash: draw into a framebuffer, then present it.
 * <p>
 * 1.8.9 draws its splash once and then blocks while it loads, so there are no frames to animate
 * with. Instead it's redrawn at real milestones of the load ({@link #progress}), so the bar
 * shows how far along the game actually is.
 */
public final class Splash {
	private static Framebuffer fb;
	private static float shown;
	private static boolean done;

	private Splash() {
	}

	public static void draw(MinecraftClient client, TextureManager textures) {
		WindowBranding.setTitle();
		paint(client, 0.06f);
	}

	/** A loading milestone was reached: redraw with the bar at {@code fraction} (never going back). */
	public static void progress(MinecraftClient client, float fraction) {
		if (done || fb == null || fraction <= shown) {
			return;
		}
		try {
			paint(client, fraction);
		} catch (Throwable ignored) {
			// The bar is a courtesy: never let it break startup.
		}
		if (fraction >= 1) {
			done = true;
			fb.delete();
			fb = null;
		}
	}

	private static void paint(MinecraftClient client, float fraction) {
		shown = fraction;
		Window window = com.swoopclient.mc.core.Mc.window(client);
		int scale = window.getScaleFactor();
		int w = window.getWidth();
		int h = window.getHeight();
		if (fb == null) {
			fb = new Framebuffer(w * scale, h * scale, true);
		} else if (fb.viewportWidth != w * scale || fb.viewportHeight != h * scale) {
			fb.resize(w * scale, h * scale);
		}
		fb.bind(false);
		GlStateManager.matrixMode(GL11.GL_PROJECTION);
		GlStateManager.loadIdentity();
		GlStateManager.ortho(0, w, h, 0, 1000, 3000);
		GlStateManager.matrixMode(GL11.GL_MODELVIEW);
		GlStateManager.loadIdentity();
		GlStateManager.translate(0, 0, -2000);
		GlStateManager.disableLighting();
		GlStateManager.disableFog();
		GlStateManager.disableDepthTest();
		GlStateManager.enableTexture();

		Draw.rect(0, 0, w, h, Brand.BG);
		GlStateManager.enableTexture();
		Draw.glow(w / 2f, h / 2f, (int) (Math.max(w, h) * 0.9f), Brand.withAlpha(Brand.TEXT, 0.08f));

		int markSize = 16 * 3;
		int wordScale = 3;
		int wordW = com.swoopclient.common.menus.MenuGeometry.WORD_W * wordScale;
		int wordH = com.swoopclient.common.menus.MenuGeometry.WORD_H * wordScale;
		int top = (h - (markSize + 10 + wordH + 22)) / 2;
		if (Draw.smooth()) {
			// The Swoop style: the smooth mark and "swoop" in Epilogue, as in the launcher.
			SwoopMark.drawSmooth((w - markSize) / 2f, top, markSize, 0, Brand.TEXT);
			float size = MenuView.wordSize(wordW, wordH);
			float tw = UiText.widthOrVanilla("swoop", size, UiText.Face.HEADING);
			float baseline = top + markSize + 10 + wordH - size * 0.21f;
			UiText.drawOrVanilla("swoop", (w - tw) / 2f, baseline - UiText.baseline(size), size, UiText.Face.HEADING, Brand.TEXT);
		} else {
			Draw.texture(Textures.MARK, (w - markSize) / 2f, top, markSize, markSize, 0xFFFFFFFF);
			Draw.texture(Textures.WORDMARK, (w - wordW) / 2f, top + markSize + 10, wordW, wordH, 0xFFFFFFFF);
		}

		// A chunky track with an accent fill showing how far the load has got.
		int barW = 96;
		int barX = (w - barW) / 2;
		int barY = top + markSize + 10 + wordH + 16;
		Draw.block(barX, barY, barW, 8, 2, Brand.RAISED, Brand.EDGE);
		int fill = Math.max(3, Math.round((barW - 4) * Math.min(1, fraction)));
		Draw.rounded(barX + 2, barY + 2, fill, 2, Brand.ACCENT);

		GlStateManager.disableLighting();
		GlStateManager.disableFog();
		fb.unbind();
		fb.draw(w * scale, h * scale);
		GlStateManager.enableAlphaTest();
		GlStateManager.alphaFunc(GL11.GL_GREATER, 0.1F);
		//? if <1.8 {
		/*client.method_6648();
		*///?} else {
		client.updateDisplay();
		//?}
	}
}
