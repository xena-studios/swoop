package com.swoopclient.mc.menus;

import com.swoopclient.mc.gui.UiText;
import com.mojang.blaze3d.platform.GlStateManager;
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
import com.swoopclient.mc.gui.Textures;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.network.ServerInfo;
import net.minecraft.client.resource.language.I18n;
import org.lwjgl.input.Keyboard;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Lays out and draws one menu (title or pause) from its preset and the player's layout: places
 * the buttons, and draws the background, panel, logo, Sidebar cards and Dock labels around them.
 * Also gives the menu keyboard focus (arrows / Tab, Enter).
 */
public final class MenuView {
	public static final int BUTTON_H = 22;

	/** Where each button was last drawn, per menu, so a re-laid-out menu glides from there. */
	private static final Map<MenuScreen, Map<String, MenuButton>> LAST = new EnumMap<MenuScreen, Map<String, MenuButton>>(MenuScreen.class);

	public final MenuScreen screen;
	private MenuPreset preset = MenuPreset.CENTRED;
	private MenuLayout layout;
	private MenuGeometry.Result result;
	private final List<MenuButton> buttons = new ArrayList<MenuButton>();
	private int focus = -1;
	private final List<Object[]> cardHits = new ArrayList<Object[]>();
	private final Map<String, Tween> tileLabels = new HashMap<String, Tween>();
	private List<String[]> servers;

	public MenuView(MenuScreen screen) {
		this.screen = screen;
	}

	/** The label of a built-in button, in the game's language. */
	public static String label(MenuItem item, boolean singleplayer) {
		if (item.isShortcut()) {
			return item.label;
		}
		String id = item.id;
		if ("singleplayer".equals(id)) {
			return I18n.translate("menu.singleplayer");
		} else if ("multiplayer".equals(id)) {
			return I18n.translate("menu.multiplayer");
		} else if ("swoop".equals(id)) {
			return "Swoop";
		} else if ("options".equals(id)) {
			return I18n.translate("menu.options").replace("...", "");
		} else if ("quit".equals(id)) {
			return I18n.translate("menu.quit");
		} else if ("mods".equals(id)) {
			//? if <1.8 {
			/*return "Mods"; // Forge 1.7.10's own menu has no translation for it
			*///?} else {
			return I18n.translate("fml.menu.mods");
			//?}
		} else if ("resume".equals(id)) {
			return I18n.translate("menu.returnToGame");
		} else if ("achievements".equals(id)) {
			return I18n.translate("gui.achievements");
		} else if ("stats".equals(id)) {
			return I18n.translate("gui.stats");
		} else if ("lan".equals(id)) {
			return I18n.translate("menu.shareToLan");
		} else if ("disconnect".equals(id)) {
			return I18n.translate(singleplayer ? "menu.returnToMenu" : "menu.disconnect");
		}
		return id;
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

	public List<MenuButton> buttons() {
		return buttons;
	}

	/**
	 * Place {@code buttons} for {@code layout} under {@code preset}. New buttons start where the
	 * same item was last drawn and glide to their new place; {@code jump} places them at once.
	 */
	public void layout(MenuPreset preset, MenuLayout layout, List<MenuButton> buttons, int w, int h, boolean jump) {
		this.preset = preset;
		this.layout = layout;
		this.buttons.clear();
		this.buttons.addAll(buttons);
		result = MenuGeometry.compute(preset, layout, w, h, BUTTON_H);
		Map<String, MenuButton> last = LAST.get(screen);
		for (MenuButton b : buttons) {
			MenuGeometry.ButtonBox bb = b.item == null ? null : result.find(b.item.id);
			if (bb == null) {
				b.visible = false;
				continue;
			}
			b.visible = true;
			MenuButton was = last == null ? null : last.get(b.item.id);
			if (!jump && was != null) {
				// Start as the old button was (place and look), then glide to the new one.
				b.target(was.box(), was.style(), true);
				b.target(bb.box, bb.style, false);
			} else {
				b.target(bb.box, bb.style, true);
			}
		}
		if (focus >= buttons.size()) {
			focus = -1;
		}
	}

	/**
	 * Lay the same buttons out again after the layout or preset changed (the editor): each one
	 * glides from where it is to its new place. Buttons that became visible fade back in place.
	 */
	public void retarget(MenuPreset preset, int w, int h) {
		this.preset = preset;
		result = MenuGeometry.compute(preset, layout, w, h, BUTTON_H);
		for (MenuButton b : buttons) {
			MenuGeometry.ButtonBox bb = b.item == null ? null : result.find(b.item.id);
			if (bb == null) {
				b.visible = false;
				continue;
			}
			b.target(bb.box, bb.style, !b.visible);
			b.visible = true;
		}
	}

	/** Remember where every button is now (call when the menu closes or before re-laying it out). */
	public void remember() {
		Map<String, MenuButton> m = new HashMap<String, MenuButton>();
		for (MenuButton b : buttons) {
			if (b.visible && b.item != null) {
				m.put(b.item.id, b);
			}
		}
		LAST.put(screen, m);
	}

	// ------------------------------------------------------------------ drawing

	public void background(Screen s, int w, int h, int mx, int my) {
		MenuBackgrounds.draw(s, layout, w, h, mx, my, screen == MenuScreen.PAUSE);
	}

	/** The panel behind the buttons, faded by {@code shown} and lifted {@code rise} px until it lands. */
	public void panel(int w, int h, float shown, int rise) {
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
				Draw.block(p.x, p.y, p.w, p.h, 3, Brand.withAlpha(Brand.RAISED, 0.93f), Brand.EDGE);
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
		end(shown);
	}

	/** The logo, with the mark and the wordmark fading in separately ({@code mark}, {@code word} 0..1). */
	public void logo(float mark, float word) {
		logo(mark, word, 1);
	}

	/**
	 * As {@link #logo(float, float)}, with the bird swooping into place as {@code flight} goes
	 * 0..1 (eased; see SwoopIn). It comes from the left, so it never crosses the word.
	 */
	public void logo(float mark, float word, float flight) {
		MenuGeometry.Logo l = result.logo;
		if (l == null) {
			return;
		}
		int ms = MenuGeometry.MARK * l.markScale;
		int ww = MenuGeometry.WORD_W * l.wordScale;
		int wh = MenuGeometry.WORD_H * l.wordScale;
		MenuGeometry.Box b = l.box;
		boolean stacked = l.style == MenuGeometry.LogoStyle.STACKED;
		float dx = SwoopIn.x(flight, ms);
		float dy = SwoopIn.y(flight, ms);
		if (Draw.smooth()) {
			smoothLogo(l, ms, ww, wh, mark, word, dx, dy, SwoopIn.angle(flight));
			return;
		}
		if (stacked) {
			begin(mark, flight < 1 ? 0 : -10);
			SwoopMark.draw(b.x + (b.w - ms) / 2f + dx, b.y + dy, ms);
			end(mark);
			begin(word, 8);
			Draw.texture(Textures.WORDMARK, b.x + (b.w - ww) / 2f, b.y + b.h - wh, ww, wh, 0xFFFFFFFF);
			end(word);
		} else {
			begin(mark, flight < 1 ? 0 : -6);
			SwoopMark.draw(b.x + dx, b.y + (b.h - ms) / 2f + dy, ms);
			end(mark);
			begin(word, 6);
			Draw.texture(Textures.WORDMARK, b.x + ms + 6, b.y + (b.h - wh) / 2f, ww, wh, 0xFFFFFFFF);
			end(word);
		}
	}

	/**
	 * The Swoop theme's logo, as in the launcher: the smooth mark and the lowercase word
	 * "swoop" in Epilogue ExtraBold, in the same boxes as the pixel logo.
	 */
	private static void smoothLogo(MenuGeometry.Logo l, int ms, int ww, int wh, float mark, float word, float dx, float dy, double turn) {
		MenuGeometry.Box b = l.box;
		boolean stacked = l.style == MenuGeometry.LogoStyle.STACKED;
		float size = wordSize(ww, wh);
		float tw = UiText.widthOrVanilla("swoop", size, UiText.Face.HEADING);
		begin(mark, 0);
		if (stacked) {
			SwoopMark.drawSmooth(b.x + (b.w - ms) / 2f + dx, b.y + dy, ms, turn, Brand.TEXT);
		} else {
			SwoopMark.drawSmooth(b.x + dx, b.y + (b.h - ms) / 2f + dy, ms, turn, Brand.TEXT);
		}
		end(mark);
		begin(word, stacked ? 8 : 6);
		// The p's tail on the bottom of its box when stacked; level with the mark's middle beside it.
		float baseline = stacked ? b.y + b.h - size * 0.21f : b.y + b.h / 2f + size * 0.25f;
		float x = stacked ? b.x + (b.w - tw) / 2f : b.x + ms + Math.max(4, ms * 0.2f);
		UiText.drawOrVanilla("swoop", x, baseline - UiText.baseline(size), size, UiText.Face.HEADING, Brand.TEXT);
		end(word);
	}

	/** Epilogue's size for "swoop" in a ww × wh box: as wide as the box, capped by its height. */
	static float wordSize(int ww, int wh) {
		float at10 = UiText.widthOrVanilla("swoop", 10, UiText.Face.HEADING);
		float byWidth = at10 > 0 ? ww * 10f / at10 : wh * 1.6f;
		return Math.min(byWidth, wh * 1.5f);
	}

	/** Sidebar's cards: saved servers to join on the title screen, where you are in the pause menu. */
	public void cards(MinecraftClient client, Screen parent, int mx, int my, float shown) {
		cardHits.clear();
		MenuGeometry.Box c = result.cards;
		if (c == null || shown <= 0) {
			return;
		}
		TextRenderer font = client.textRenderer;
		begin(shown, 10);
		int y = c.y;
		if (screen == MenuScreen.TITLE) {
			if (servers == null) {
				servers = Shortcuts.servers(client); // read once per menu, not every frame
			}
			int rows = Math.min(3, servers.size());
			int h = 22 + Math.max(1, rows) * 22 + 6;
			Draw.block(c.x, y, c.w, h, 3, Brand.withAlpha(Brand.RAISED, 0.94f), Brand.EDGE);
			UiText.text(font, "Servers", c.x + 10, y + 9, Brand.TEXT, false);
			int ry = y + 24;
			if (servers.isEmpty()) {
				UiText.text(font, "Servers you add show up here.", c.x + 10, ry + 5, Brand.TEXT_MUTED, false);
			}
			for (int i = 0; i < rows; i++) {
				final String[] s = servers.get(i);
				boolean hov = mx >= c.x + 4 && mx < c.x + c.w - 4 && my >= ry && my < ry + 20;
				if (hov) {
					Draw.rounded(c.x + 4, ry, c.w - 8, 20, Brand.MUTED);
				}
				MenuIcons.draw("server", c.x + 10, ry + 6, 1, Brand.ACCENT);
				UiText.text(font, ellipsize(font, s[0], c.w - 40), c.x + 24, ry + 2, hov ? Brand.ACCENT_STRONG : Brand.TEXT, false);
				UiText.text(font, ellipsize(font, s[1], c.w - 40), c.x + 24, ry + 11, Brand.TEXT_MUTED, false);
				final MinecraftClient cl = client;
				final Screen back = parent;
				cardHits.add(new Object[] {new MenuGeometry.Box(c.x + 4, ry, c.w - 8, 20), new Runnable() {
					@Override
					public void run() {
						Shortcuts.run(cl, back, new MenuItem("card", MenuItem.Kind.JOIN_SERVER, s[1], s[0], false, false, "server"));
					}
				}});
				ry += 22;
			}
			y += h + 8;
		} else {
			ServerInfo entry = client.getCurrentServerEntry();
			String where = entry != null ? entry.address : "Singleplayer";
			String title = entry != null ? "Playing on" : "Playing";
			Draw.block(c.x, y, c.w, 40, 3, Brand.withAlpha(Brand.RAISED, 0.94f), Brand.EDGE);
			UiText.text(font, title, c.x + 10, y + 9, Brand.TEXT_MUTED, false);
			UiText.text(font, ellipsize(font, where, c.w - 20), c.x + 10, y + 21, Brand.TEXT, false);
			y += 48;
		}
		if (y + 34 <= c.y + c.h) {
			Draw.block(c.x, y, c.w, 34, 3, Brand.withAlpha(Brand.RAISED, 0.94f), Brand.EDGE);
			UiText.text(font, "Change this layout under", c.x + 10, y + 7, Brand.TEXT_MUTED, false);
			UiText.text(font, "Swoop > Menus.", c.x + 10, y + 17, Brand.TEXT_MUTED, false);
		}
		end(shown);
	}

	/** Labels above hovered dock tiles (drawn after the buttons, so they sit on top). */
	public void tileLabels(TextRenderer font) {
		for (MenuButton b : buttons) {
			if (!b.visible || b.style() != MenuGeometry.Style.TILE) {
				continue;
			}
			Tween t = tileLabels.get(b.item.id);
			if (t == null) {
				t = new Tween(0);
				tileLabels.put(b.item.id, t);
			}
			float a = t.toggle(b.hoverAmount() > 0.5f || b.focused, Motion.HOVER).get();
			if (a < 0.02f) {
				continue;
			}
			int tw = UiText.width(font, b.message) + 10;
			int lx = b.x + b.getWidth() / 2 - tw / 2;
			int ly = b.y - 16 - Math.round((1 - a) * 3);
			Draw.pushAlpha(a);
			Draw.rounded(lx, ly, tw, 13, 0xF0101010);
			UiText.text(font, b.message, lx + 5, ly + 3, Brand.TEXT, false);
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

	// ------------------------------------------------------------------ keyboard

	/** Visible buttons in reading order (top to bottom, left to right). */
	private List<MenuButton> order() {
		List<MenuButton> out = new ArrayList<MenuButton>();
		for (MenuButton b : buttons) {
			if (b.visible && b.active) {
				out.add(b);
			}
		}
		Collections.sort(out, new Comparator<MenuButton>() {
			@Override
			public int compare(MenuButton a, MenuButton b) {
				MenuGeometry.Box x = a.targetBox();
				MenuGeometry.Box y = b.targetBox();
				return x.y != y.y ? x.y - y.y : x.x - y.x;
			}
		});
		return out;
	}

	/**
	 * Arrow keys and Tab move the focus, Enter or Space presses the focused button.
	 * @return the button to press, or null
	 */
	public MenuButton key(int code) {
		List<MenuButton> order = order();
		if (order.isEmpty()) {
			return null;
		}
		MenuButton current = focus >= 0 && focus < buttons.size() ? buttons.get(focus) : null;
		int at = current == null ? -1 : order.indexOf(current);
		int next = at;
		boolean back = code == Keyboard.KEY_UP || code == Keyboard.KEY_LEFT
				|| (code == Keyboard.KEY_TAB && (Keyboard.isKeyDown(Keyboard.KEY_LSHIFT) || Keyboard.isKeyDown(Keyboard.KEY_RSHIFT)));
		if (code == Keyboard.KEY_RETURN || code == Keyboard.KEY_NUMPADENTER || code == Keyboard.KEY_SPACE) {
			return current != null && current.visible && current.active ? current : null;
		} else if (code == Keyboard.KEY_TAB || code == Keyboard.KEY_DOWN || code == Keyboard.KEY_RIGHT || back) {
			next = at < 0 ? (back ? order.size() - 1 : 0) : (at + (back ? -1 : 1) + order.size()) % order.size();
		} else {
			return null;
		}
		for (MenuButton b : buttons) {
			b.focused = false;
		}
		MenuButton f = order.get(next);
		f.focused = true;
		focus = buttons.indexOf(f);
		return null;
	}

	/** Pointer moved onto a button: keyboard focus gives way. */
	public void pointerMoved() {
		for (MenuButton b : buttons) {
			b.focused = false;
		}
		focus = -1;
	}

	// ------------------------------------------------------------------ helpers

	private static void begin(float shown, int rise) {
		Draw.pushAlpha(shown);
		GlStateManager.pushMatrix();
		GlStateManager.translate(0, (1 - shown) * rise, 0);
	}

	private static void end(float shown) {
		GlStateManager.popMatrix();
		Draw.popAlpha();
	}

	static String ellipsize(TextRenderer font, String s, int width) {
		if (UiText.width(font, s) <= width) {
			return s;
		}
		String dots = "...";
		int dw = UiText.width(font, dots);
		StringBuilder b = new StringBuilder();
		for (int i = 0; i < s.length(); i++) {
			if (UiText.width(font, b.toString() + s.charAt(i)) + dw > width) {
				break;
			}
			b.append(s.charAt(i));
		}
		return b + dots;
	}
}
