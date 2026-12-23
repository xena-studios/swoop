package com.swoopclient.mc.tweaks;

import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.platform.Mc;

/** The custom crosshair, in real screen pixels so sizes don't jump with GUI scale. */
public final class Crosshair {
	private Crosshair() {
	}

	/** Draw it (Gfx active). */
	public static void draw() {
		float scale = (float) Mc.guiScale();
		Draw.push();
		Draw.scale(1 / scale, 1 / scale);
		int cx = Mc.window().getWidth() / 2;
		int cy = Mc.window().getHeight() / 2;
		int size = Tweaks.crossSize.getInt() * 2;
		int gap = Tweaks.crossGap.getInt() * 2;
		int t = Tweaks.crossThickness.getInt();
		int color = Tweaks.crossColor.argb();
		boolean outline = Tweaks.crossOutline.isOn();
		int outlineColor = Tweaks.crossOutlineColor.argb();
		String style = Tweaks.crossStyle.get();
		int a = cx - t / 2;
		int b = cy - t / 2;
		if (style.equals("cross") || style.equals("t")) {
			if (style.equals("cross")) {
				bar(a, b - gap - size, t, size, color, outline, outlineColor);
			}
			bar(a, b + t + gap, t, size, color, outline, outlineColor);
			bar(a - gap - size, b, size, t, color, outline, outlineColor);
			bar(a + t + gap, b, size, t, color, outline, outlineColor);
		} else if (style.equals("square")) {
			int r = gap + size / 2;
			int x0 = a - r;
			int y0 = b - r;
			int w = 2 * r + t;
			bar(x0, y0, w, t, color, outline, outlineColor);
			bar(x0, y0 + w - t, w, t, color, outline, outlineColor);
			bar(x0, y0 + t, t, w - 2 * t, color, outline, outlineColor);
			bar(x0 + w - t, y0 + t, t, w - 2 * t, color, outline, outlineColor);
		} else if (style.equals("circle")) {
			float r = gap + size / 2.0F;
			if (outline) {
				ring(cx, cy, r, t + 2, outlineColor);
			}
			ring(cx, cy, r, t, color);
		}
		if (Tweaks.crossDot.isOn() || style.equals("dot")) {
			bar(a, b, t, t, color, outline, outlineColor);
		}
		Draw.pop();
	}

	private static void bar(int x, int y, int w, int h, int color, boolean outline, int outlineColor) {
		if (outline) {
			Draw.rect(x - 1, y - 1, w + 2, 1, outlineColor);
			Draw.rect(x - 1, y + h, w + 2, 1, outlineColor);
			Draw.rect(x - 1, y, 1, h, outlineColor);
			Draw.rect(x + w, y, 1, h, outlineColor);
		}
		Draw.rect(x, y, w, h, color);
	}

	/** A ring drawn as pixel rows (each row: the parts between the inner and outer circle). */
	private static void ring(int cx, int cy, float radius, int t, int color) {
		float outer = radius + t / 2.0F;
		float inner = radius - t / 2.0F;
		int ro = (int) Math.ceil(outer);
		for (int dy = -ro; dy < ro; dy++) {
			float y = dy + 0.5F;
			float xo = (float) Math.sqrt(Math.max(0, outer * outer - y * y));
			float xi = inner > 0 && Math.abs(y) < inner ? (float) Math.sqrt(inner * inner - y * y) : 0;
			int o = Math.round(xo);
			int i = Math.round(xi);
			if (o <= 0) {
				continue;
			}
			if (i <= 0) {
				Draw.rect(cx - o, cy + dy, 2 * o, 1, color);
			} else {
				Draw.rect(cx - o, cy + dy, o - i, 1, color);
				Draw.rect(cx + i, cy + dy, o - i, 1, color);
			}
		}
	}
}
