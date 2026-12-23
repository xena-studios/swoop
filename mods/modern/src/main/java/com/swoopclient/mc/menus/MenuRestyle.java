package com.swoopclient.mc.menus;

import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.PixelArt;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.hud.Clicks;
import com.swoopclient.mc.mixin.WidgetAccessor;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Widgets;
import net.minecraft.client.gui.components.AbstractWidget;
import net.minecraft.client.gui.components.events.GuiEventListener;
import net.minecraft.client.gui.screens.Screen;

import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.WeakHashMap;

/**
 * Swoop's title screen and pause menu, made by restyling vanilla's own screens in place rather
 * than replacing them. Vanilla (and every other mod: Mod Menu's button, Forge's Mods button, Main
 * Menu Credits, ...) builds its widgets as usual; in the Swoop theme this then places those very
 * widgets by the player's menu layout (Swoop settings, Menus), draws Swoop's background, panel and
 * logo instead of the panorama and Minecraft logo, and draws Swoop's button faces. Clicks still go
 * to vanilla's widgets, so vanilla's code runs every action. Buttons Swoop doesn't know (other
 * mods') are laid out with the rest; small icon buttons (language, accessibility, ...) keep their
 * look in a row in the corner. The Classic preset keeps vanilla's positions.
 * <p>
 * In the Classic theme the screens stay vanilla, plus Swoop's button in the icon row.
 */
public final class MenuRestyle {
	/** Buttons Swoop added, by layout item id. */
	private static final Map<AbstractWidget, String> OURS = new WeakHashMap<AbstractWidget, String>();
	private static final EnumMap<MenuScreen, State> CURRENT = new EnumMap<MenuScreen, State>(MenuScreen.class);
	/** Labels of the buttons other mods put in each menu last time it opened (the editor previews them). */
	private static final EnumMap<MenuScreen, List<MenuItem>> LAST_EXTRAS = new EnumMap<MenuScreen, List<MenuItem>>(MenuScreen.class);
	private static final EnumMap<MenuScreen, MenuPreset> LAST_PRESET = new EnumMap<MenuScreen, MenuPreset>(MenuScreen.class);
	/** The title screen's entrance plays once per session. */
	private static boolean introPlayed;
	/** The restyled menu being drawn now, or null. */
	private static State drawing;

	private MenuRestyle() {
	}

	/** One open title or pause screen. */
	public static final class State {
		final Screen screen;
		final MenuScreen which;
		final MenuView view;
		final Map<AbstractWidget, MenuSlot> managed = new IdentityHashMap<AbstractWidget, MenuSlot>();
		final Map<AbstractWidget, MenuGeometry.Box> vanilla = new IdentityHashMap<AbstractWidget, MenuGeometry.Box>();
		final List<AbstractWidget> tray = new ArrayList<AbstractWidget>();
		final List<AbstractWidget> hiddenTitles = new ArrayList<AbstractWidget>();
		int signature;
		int shownW;
		int shownH;
		MenuPreset shownPreset;
		boolean prepared;
		final long opened;
		long intro;
		MenuGeometry.Logo classicLogo;

		State(Screen screen, MenuScreen which) {
			this.screen = screen;
			this.which = which;
			this.view = new MenuView(which);
			this.opened = Motion.reduced() ? 0 : Motion.nanos();
			if (which == MenuScreen.TITLE && !introPlayed && !Motion.reduced()) {
				introPlayed = true;
				intro = opened;
			}
		}

		float shown(int delay, int duration) {
			if (intro != 0) {
				return Motion.progress(intro, delay, duration);
			}
			return which == MenuScreen.PAUSE && opened != 0 ? Motion.progress(opened, 0, Motion.MEDIUM) : 1;
		}

		/** The bird's flight into place (0..1): only in the title screen's first entrance. */
		float flight() {
			return intro == 0 ? 1 : com.swoopclient.common.menus.SwoopIn.progress(Motion.millisSince(intro) - 60);
		}
	}

	/** Swoop restyles menus in the Swoop theme. */
	public static boolean enabled() {
		return Theme.swoop();
	}

	public static List<MenuItem> lastExtras(MenuScreen which) {
		List<MenuItem> l = LAST_EXTRAS.get(which);
		return l == null ? Collections.<MenuItem>emptyList() : l;
	}

	// ------------------------------------------------------------------ init

	/**
	 * After vanilla's init: Swoop's own buttons for this menu (Swoop settings, and the shortcuts
	 * the player added). The screen's mixin adds them as widgets.
	 */
	public static List<AbstractWidget> buttonsFor(final Screen screen, MenuScreen which) {
		List<AbstractWidget> out = new ArrayList<AbstractWidget>();
		AbstractWidget swoop = Widgets.button("Swoop", screen.width / 2 - 10, 0, 20, 20, () -> Mc.setScreen(new SwoopSettingsScreen(screen)));
		OURS.put(swoop, "swoop");
		out.add(swoop);
		if (enabled()) {
			for (final MenuItem item : Menus.layout(which).items()) {
				if (!item.isShortcut() || item.hidden || (which == MenuScreen.PAUSE && !Shortcuts.usableInWorld(item))) {
					continue;
				}
				AbstractWidget b = Widgets.button(item.label, 0, 0, 200, 20, () -> Shortcuts.run(screen, item));
				OURS.put(b, item.id);
				out.add(b);
			}
		}
		// Classic positions: the Swoop button joins the row of small icon buttons, or sits beside
		// the top button when there's no such row. (Other presets place it themselves.)
		placeClassic(screen, swoop);
		return out;
	}

	private static void placeClassic(Screen screen, AbstractWidget swoop) {
		List<AbstractWidget> squares = new ArrayList<AbstractWidget>();
		AbstractWidget top = null;
		for (GuiEventListener l : Widgets.children(screen)) {
			if (!(l instanceof AbstractWidget) || l == swoop) {
				continue;
			}
			AbstractWidget w = (AbstractWidget) l;
			if (isSquare(w)) {
				squares.add(w);
			} else if (Widgets.isButton(w) && !Widgets.plainText(w) && w.getWidth() >= 150
					&& (top == null || Widgets.y(w) < Widgets.y(top))) {
				top = w;
			}
		}
		// The longest run of squares on one line, each within a few pixels of the next.
		List<AbstractWidget> row = new ArrayList<AbstractWidget>();
		for (AbstractWidget s : squares) {
			List<AbstractWidget> r = new ArrayList<AbstractWidget>();
			for (AbstractWidget o : squares) {
				if (Widgets.y(o) == Widgets.y(s)) {
					r.add(o);
				}
			}
			r.sort((a, b) -> Widgets.x(a) - Widgets.x(b));
			boolean contiguous = true;
			for (int i = 1; i < r.size(); i++) {
				contiguous &= Widgets.x(r.get(i)) - (Widgets.x(r.get(i - 1)) + r.get(i - 1).getWidth()) <= 6;
			}
			if (contiguous && r.size() > row.size()) {
				row = r;
			}
		}
		if (row.size() >= 2) {
			int gap = 4;
			int total = (row.size() + 1) * 20 + row.size() * gap;
			int x = screen.width / 2 - total / 2;
			int y = Widgets.y(row.get(0));
			for (AbstractWidget s : row) {
				Widgets.setX(s, x);
				x += s.getWidth() + gap;
			}
			Widgets.setX(swoop, x);
			Widgets.setY(swoop, y);
		} else if (top != null) {
			Widgets.setX(swoop, Widgets.x(top) + top.getWidth() + 4);
			Widgets.setY(swoop, Widgets.y(top));
		} else {
			Widgets.setX(swoop, screen.width / 2 + 104);
			Widgets.setY(swoop, screen.height / 4 + 48);
		}
	}

	/** The pause menu's first init: keep a picture of the world for the title screen's "World" background. */
	public static void pauseOpened() {
		if (enabled()) {
			MenuBackgrounds.captureWorld();
		}
	}

	// ------------------------------------------------------------------ per frame

	/** At the start of a restyled menu's frame (idempotent within the frame). Returns its state, or null. */
	public static State prepare(Screen screen, MenuScreen which) {
		if (!enabled()) {
			drawing = null;
			return null;
		}
		State st = CURRENT.get(which);
		if (st == null || st.screen != screen) {
			if (st != null) {
				st.view.remember();
			}
			st = new State(screen, which);
			CURRENT.put(which, st);
		}
		drawing = st;
		if (st.prepared) {
			return st;
		}
		st.prepared = true;
		int sig = signature(screen);
		MenuPreset preset = Menus.preset(which);
		if (sig != st.signature || st.shownW != screen.width || st.shownH != screen.height) {
			st.view.remember();
			classify(st, st.signature != 0);
			st.signature = sig;
		} else if (preset != st.shownPreset) {
			st.view.remember();
			classify(st, true);
		}
		for (Map.Entry<AbstractWidget, MenuSlot> e : st.managed.entrySet()) {
			MenuSlot s = e.getValue();
			AbstractWidget w = e.getKey();
			s.step();
			setVisible(w, s.visible);
			if (s.visible) {
				Widgets.setX(w, s.x());
				Widgets.setY(w, s.y());
				w.setWidth(s.w());
				((WidgetAccessor) w).swoop$setHeight(s.h());
			}
		}
		return st;
	}

	/** At the end of the frame. */
	public static void finish(State st) {
		if (st != null) {
			Object saved = Gfx.save();
			st.prepared = false;
			drawing = null;
			Gfx.restore(saved);
		}
	}

	/** Tile labels on top, after the widgets (call with Gfx active). */
	public static void overlay(State st) {
		if (st != null && st.shownPreset != MenuPreset.CLASSIC) {
			st.view.tileLabels();
		}
	}

	/**
	 * Swoop's background behind the menu (in place of the panorama or vanilla's dim). Gfx must
	 * be active. Returns false when vanilla's own background should show (pause menu, "World").
	 */
	public static boolean background(State st) {
		if (st == null) {
			return false;
		}
		return st.view.background(st.screen.width, st.screen.height, (int) Mc.mouseX(), (int) Mc.mouseY());
	}

	/** The panel, logo and Sidebar cards (Gfx active). */
	public static void decorations(State st) {
		if (st == null) {
			return;
		}
		float panel = st.shown(st.intro != 0 ? 230 : 0, Motion.MEDIUM + 80);
		if (st.shownPreset == MenuPreset.CLASSIC) {
			if (st.classicLogo != null) {
				MenuView.drawLogo(st.classicLogo, st.shown(60, 520), st.shown(150, 520), st.flight());
			}
			return;
		}
		st.view.panel(panel, 12);
		st.view.logo(st.shown(60, 520), st.shown(150, 520), st.flight());
		st.view.cards(st.screen, (int) Mc.mouseX(), (int) Mc.mouseY(), st.shown(290, Motion.MEDIUM));
	}

	public static boolean click(State st, double x, double y) {
		return st != null && st.shownPreset != MenuPreset.CLASSIC && st.view.click((int) x, (int) y);
	}

	/**
	 * Before 1.19.3 a menu draws its own title text (not a widget): it's hidden wherever Swoop's
	 * logo takes its place, as the title widget is from 1.19.3.
	 */
	public static boolean hidesTitle() {
		State st = drawing;
		return st != null && (st.shownPreset != MenuPreset.CLASSIC || st.classicLogo != null);
	}

	/** The restyled menu being drawn now, or null. */
	public static State current() {
		return drawing;
	}

	/** True while a restyled menu draws (vanilla's panorama, logo and splash text step aside). */
	public static boolean drawing() {
		return drawing != null;
	}

	/**
	 * From the button hook: draw this button Swoop's way if a restyled menu manages it, or Swoop's
	 * own icon button in vanilla style. Returns true if drawn (vanilla's drawing is skipped).
	 */
	public static boolean drawButton(AbstractWidget w) {
		State st = drawing;
		MenuSlot s = st == null ? null : st.managed.get(w);
		if (s != null) {
			boolean hovered = Widgets.hovered(w);
			s.active = w.active;
			s.draw(hovered, focused(w), Clicks.down(0));
			return true;
		}
		String ours = OURS.get(w);
		if ("swoop".equals(ours) && w.getWidth() <= 24) {
			// Classic theme: a vanilla button face with the mark on it.
			Gfx.vanillaButton(Widgets.x(w), Widgets.y(w), w.getWidth(), height(w), !w.active ? 0 : Widgets.hovered(w) ? 2 : 1);
			int px = Math.max(1, (height(w) - 6) / PixelArt.MARK.height());
			float size = px * PixelArt.MARK.width();
			PixelArt.MARK.draw(Widgets.x(w) + (w.getWidth() - size) / 2f, Widgets.y(w) + (height(w) - size) / 2f, px, 0xFFFFFFFF);
			return true;
		}
		return ours == null && VanillaButtons.button(w);
	}

	// ------------------------------------------------------------------ layout

	private static int signature(Screen screen) {
		int h = 1;
		for (GuiEventListener l : Widgets.children(screen)) {
			h = h * 31 + System.identityHashCode(l);
		}
		return h == 0 ? 1 : h;
	}

	/** Sort the screen's widgets into layout items, tray icons and the rest, and lay them out. */
	private static void classify(State st, boolean glide) {
		Screen screen = st.screen;
		MenuScreen which = st.which;
		st.managed.clear();
		st.tray.clear();
		st.hiddenTitles.clear();
		Map<String, AbstractWidget> byItem = new HashMap<String, AbstractWidget>();
		List<MenuItem> extras = new ArrayList<MenuItem>();
		int n = 0;
		for (GuiEventListener l : Widgets.children(screen)) {
			if (!(l instanceof AbstractWidget)) {
				continue;
			}
			AbstractWidget w = (AbstractWidget) l;
			if (!st.vanilla.containsKey(w)) {
				st.vanilla.put(w, new MenuGeometry.Box(Widgets.x(w), Widgets.y(w), w.getWidth(), height(w)));
			}
			if (Widgets.title(w)) {
				st.hiddenTitles.add(w);
				continue;
			}
			if (!(Widgets.isButton(w)) || Widgets.plainText(w)) {
				continue;
			}
			String id = OURS.get(w);
			if (id == null) {
				id = itemFor(which, key(w));
			}
			if ("swoop".equals(id) || (id == null && !isSquare(w)) || (id != null && !byItem.containsKey(id))) {
				if (id == null) {
					String k = key(w);
					id = "btn-" + (k != null ? k : String.valueOf(n++));
					if (byItem.containsKey(id)) {
						id = id + "-" + n++;
					}
					extras.add(MenuItem.builtin(id, false, true, iconFor(k)));
				}
				byItem.put(id, w);
			} else if (isSquare(w)) {
				st.tray.add(w);
			}
		}
		List<MenuItem> labelled = new ArrayList<MenuItem>();
		for (MenuItem e : extras) {
			AbstractWidget w = byItem.get(e.id);
			labelled.add(new MenuItem(e.id, MenuItem.Kind.BUILTIN, "", Widgets.label(w), false, true, e.icon));
		}
		LAST_EXTRAS.put(which, labelled);

		MenuPreset preset = Menus.preset(which);
		// Glide from where the buttons were last drawn when the arrangement changed (a new preset).
		boolean animate = glide || (LAST_PRESET.get(which) != null && LAST_PRESET.get(which) != preset);
		LAST_PRESET.put(which, preset);
		st.shownPreset = preset;
		st.shownW = screen.width;
		st.shownH = screen.height;
		MenuLayout saved = Menus.layout(which);
		// Items with no widget here (no LAN without a world, shortcuts that make no sense in a world).
		Set<String> missing = new HashSet<String>();
		for (MenuItem i : saved.items()) {
			if (!byItem.containsKey(i.id)) {
				missing.add(i.id);
			}
		}
		MenuLayout layout = withExtras(saved.without(missing), labelled, which);

		List<MenuSlot> slots = new ArrayList<MenuSlot>();
		MenuGeometry.Box zero = new MenuGeometry.Box(screen.width / 2, screen.height / 2, 1, MenuView.BUTTON_H);
		for (MenuItem item : layout.items()) {
			AbstractWidget w = byItem.get(item.id);
			if (w == null) {
				continue;
			}
			String label = "swoop".equals(item.id) ? "Swoop" : Widgets.label(w).replace("...", "");
			MenuSlot s = new MenuSlot(item, label, zero);
			st.managed.put(w, s);
			slots.add(s);
		}

		if (preset == MenuPreset.CLASSIC) {
			// Vanilla's positions: every button stays where the game put it.
			st.view.layout(preset, layout, Collections.<MenuSlot>emptyList(), screen.width, screen.height, true);
			int top = Integer.MAX_VALUE;
			for (Map.Entry<AbstractWidget, MenuSlot> e : st.managed.entrySet()) {
				MenuGeometry.Box b = st.vanilla.get(e.getKey());
				boolean icon = "swoop".equals(e.getValue().item.id);
				if (icon) {
					b = new MenuGeometry.Box(Widgets.x(e.getKey()), Widgets.y(e.getKey()), 20, 20);
				}
				if (e.getValue().item.placement != null) { // dragged in the editor
					b = b.at(e.getValue().item.placement.x(b.w, screen.width), e.getValue().item.placement.y(b.h, screen.height));
				}
				e.getValue().target(b, icon ? MenuGeometry.Style.TILE : MenuGeometry.Style.CENTER, true);
				e.getValue().visible = !e.getValue().item.hidden;
				top = Math.min(top, b.y);
			}
			for (AbstractWidget t : st.tray) {
				MenuGeometry.Box b = st.vanilla.get(t);
				Widgets.setX(t, b.x);
				Widgets.setY(t, b.y);
			}
			st.classicLogo = classicLogo(st, top);
			for (AbstractWidget t : st.hiddenTitles) {
				setVisible(t, st.classicLogo == null);
			}
		} else {
			st.view.layout(preset, layout, slots, screen.width, screen.height, !animate);
			placeTray(st);
			for (AbstractWidget t : st.hiddenTitles) {
				setVisible(t, false);
			}
			st.classicLogo = null;
		}
		long start = which == MenuScreen.TITLE ? st.intro : st.opened;
		if (start != 0 && !animate) {
			int k = 0;
			int base = st.intro != 0 ? 290 : 40;
			int step = st.intro != 0 ? Motion.STAGGER : 25;
			for (MenuSlot s : slots) {
				if (s.visible) {
					s.reveal(start, base + step * k++);
				}
			}
		}
	}

	/** Classic preset: the Swoop logo where the vanilla logo or title was. */
	private static MenuGeometry.Logo classicLogo(State st, int topButton) {
		MenuGeometry.Result r = MenuGeometry.compute(MenuPreset.CLASSIC, Menus.layout(st.which), st.screen.width, st.screen.height, MenuView.BUTTON_H);
		if (r.logo == null || topButton == Integer.MAX_VALUE) {
			return r.logo;
		}
		MenuGeometry.Box b = r.logo.box;
		int y = st.which == MenuScreen.TITLE ? Math.min(b.y, topButton - b.h - 12) : topButton - b.h - 12;
		if (y < 2) {
			return null; // no room: keep vanilla's title text
		}
		return r.logo.at(b.at(b.x, y));
	}

	/** Small icon buttons (language, accessibility, friends, ...) in a row in the bottom-right corner. */
	private static void placeTray(State st) {
		int n = st.tray.size();
		if (n == 0) {
			return;
		}
		int gap = 4;
		int x = st.screen.width - 6 - n * 20 - (n - 1) * gap;
		int y = st.screen.height - (st.which == MenuScreen.TITLE ? 36 : 26);
		for (AbstractWidget t : st.tray) {
			Widgets.setX(t, x);
			Widgets.setY(t, y);
			x += 20 + gap;
		}
	}

	/** {@code layout} with other mods' buttons added just above Quit / Disconnect, where players expect them. */
	public static MenuLayout withExtras(MenuLayout layout, List<MenuItem> extras, MenuScreen which) {
		MenuLayout out = layout.plus(extras);
		String last = which == MenuScreen.TITLE ? "quit" : "disconnect";
		List<MenuItem> items = out.items();
		int added = items.size() - layout.items().size();
		if (added > 0 && items.size() > added && items.get(items.size() - 1 - added).id.equals(last)) {
			for (int i = 0; i < added; i++) {
				out.move(last, 1);
			}
		}
		return out;
	}

	// ------------------------------------------------------------------ widgets

	private static int height(AbstractWidget w) {
		//? if >=1.16 {
		return w.getHeight();
		//?} else {
		/*return ((WidgetAccessor) w).swoop$height();
		*///?}
	}

	private static boolean isSquare(AbstractWidget w) {
		return w.getWidth() == height(w) && w.getWidth() <= 24;
	}

	/** Translation keys of the labels {@link #itemFor} and {@link #iconFor} know (before 1.16 they're matched by text). */
	private static final String[] KNOWN_KEYS = {"menu.singleplayer", "menu.playdemo", "menu.multiplayer", "menu.options", "menu.quit",
			"menu.returnToGame", "gui.advancements", "gui.stats", "menu.shareToLan", "options.worldOptions.button", "menu.disconnect",
			"menu.returnToMenu", "menu.online", "modmenu.title"};

	private static String key(AbstractWidget w) {
		return Widgets.key(w, KNOWN_KEYS);
	}

	/** Vanilla's buttons by their label's translation key. */
	private static String itemFor(MenuScreen which, String key) {
		if (key == null) {
			return null;
		}
		if (which == MenuScreen.TITLE) {
			switch (key) {
				case "menu.singleplayer":
				case "menu.playdemo":
					return "singleplayer";
				case "menu.multiplayer":
					return "multiplayer";
				case "menu.options":
					return "options";
				case "menu.quit":
					return "quit";
				default:
					return null;
			}
		}
		switch (key) {
			case "menu.returnToGame":
				return "resume";
			case "gui.advancements":
				return "achievements";
			case "gui.stats":
				return "stats";
			case "menu.options":
				return "options";
			case "menu.shareToLan":
			case "options.worldOptions.button":
				return "lan";
			case "menu.disconnect":
			case "menu.returnToMenu":
				return "disconnect";
			default:
				return null;
		}
	}

	private static String iconFor(String key) {
		if (key == null) {
			return "dot";
		}
		if (key.equals("menu.online")) {
			return "realms";
		}
		if (key.contains("mods") || key.startsWith("modmenu")) {
			return "mods";
		}
		if (key.contains("feedback") || key.contains("Bugs") || key.contains("Reporting")) {
			return "dot";
		}
		return "dot";
	}

	private static boolean focused(AbstractWidget w) {
		return Widgets.focused(w);
	}

	static void setVisible(AbstractWidget w, boolean v) {
		//? if >=26.4 {
		w.setVisible(v);
		//?} else {
		/*w.visible = v;
		*///?}
	}
}
