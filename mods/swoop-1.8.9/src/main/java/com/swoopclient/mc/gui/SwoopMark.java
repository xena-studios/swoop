package com.swoopclient.mc.gui;

import com.mojang.blaze3d.platform.GlStateManager;
import org.lwjgl.opengl.GL11;

/** Swoop's mark, the bird: smooth in the Swoop style, pixel art in the Pixel style. */
public final class SwoopMark {
	private SwoopMark() {
	}

	/**
	 * The smooth mark (the Swoop theme's), {@code size} GUI pixels square at (x, y), turned
	 * {@code angle} radians clockwise about its centre, in {@code argb}.
	 */
	public static void drawSmooth(float x, float y, float size, double angle, int argb) {
		if (!Textures.SWOOP.bind()) {
			draw(x, y, Math.round(size));
			return;
		}
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_LINEAR);
		GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_LINEAR);
		GlStateManager.pushMatrix();
		GlStateManager.translate(x + size / 2f, y + size / 2f, 0);
		if (angle != 0) {
			GlStateManager.rotate((float) Math.toDegrees(angle), 0, 0, 1);
		}
		int s = Math.max(1, Math.round(size));
		Draw.texture(Textures.SWOOP, -s / 2f, -s / 2f, s, s, argb);
		GlStateManager.popMatrix();
	}

	/** The pixel mark at (x, y), {@code size} pixels square. Never turned, so its pixels stay whole. */
	public static void draw(float x, float y, int size) {
		Draw.texture(Textures.MARK, Math.round(x), Math.round(y), size, size, 0xFFFFFFFF);
	}
}
