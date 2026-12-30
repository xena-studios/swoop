package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.UiText;
import com.swoopclient.common.Brand;
import com.swoopclient.common.menus.SwoopIn;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.gui.SwoopMark;
import com.swoopclient.mc.gui.PixelArt;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.resources.language.I18n;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Lays out and draws one menu (title or pause) from its preset and the player's layout: places
 * the button slots, and draws the background, panel, logo, Sidebar cards and Dock labels around
 * them. Used by the restyled vanilla menus ({@link MenuRestyle}) and the layout editor alike.
 */
public final class MenuView {
	public static final int BUTTON_H = 22;

	/** Where each button was last drawn, per menu, so a re-laid-out menu glides from there. */
	private static final Map<MenuScreen, Map<String, MenuGeometry.Box>> LAST = new EnumMap<MenuScreen, Map<String, MenuGeometry.Box>>(MenuScreen.class);

	public final MenuScreen screen;
	private MenuPreset preset = MenuPreset.CENTRED;
	private MenuLayout layout;
	private MenuGeometry.Result result;
	private final List<MenuSlot> slots = new ArrayList<MenuSlot>();
	private final List<Object[]> cardHits = new ArrayList<Object[]>();
	private final Map<String, Tween> tileLabels = new HashMap<String, Tween>();
	private List<String[]> servers;

	public MenuView(MenuScreen screen) {
		this.screen = screen;
	}

	/** The label of a built-in button, in the game's language (the editor's preview uses these). */
	public static String label(MenuItem item) {
		if (item.isShortcut()) {
			return item.label;
		}
		String id = item.id;
		if ("singleplayer".equals(id)) {
			return I18n.get("menu.singleplayer");
		} else if ("multiplayer".equals(id)) {
			return I18n.get("menu.multiplayer");
		} else if ("swoop".equals(id)) {
			return "Swoop";
		} else if ("options".equals(id)) {
			return I18n.get("menu.options").replace("...", "");
		} else if ("quit".equals(id)) {
			return I18n.get("menu.quit");
		} else if ("resume".equals(id)) {
			return I18n.get("menu.returnToGame");
		} else if ("achievements".equals(id)) {
			return I18n.get("gui.advancements");
		} else if ("stats".equals(id)) {
			return I18n.get("gui.stats");
		} else if ("lan".equals(id)) {
			//? if >=26 {
			return I18n.get("options.worldOptions.button");
			//?} else {
			/*return I18n.get("menu.shareToLan");
			*///?}
		} else if ("disconnect".equals(id)) {
			boolean local = Mc.client().level == null || Mc.client().isLocalServer();
			return I18n.get(local ? "menu.returnToMenu" : "menu.disconnect");
		}
		return item.label.isEmpty() ? id : item.label;
	}

	public MenuGeometry.Result result() {
		return result;
	}

	public MenuLayout layout() {
		return layout;
	}

	public MenuPreset preset() {
		return preset;
	}

	public List<MenuSlot> slots() {
		return slots;
	}

	public MenuSlot slot(String id) {
		for (MenuSlot s : slots) {
			if (s.item.id.equals(id)) {
				return s;
			}
		}
		return null;
	}

	/**
	 * Place {@code slots} for {@code layout} under {@code preset}. Slots start where the same item
	 * was last drawn and glide to their new place; {@code jump} places them at once.
	 */
	public void layout(MenuPreset preset, MenuLayout layout, List<MenuSlot> slots, int w, int h, boolean jump) {
		this.preset = preset;
		this.layout = layout;
		this.slots.clear();
		this.slots.addAll(slots);
		result = MenuGeometry.compute(preset, layout, w, h, BUTTON_H, keepW(), keepH());
		Map<String, MenuGeometry.Box> last = LAST.get(screen);
		for (MenuSlot s : slots) {
			MenuGeometry.ButtonBox bb = result.find(s.item.id);
			if (bb == null) {
				s.visible = false;
				continue;
			}
			s.visible = true;
			MenuGeometry.Box was = last == null ? null : last.get(s.item.id);
			if (!jump && was != null) {
				s.target(was, bb.style, true);
				s.target(bb.box, bb.style, false);
			} else {
				s.target(bb.box, bb.style, true);
			}
		}
	}

	/** Lay the same slots out again after the layout or preset changed: each glides to its new place. */
	public void retarget(MenuPreset preset, int w, int h) {
		this.preset = preset;
		result = MenuGeometry.compute(preset, layout, w, h, BUTTON_H, keepW(), keepH());
		for (MenuSlot s : slots) {
			MenuGeometry.ButtonBox bb = result.find(s.item.id);
			if (bb == null) {
				s.visible = false;
				continue;
			}
			s.target(bb.box, bb.style, !s.visible);
			s.visible = true;
		}
	}

	/** Remember where every slot is now (when the menu closes, or before laying it out again). */
	public void remember() {
		Map<String, MenuGeometry.Box> m = new HashMap<String, MenuGeometry.Box>();
		for (MenuSlot s : slots) {
			if (s.visible) {
				m.put(s.item.id, s.box());
			}
		}
		LAST.put(screen, m);
	}

	// ------------------------------------------------------------------ drawing

	/** @return false when vanilla's own background should show (the pause menu's "World") */
	public boolean background(int w, int h, int mx, int my) {
		return MenuBackgrounds.draw(layout, w, h, mx, my, screen == MenuScreen.PAUSE && Mc.client().level != null);
	}

	/** The panel behind the buttons, faded by {@code shown} and lifted {@code rise} px until it lands. */
	public void panel(float shown, int rise) {
		MenuGeometry.Box p = result.panel;
		if (p == null || shown <= 0) {
			return;
		}
		begin(shown, rise);
		switch (result.panelStyle) {
			case STRIP:
				Draw.rect(p.x, p.y, p.w, p.h, 0xD8121212);
				Draw.rect(p.x + p.w - 1, p.y, 1, p.h, Brand.RULE);
				break;
			case DOCK:
				Draw.block(p.x, p.y, p.w, p.h, 3, 0xEE1C1C1C, Brand.EDGE);
				if (!Draw.smooth()) {
					Draw.rect(p.x + 2, p.y, p.w - 4, 1, Brand.LIFT);
				}
				break;
			case BLOCK:
			default:
				Draw.block(p.x, p.y, p.w, p.h, MenuGeometry.PANEL_DEPTH, Brand.RAISED, Brand.EDGE);
				if (!Draw.smooth()) {
					Draw.rect(p.x + 2, p.y, p.w - 4, 1, Brand.LIFT);
				}
				break;
		}
		end();
	}

	/** The logo, with the mark and the wordmark fading in separately ({@code mark}, {@code word} 0..1). */
	public void logo(float mark, float word) {
		logo(mark, word, 1);
	}

	/** As {@link #logo(float, float)}, with the bird swooping into place as {@code flight} goes 0..1. */
	public void logo(float mark, float word, float flight) {
		MenuGeometry.Logo l = result.logo;
		if (l != null) {
			drawLogo(l, mark, word, flight);
		}
	}

	/**
	 * The logo; the bird swoops in as {@code flight} goes 0..1 (eased; see SwoopIn). It comes
	 * from the left, so it never crosses the word.
	 */
	static void drawLogo(MenuGeometry.Logo l, float mark, float word, float flight) {
		int ms = MenuGeometry.MARK * l.markScale;
		int ww = MenuGeometry.WORD_W * l.wordScale;
		int wh = MenuGeometry.WORD_H * l.wordScale;
		float markPx = ms / (float) Math.max(1, PixelArt.MARK.width());
		float wordPx = ww / (float) Math.max(1, PixelArt.WORDMARK.width());
		MenuGeometry.Box b = l.box;
		boolean stacked = l.style == MenuGeometry.LogoStyle.STACKED;
		float dx = SwoopIn.x(flight, ms);
		float dy = SwoopIn.y(flight, ms);
		if (Draw.smooth()) {
			// The Swoop style: the smooth mark and the word "swoop" in Epilogue, as in the launcher.
			float size = wordSize(ww, wh);
			float tw = UiText.widthSized("swoop", size, UiText.Face.HEADING);
			begin(mark, 0);
			SwoopMark.draw((stacked ? b.x + (b.w - ms) / 2f : b.x) + dx, (stacked ? b.y : b.y + (b.h - ms) / 2f) + dy, ms, SwoopIn.angle(flight), Brand.TEXT);
			end();
			begin(word, stacked ? 8 : 6);
			float baseline = stacked ? b.y + b.h - size * 0.21f : b.y + b.h / 2f + size * 0.25f;
			float x = stacked ? b.x + (b.w - tw) / 2f : b.x + ms + Math.max(4, ms * 0.2f);
			UiText.drawSized("swoop", x, baseline - UiText.baseline(size), size, UiText.Face.HEADING, Brand.TEXT);
			end();
			return;
		}
		if (stacked) {
			begin(mark, flight < 1 ? 0 : -10);
			PixelArt.MARK.draw(Math.round(b.x + (b.w - ms) / 2f + dx), Math.round(b.y + dy), markPx, 0xFFFFFFFF);
			end();
			begin(word, 8);
			PixelArt.WORDMARK.draw(b.x + (b.w - ww) / 2f, b.y + b.h - wh, wordPx, 0xFFFFFFFF);
			end();
		} else {
			begin(mark, flight < 1 ? 0 : -6);
			PixelArt.MARK.draw(Math.round(b.x + dx), Math.round(b.y + (b.h - ms) / 2f + dy), markPx, 0xFFFFFFFF);
			end();
			begin(word, 6);
			PixelArt.WORDMARK.draw(b.x + ms + 6, b.y + (b.h - wh) / 2f, wordPx, 0xFFFFFFFF);
			end();
		}
	}

	/** Epilogue's size for "swoop" in a ww × wh box: as wide as the box, capped by its height. */
	public static float wordSize(int ww, int wh) {
		float at10 = UiText.widthSized("swoop", 10, UiText.Face.HEADING);
		float byWidth = at10 > 0 ? ww * 10f / at10 : wh * 1.6f;
		return Math.min(byWidth, wh * 1.5f);
	}

	/** Sidebar's cards: saved servers to join on the title screen, where you are in the pause menu. */
	public void cards(final net.minecraft.client.gui.screens.Screen parent, int mx, int my, float shown) {
		cardHits.clear();
		MenuGeometry.Box c = result.cards;
		if (c == null || shown <= 0) {
			return;
		}
		begin(shown, 10);
		int y = c.y;
		if (screen == MenuScreen.TITLE) {
			if (servers == null) {
				servers = Shortcuts.servers(); // read once per menu, not every frame
			}
			int rows = Math.min(3, servers.size());
			int h = 22 + Math.max(1, rows) * 22 + 6;
			Draw.block(c.x, y, c.w, h, 3, Brand.withAlpha(Brand.RAISED, 0.94f), Brand.EDGE);
			UiText.text("Servers", c.x + 10, y + 9, Brand.TEXT, false);
			int ry = y + 24;
			if (servers.isEmpty()) {
				UiText.text("Servers you add show up here.", c.x + 10, ry + 5, Brand.TEXT_MUTED, false);
			}
			for (int i = 0; i < rows; i++) {
				final String[] s = servers.get(i);
				boolean hov = mx >= c.x + 4 && mx < c.x + c.w - 4 && my >= ry && my < ry + 20;
				if (hov) {
					Draw.rounded(c.x + 4, ry, c.w - 8, 20, Brand.MUTED);
				}
				MenuIcons.draw("server", c.x + 10, ry + 6, 1, Brand.ACCENT);
				UiText.text(ellipsize(s[0], c.w - 40), c.x + 24, ry + 2, hov ? Brand.ACCENT_STRONG : Brand.TEXT, false);
				UiText.text(ellipsize(s[1], c.w - 40), c.x + 24, ry + 11, Brand.TEXT_MUTED, false);
				cardHits.add(new Object[] {new MenuGeometry.Box(c.x + 4, ry, c.w - 8, 20), (Runnable) () ->
						Shortcuts.run(parent, new MenuItem("card", MenuItem.Kind.JOIN_SERVER, s[1], s[0], false, false, "server"))});
				ry += 22;
			}
			y += h + 8;
		} else {
			net.minecraft.client.multiplayer.ServerData entry = Mc.client().getCurrentServer();
			String where = entry != null ? entry.ip : "Singleplayer";
			String title = entry != null ? "Playing on" : "Playing";
			Draw.block(c.x, y, c.w, 40, 3, Brand.withAlpha(Brand.RAISED, 0.94f), Brand.EDGE);
			UiText.text(title, c.x + 10, y + 9, Brand.TEXT_MUTED, false);
			UiText.text(ellipsize(where, c.w - 20), c.x + 10, y + 21, Brand.TEXT, false);
			y += 48;
		}
		if (y + 34 <= c.y + c.h) {
			Draw.block(c.x, y, c.w, 34, 3, Brand.withAlpha(Brand.RAISED, 0.94f), Brand.EDGE);
			UiText.text("Change this layout under", c.x + 10, y + 7, Brand.TEXT_MUTED, false);
			UiText.text("Swoop > Menus.", c.x + 10, y + 17, Brand.TEXT_MUTED, false);
		}
		end();
	}

	/** Labels above hovered dock tiles (drawn after the buttons, so they sit on top). */
	public void tileLabels() {
		for (MenuSlot s : slots) {
			if (!s.visible || s.style() != MenuGeometry.Style.TILE) {
				continue;
			}
			Tween t = tileLabels.get(s.item.id);
			if (t == null) {
				t = new Tween(0);
				tileLabels.put(s.item.id, t);
			}
			float a = t.toggle(s.hoverAmount() > 0.5f, Motion.HOVER).get();
			if (a < 0.02f) {
				continue;
			}
			int tw = UiText.width(s.label) + 10;
			int lx = s.x() + s.w() / 2 - tw / 2;
			int ly = s.y() - 16 - Math.round((1 - a) * 3);
			Draw.pushAlpha(a);
			Draw.rounded(lx, ly, tw, 13, 0xF0101010);
			UiText.text(s.label, lx + 5, ly + 3, Brand.TEXT, false);
			Draw.popAlpha();
		}
	}

	/** A click on a Sidebar card; true if one was hit. */
	public boolean click(int mx, int my) {
		for (Object[] hit : cardHits) {
			if (((MenuGeometry.Box) hit[0]).contains(mx, my)) {
				((Runnable) hit[1]).run();
				return true;
			}
		}
		return false;
	}

	// ------------------------------------------------------------------ helpers

	private static void begin(float shown, int rise) {
		Draw.pushAlpha(shown);
		Draw.push();
		Draw.translate(0, (1 - shown) * rise);
	}

	private static void end() {
		Draw.pop();
		Draw.popAlpha();
	}

	public static String ellipsize(String s, int width) {
		if (UiText.width(s) <= width) {
			return s;
		}
		String dots = "...";
		int dw = UiText.width(dots);
		StringBuilder b = new StringBuilder();
		for (int i = 0; i < s.length(); i++) {
			if (UiText.width(b.toString() + s.charAt(i)) + dw > width) {
				break;
			}
			b.append(s.charAt(i));
		}
		return b + dots;
	}

	/** The title screen's bottom-left corner where Forge and NeoForge write their versions: buttons keep clear. */
	private int keepH() {
		int lines = screen == MenuScreen.TITLE ? com.swoopclient.mc.core.loader.LoaderImpl.titleCornerLines() : 0;
		return lines * 10;
	}

	private int keepW() {
		return keepH() > 0 ? 190 : 0;
	}
}
