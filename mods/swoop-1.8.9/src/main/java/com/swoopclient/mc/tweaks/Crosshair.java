package com.swoopclient.mc.tweaks;

import com.mojang.blaze3d.platform.GlStateManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawableHelper;
import net.minecraft.client.util.Window;
import org.lwjgl.opengl.GL11;

/** Draws the custom crosshair, in real screen pixels so sizes don't jump with GUI scale. */
public final class Crosshair {
	private Crosshair() {
	}

	public static void draw(MinecraftClient client) {
		Window window = com.swoopclient.mc.core.Mc.window(client);
		int scale = window.getScaleFactor();
		// Real pixels: undo the GUI scale for this drawing.
		GlStateManager.pushMatrix();
		GlStateManager.scale(1.0F / scale, 1.0F / scale, 1.0F);
		GlStateManager.enableBlend();
		GlStateManager.disableTexture();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);

		int cx = client.width / 2;
		int cy = client.height / 2;
		int size = Tweaks.crossSize.getInt() * 2;
		int gap = Tweaks.crossGap.getInt() * 2;
		int t = Tweaks.crossThickness.getInt();
		int color = Tweaks.crossColor.argb();
		boolean outline = Tweaks.crossOutline.isOn();
		int outlineColor = Tweaks.crossOutlineColor.argb();
		String style = Tweaks.crossStyle.get();

		// Thickness grows from the centre; odd thickness sits one pixel off-centre, like most games.
		int a = cx - t / 2;
		int b = cy - t / 2;

		if (style.equals("cross") || style.equals("t")) {
			if (style.equals("cross")) {
				bar(a, b - gap - size, t, size, color, outline, outlineColor); // up
			}
			bar(a, b + t + gap, t, size, color, outline, outlineColor); // down
			bar(a - gap - size, b, size, t, color, outline, outlineColor); // left
			bar(a + t + gap, b, size, t, color, outline, outlineColor); // right
		} else if (style.equals("square")) {
			int r = gap + size / 2;
			int x0 = a - r;
			int y0 = b - r;
			int w = 2 * r + t;
			// One outline around the outside and one around the hole: four outlined bars would
			// paint each other's outlines over the corners (and double up the translucent outline).
			if (outline) {
				frame(x0 - 1, y0 - 1, w + 2, outlineColor);
				frame(x0 + t, y0 + t, w - 2 * t, outlineColor);
			}
			bar(x0, y0, w, t, color, false, 0);
			bar(x0, y0 + w - t, w, t, color, false, 0);
			bar(x0, y0 + t, t, w - 2 * t, color, false, 0);
			bar(x0 + w - t, y0 + t, t, w - 2 * t, color, false, 0);
		} else if (style.equals("circle")) {
			circle(cx, cy, gap + size / 2.0F, t, color, outline, outlineColor);
		}
		if (Tweaks.crossDot.isOn() || style.equals("dot")) {
			bar(a, b, t, t, color, outline, outlineColor);
		}

		GlStateManager.enableTexture();
		GlStateManager.disableBlend();
		GlStateManager.popMatrix();
	}

	private static void bar(int x, int y, int w, int h, int color, boolean outline, int outlineColor) {
		if (outline) {
			DrawableHelper.fill(x - 1, y - 1, x + w + 1, y + h + 1, outlineColor);
		}
		DrawableHelper.fill(x, y, x + w, y + h, color);
	}

	/** A 1 px square outline, size {@code w}, with no pixel drawn twice. */
	private static void frame(int x, int y, int w, int color) {
		if (w <= 0) {
			return;
		}
		DrawableHelper.fill(x, y, x + w, y + 1, color);
		if (w > 1) {
			DrawableHelper.fill(x, y + w - 1, x + w, y + w, color);
			DrawableHelper.fill(x, y + 1, x + 1, y + w - 1, color);
			DrawableHelper.fill(x + w - 1, y + 1, x + w, y + w - 1, color);
		}
	}

	private static void circle(int cx, int cy, float radius, int t, int color, boolean outline, int outlineColor) {
		if (outline) {
			ring(cx, cy, radius, t + 2, outlineColor);
		}
		ring(cx, cy, radius, t, color);
	}

	/** A ring as a triangle strip. */
	private static void ring(int cx, int cy, float radius, int t, int color) {
		float inner = radius - t / 2.0F;
		float outer = radius + t / 2.0F;
		// DrawableHelper.fill turns texturing back on and blending off when it's done.
		GlStateManager.disableTexture();
		GlStateManager.enableBlend();
		GlStateManager.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA, GL11.GL_ONE, GL11.GL_ZERO);
		GlStateManager.color((color >> 16 & 0xFF) / 255.0F, (color >> 8 & 0xFF) / 255.0F, (color & 0xFF) / 255.0F,
				(color >>> 24) / 255.0F);
		GL11.glBegin(GL11.GL_TRIANGLE_STRIP);
		int segments = 48;
		for (int i = 0; i <= segments; i++) {
			double ang = i * Math.PI * 2 / segments;
			float c = (float) Math.cos(ang);
			float s = (float) Math.sin(ang);
			GL11.glVertex2f(cx + c * outer, cy + s * outer);
			GL11.glVertex2f(cx + c * inner, cy + s * inner);
		}
		GL11.glEnd();
		GlStateManager.color(1.0F, 1.0F, 1.0F, 1.0F);
	}
}
