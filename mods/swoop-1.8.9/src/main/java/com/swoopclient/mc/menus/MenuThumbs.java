package com.swoopclient.mc.menus;

import com.swoopclient.common.Brand;
import com.swoopclient.common.menus.MenuBackground;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.motion.Ease;
import com.swoopclient.mc.gui.Draw;

/**
 * A small live picture of a menu under a preset, drawn from the same geometry the real menu
 * uses (including whatever the player moved, hid or added), so picking a preset shows exactly
 * what you'll get.
 */
public final class MenuThumbs {
	/** The menu is laid out at this size, then scaled into the thumbnail. */
	private static final int REF_W = 480;
	private static final int REF_H = 270;

	private MenuThumbs() {
	}

	/**
	 * @param hover 0..1 hover amount
	 */
	public static void draw(MenuScreen screen, MenuPreset preset, int x, int y, int w, int h, boolean selected, float hover) {
		MenuLayout layout = Menus.layouts().get(screen, preset);
		// Frame: the accent when it's the one in use, brightening on hover.
		int frame = selected ? Brand.ACCENT : Ease.lerpColor(Brand.LIFT, Brand.ACCENT_STRONG, hover * 0.7f);
		Draw.rounded(x - 2, y - 2, w + 4, h + 4, frame);
		Draw.rect(x, y, w, h, backgroundColour(layout, screen));
		if (layout.background == MenuBackground.SWOOP) {
			// A hint of the backdrop's soft light.
			Draw.rect(x + w / 4, y + h / 3, w / 2, h / 3, Brand.withAlpha(Brand.TEXT, 0.06f));
		}
		MenuGeometry.Result r = MenuGeometry.compute(preset, layout, REF_W, REF_H, MenuView.BUTTON_H);
		float sx = w / (float) REF_W;
		float sy = h / (float) REF_H;
		if (r.panel != null) {
			int c = r.panelStyle == MenuGeometry.PanelStyle.STRIP ? 0xD0161616 : Brand.RAISED;
			box(x, y, r.panel, sx, sy, c);
		}
		if (r.cards != null) {
			MenuGeometry.Box c = r.cards;
			box(x, y, new MenuGeometry.Box(c.x, c.y, c.w, Math.min(c.h, 90)), sx, sy, 0xE0262626);
		}
		if (r.logo != null) {
			MenuGeometry.Box l = r.logo.box;
			int mark = MenuGeometry.MARK * r.logo.markScale;
			if (r.logo.style == MenuGeometry.LogoStyle.STACKED) {
				box(x, y, new MenuGeometry.Box(l.x + (l.w - mark) / 2, l.y, mark, mark), sx, sy, Brand.ACCENT);
				int ww = MenuGeometry.WORD_W * r.logo.wordScale;
				int wh = MenuGeometry.WORD_H * r.logo.wordScale;
				box(x, y, new MenuGeometry.Box(l.x + (l.w - ww) / 2, l.y + l.h - wh, ww, wh), sx, sy, Brand.TEXT);
			} else {
				box(x, y, new MenuGeometry.Box(l.x, l.y, mark, l.h), sx, sy, Brand.ACCENT);
				int ww = MenuGeometry.WORD_W * r.logo.wordScale;
				int wh = MenuGeometry.WORD_H * r.logo.wordScale;
				box(x, y, new MenuGeometry.Box(l.x + mark + 6, l.y + (l.h - wh) / 2, ww, wh), sx, sy, Brand.TEXT);
			}
		}
		for (MenuGeometry.ButtonBox b : r.buttons) {
			box(x, y, b.box, sx, sy, b.item.primary ? Brand.ACCENT : Brand.LIFT_STRONG);
		}
	}

	private static int backgroundColour(MenuLayout layout, MenuScreen screen) {
		switch (layout.background) {
			case SOLID:
				return layout.solidColour;
			case WORLD:
				return screen == MenuScreen.PAUSE ? 0xFF35402F : 0xFF2A3326;
			case IMAGE:
				return 0xFF242A33;
			default:
				return Brand.BG;
		}
	}

	private static void box(int ox, int oy, MenuGeometry.Box b, float sx, float sy, int colour) {
		int x0 = ox + Math.round(b.x * sx);
		int y0 = oy + Math.round(b.y * sy);
		int x1 = ox + Math.round((b.x + b.w) * sx);
		int y1 = oy + Math.round((b.y + b.h) * sy);
		Draw.rect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0), colour);
	}
}
