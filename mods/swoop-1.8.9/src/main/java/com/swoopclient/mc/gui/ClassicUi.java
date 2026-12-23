package com.swoopclient.mc.gui;

import com.mojang.blaze3d.platform.GlStateManager;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawableHelper;
import net.minecraft.util.Identifier;

/**
 * Vanilla-looking widgets drawn from the active resource pack's {@code widgets.png}, for the
 * Classic theme: a custom GUI pack restyles these exactly as it restyles vanilla's own buttons.
 */
public final class ClassicUi {
	public static final int BUTTON_H = 20;
	private static final Identifier WIDGETS = new Identifier("textures/gui/widgets.png");
	private static final DrawableHelper HELPER = new DrawableHelper();

	private ClassicUi() {
	}

	/** A vanilla button face: {@code state} 0 disabled, 1 normal, 2 hovered. Always 20 tall. */
	public static void button(MinecraftClient client, int x, int y, int w, String label, int state) {
		GlStateManager.color(1, 1, 1, 1);
		GlStateManager.enableBlend();
		client.getTextureManager().bindTexture(WIDGETS);
		int v = 46 + state * 20;
		int half = w / 2;
		HELPER.drawTexture(x, y, 0, v, half, BUTTON_H);
		HELPER.drawTexture(x + half, y, 200 - (w - half), v, w - half, BUTTON_H);
		if (label != null && !label.isEmpty()) {
			int color = state == 0 ? 0xA0A0A0 : state == 2 ? 0xFFFFA0 : 0xE0E0E0;
			int tw = client.textRenderer.getStringWidth(label);
			com.swoopclient.mc.core.Mc.textWithShadow(client.textRenderer, label, x + (w - tw) / 2f, y + 6, color);
		}
	}

	/** A vanilla slider: the disabled-button track with a button-face handle. */
	public static void slider(MinecraftClient client, int x, int y, int w, double fraction, String label, boolean hovered) {
		button(client, x, y, w, null, 0);
		int hx = x + (int) Math.round(fraction * (w - 8));
		GlStateManager.color(1, 1, 1, 1);
		client.getTextureManager().bindTexture(WIDGETS);
		HELPER.drawTexture(hx, y, 0, 66, 4, BUTTON_H);
		HELPER.drawTexture(hx + 4, y, 196, 66, 4, BUTTON_H);
		int tw = client.textRenderer.getStringWidth(label);
		com.swoopclient.mc.core.Mc.textWithShadow(client.textRenderer, label, x + (w - tw) / 2f, y + 6, hovered ? 0xFFFFA0 : 0xE0E0E0);
	}
}
