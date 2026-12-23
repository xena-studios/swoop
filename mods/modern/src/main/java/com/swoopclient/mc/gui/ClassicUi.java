package com.swoopclient.mc.gui;

import com.swoopclient.mc.platform.Gfx;
import net.minecraft.client.Minecraft;

/**
 * Vanilla-looking widgets drawn from the active resource pack, for the Classic theme: a custom
 * GUI pack restyles these exactly as it restyles vanilla's own buttons.
 */
public final class ClassicUi {
	public static final int BUTTON_H = 20;

	private ClassicUi() {
	}

	/** A vanilla button face: {@code state} 0 disabled, 1 normal, 2 hovered. Always 20 tall. */
	public static void button(Minecraft client, int x, int y, int w, String label, int state) {
		Gfx.vanillaButton(x, y, w, BUTTON_H, state);
		if (label != null && !label.isEmpty()) {
			int color = state == 0 ? 0xFFA0A0A0 : state == 2 ? 0xFFFFFFA0 : 0xFFE0E0E0;
			Draw.text(label, x + (w - Draw.width(label)) / 2f, y + 6, color, true);
		}
	}

	/** A vanilla slider: the disabled-button track with a small button-face handle. */
	public static void slider(Minecraft client, int x, int y, int w, double fraction, String label, boolean hovered) {
		Gfx.vanillaButton(x, y, w, BUTTON_H, 0);
		int hx = x + (int) Math.round(fraction * (w - 8));
		Gfx.vanillaButton(hx, y, 8, BUTTON_H, hovered ? 2 : 1);
		Draw.text(label, x + (w - Draw.width(label)) / 2f, y + 6, hovered ? 0xFFFFFFA0 : 0xFFE0E0E0, true);
	}
}
