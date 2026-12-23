package com.swoopclient.mc.dev;

import com.swoopclient.mc.gui.BaseScreen;
import com.swoopclient.mc.gui.ClassicUi;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.SwoopButton;
import com.swoopclient.mc.gui.ModuleIcons;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.gui.UiStyle;
import com.swoopclient.mc.gui.UiText;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.hud.Style;
import com.swoopclient.mc.hud.StyleKind;

/**
 * Development only ({@code SWOOP_GALLERY} or {@code SWOOP_MODERN_SHOTS=gallery}, see {@link
 * GalleryShots}): every shared piece of Swoop's interface on one screen, in the current style:
 * buttons, vanilla's button and slider as Swoop paints them (the same painter as {@link
 * com.swoopclient.mc.menus.VanillaButtons}), switches, sliders, tabs, status chips, a panel with
 * a card, and the HUD in each of its four styles.
 */
public final class GalleryScreen extends BaseScreen {
	private static final int GAP = 4;
	private int col;
	private int leftX;
	private int rightX;

	public GalleryScreen() {
		super("Gallery", null);
	}

	@Override
	protected void init() {
		col = (width - 24) / 2;
		leftX = 8;
		rightX = 16 + col;
	}

	private int buttonH() {
		return UiStyle.own() ? SwoopButton.HEIGHT : 20;
	}

	@Override
	protected void renderScreen(int mouseX, int mouseY, float delta) {
		UiText.text("Gallery: " + Theme.current().label() + " style", leftX, 8, UiStyle.text(), UiText.Face.STRONG);

		// ---- left: controls
		int y = 22;
		label("Buttons", leftX, y);
		y += 10;
		int bw = (col - 2 * GAP) / 3;
		UiStyle.button(leftX, y, bw, buttonH(), "Primary", true, true, 0, 0);
		UiStyle.button(leftX + bw + GAP, y, bw, buttonH(), "Hovered", false, true, 1, 0);
		UiStyle.button(leftX + 2 * (bw + GAP), y, bw, buttonH(), "Disabled", false, false, 0, 0);
		y += buttonH() + 6;
		label("Vanilla's button and slider", leftX, y);
		y += 10;
		int vw = (col - GAP) / 2;
		UiStyle.button(leftX, y, vw, 20, "Vanilla button", false, true, 0, 0);
		if (UiStyle.own()) {
			UiStyle.slider(leftX + vw + GAP, y, vw, 20, 0.4f, "FOV: 70", true, false);
		} else {
			ClassicUi.slider(client, leftX + vw + GAP, y, vw, 0.4, "FOV: 70", false);
		}
		y += 20 + 6;
		label("Switches and sliders", leftX, y);
		y += 10;
		int ch = UiStyle.own() ? 12 : 20;
		int tw = UiStyle.own() ? UiStyle.SWITCH_W : 40;
		UiStyle.toggle(leftX, y, tw, false, 0, 0);
		UiStyle.toggle(leftX + tw + GAP, y, tw, true, 1, 0);
		UiStyle.valueSlider(leftX + 2 * (tw + GAP), y, col - 2 * (tw + GAP), 0.6f, "60%", false);
		y += ch + 6;
		label("Tabs", leftX, y);
		y += 10;
		String[] tabs = {"All", "PvP", "Visual"};
		int tx = leftX;
		for (int i = 0; i < tabs.length; i++) {
			int w = UiText.width(tabs[i]) + 14;
			UiStyle.tab(tx, y, w, 14, tabs[i], i == 0, i == 1 ? 1 : 0);
			tx += w + GAP;
		}
		y += 14 + 6;
		label("Chips", leftX, y);
		y += 10;
		int cx = leftX;
		for (Object[] c : new Object[][] {{"On", UiStyle.Tone.ON}, {"Off", UiStyle.Tone.OFF}, {"In development", UiStyle.Tone.WARN}}) {
			cx += UiStyle.chip((String) c[0], cx, y, (UiStyle.Tone) c[1]) + 8;
		}

		// ---- right: surfaces and the HUD
		y = 22;
		label("Panel and card", rightX, y);
		y += 10;
		int ph = 44;
		UiStyle.panel(rightX, y, col, ph);
		int cw = col - 16;
		UiStyle.card(rightX + 8, y + 8, cw, ph - 16, 0);
		UiStyle.activeBar(rightX + 8, y + 8, cw, 1);
		ModuleIcons.draw(Hud.FPS, rightX + 14, y + 14, 16, 0xFFFFFFFF);
		UiText.text("FPS", rightX + 36, y + 13, UiStyle.text(), UiText.Face.STRONG);
		UiText.text("Frames per second.", rightX + 36, y + 22, UiStyle.muted(), false);
		UiStyle.toggle(rightX + 8 + cw - 6 - tw, y + 14, tw, true, 1, 0);
		y += ph + 6;
		label("HUD styles", rightX, y);
		y += 10;
		StyleKind[] kinds = StyleKind.values();
		int cell = (col - GAP) / 2;
		for (int i = 0; i < kinds.length; i++) {
			int hx = rightX + (i % 2) * (cell + GAP);
			int hy = y + (i / 2) * 30;
			// A slice of sky behind each, so light and dark styles both read.
			Draw.rect(hx, hy, cell, 26, 0xFF2D3B4A);
			UiText.text(kinds[i].label, hx + 3, hy + 2, 0xFFFFFFFF, true);
			Style.preview = kinds[i];
			try {
				Draw.push();
				Draw.translate(hx + cell - 4 - Hud.FPS.width(client, true), hy + 13 - Hud.FPS.height(client, true) / 2f);
				Hud.FPS.draw(client, true);
				Draw.pop();
			} finally {
				Style.preview = null;
			}
		}
	}

	private void label(String s, int x, int y) {
		UiText.text(s, x, y, UiStyle.muted(), !UiStyle.own());
	}
}
