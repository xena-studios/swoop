package com.swoopclient.mc.cosmetics;

import com.swoopclient.common.Brand;
import com.swoopclient.common.emote.Emote;
import com.swoopclient.common.emote.EmoteWheel;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.gui.UiText;
import net.minecraft.client.gui.screen.Screen;
import org.lwjgl.input.Keyboard;

/**
 * The emote wheel: point at one and click, or press its number. Escape closes it.
 * The world stays in view and doesn't pause.
 */
public final class EmoteScreen extends Screen {
	private static final int W = 74;
	private static final int H = 24;
	private static final int DEAD_ZONE = 18;

	private float radius() {
		return Math.min(82f, height / 2f - H);
	}

	@Override
	public void render(int mouseX, int mouseY, float delta) {
		Draw.rect(0, 0, width, height, 0x50000000);
		int picked = EmoteWheel.at(mouseX - width / 2.0, mouseY - height / 2.0, DEAD_ZONE);
		boolean swoop = Theme.swoop();
		Emote[] all = Emote.values();
		for (int i = 0; i < all.length; i++) {
			boolean on = i == picked;
			int x = Math.round(width / 2f + EmoteWheel.x(i, radius() * 1.25f)) - W / 2;
			int y = Math.round(height / 2f + EmoteWheel.y(i, radius())) - H / 2;
			Draw.block(x, y, W, H, 2, on ? Brand.ACCENT : swoop ? Brand.RAISED : 0xE0101010, on ? Brand.ACCENT_EDGE : Brand.EDGE);
			UiText.text(textRenderer, Integer.toString(i + 1), x + 7, y + 8, on ? Brand.ON_ACCENT : Brand.TEXT_MUTED, false);
			UiText.text(textRenderer, all[i].label(), x + 17, y + 8, on ? Brand.ON_ACCENT : Brand.TEXT, false);
		}
	}

	private void play(int i) {
		client.setScreen(null);
		Emoting.play(Emote.values()[i]);
	}

	@Override
	protected void mouseClicked(int mouseX, int mouseY, int button) {
		int i = EmoteWheel.at(mouseX - width / 2.0, mouseY - height / 2.0, DEAD_ZONE);
		if (button == 0 && i >= 0) {
			play(i);
		} else {
			client.setScreen(null);
		}
	}

	@Override
	protected void keyPressed(char typed, int key) {
		int i = key - Keyboard.KEY_1; // 1 to 8 follow each other
		if (i >= 0 && i < Emote.values().length) {
			play(i);
		} else if (key == Keyboard.KEY_ESCAPE) {
			client.setScreen(null);
		}
	}

	@Override
	public boolean shouldPauseGame() {
		return false;
	}
}
