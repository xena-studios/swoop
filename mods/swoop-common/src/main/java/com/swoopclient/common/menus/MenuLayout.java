package com.swoopclient.common.menus;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * What the player changed about one menu under one preset: button order, hidden buttons,
 * shortcuts, dragged positions, the logo, the panel's width and the background. A fresh layout
 * is just the preset as designed.
 */
public final class MenuLayout {
	/** Solid background colours to cycle through (ARGB). */
	public static final int[] SOLID_COLOURS = {0xFF121212, 0xFF1C1C1C, 0xFF201A12, 0xFF101820, 0xFF14201A, 0xFF241418};
	public static final int MIN_PANEL = 120;
	public static final int MAX_PANEL = 320;
	public static final int MIN_LOGO = -2;
	public static final int MAX_LOGO = 2;

	public final MenuScreen screen;
	private final List<MenuItem> items = new ArrayList<MenuItem>();
	public boolean logo = true;
	/** Logo size relative to the preset's own: each step is one pixel scale up or down. */
	public int logoStep;
	public Placement logoAt;
	public MenuBackground background;
	public int solidColour = SOLID_COLOURS[0];
	/** File name in config/swoop/backgrounds, for {@link MenuBackground#IMAGE}. */
	public String image = "";
	/** Panel or column width, or 0 for the preset's own. */
	public int panelWidth;
	private int nextShortcut = 1;

	public MenuLayout(MenuScreen screen) {
		this.screen = screen;
		this.background = screen == MenuScreen.PAUSE ? MenuBackground.WORLD : MenuBackground.SWOOP;
		items.addAll(defaults(screen));
	}

	/**
	 * Set by the game layer when the loader has a mod list to open (Forge's "Mods" screen), so the
	 * title menu gets a "mods" button like the loader's own menu has.
	 */
	public static volatile boolean modListButton;

	/** The buttons a menu has before the player changes anything, in order. */
	public static List<MenuItem> defaults(MenuScreen screen) {
		List<MenuItem> out = new ArrayList<MenuItem>();
		if (screen == MenuScreen.TITLE) {
			out.add(MenuItem.builtin("singleplayer", true, false, "world"));
			out.add(MenuItem.builtin("multiplayer", false, false, "server"));
			out.add(MenuItem.builtin("swoop", false, true, "swoop"));
			out.add(MenuItem.builtin("options", false, true, "options"));
			if (modListButton) {
				out.add(MenuItem.builtin("mods", false, false, "mods"));
			}
			out.add(MenuItem.builtin("quit", false, false, "quit"));
		} else {
			out.add(MenuItem.builtin("resume", true, false, "resume"));
			out.add(MenuItem.builtin("achievements", false, true, "trophy"));
			out.add(MenuItem.builtin("stats", false, true, "stats"));
			out.add(MenuItem.builtin("options", false, true, "options"));
			out.add(MenuItem.builtin("lan", false, true, "lan"));
			out.add(MenuItem.builtin("swoop", false, false, "swoop"));
			out.add(MenuItem.builtin("disconnect", false, false, "quit"));
		}
		return out;
	}

	/** Every item, hidden ones included, in the player's order. */
	public List<MenuItem> items() {
		return Collections.unmodifiableList(items);
	}

	public List<MenuItem> visible() {
		List<MenuItem> out = new ArrayList<MenuItem>();
		for (MenuItem i : items) {
			if (!i.hidden) {
				out.add(i);
			}
		}
		return out;
	}

	public MenuItem get(String id) {
		for (MenuItem i : items) {
			if (i.id.equals(id)) {
				return i;
			}
		}
		return null;
	}

	/** Move an item {@code delta} places in the order; returns false at either end. */
	public boolean move(String id, int delta) {
		MenuItem item = get(id);
		if (item == null) {
			return false;
		}
		int from = items.indexOf(item);
		int to = from + delta;
		if (to < 0 || to >= items.size()) {
			return false;
		}
		items.remove(from);
		items.add(to, item);
		return true;
	}

	/** Add a shortcut at the end; returns it. */
	public MenuItem addShortcut(MenuItem.Kind kind, String arg, String label) {
		if (kind == MenuItem.Kind.BUILTIN) {
			throw new IllegalArgumentException("shortcuts only");
		}
		String id;
		do {
			id = "shortcut-" + nextShortcut++;
		} while (get(id) != null);
		MenuItem item = new MenuItem(id, kind, arg, label, false, false, MenuItem.iconFor(kind));
		items.add(item);
		return item;
	}

	/** Remove a shortcut; built-in buttons can only be hidden. */
	public boolean remove(String id) {
		MenuItem item = get(id);
		return item != null && item.isShortcut() && items.remove(item);
	}

	public void setPanelWidth(int w) {
		panelWidth = w <= 0 ? 0 : Math.max(MIN_PANEL, Math.min(MAX_PANEL, w));
	}

	public void setLogoStep(int step) {
		logoStep = Math.max(MIN_LOGO, Math.min(MAX_LOGO, step));
	}

	/**
	 * A copy with extra buttons at the end (buttons another mod put in the menu), so they're laid
	 * out with the rest. The extras aren't saved.
	 */
	public MenuLayout plus(List<MenuItem> extra) {
		MenuLayout c = copy();
		for (MenuItem e : extra) {
			if (c.get(e.id) == null) {
				c.items.add(e);
			}
		}
		return c;
	}

	/**
	 * Take {@code shown}'s order (this layout plus other mods' buttons, as laid out): those buttons
	 * become part of the saved layout, so the player can move or hide them like the rest.
	 */
	public void adopt(MenuLayout shown) {
		for (MenuItem i : shown.items) {
			if (get(i.id) == null && i.isOtherMod()) {
				items.add(i.copy());
			}
		}
		List<MenuItem> ordered = new ArrayList<MenuItem>();
		for (MenuItem i : shown.items) {
			MenuItem mine = get(i.id);
			if (mine != null) {
				ordered.add(mine);
			}
		}
		for (MenuItem i : items) {
			if (!ordered.contains(i)) {
				ordered.add(i); // items not shown here (no LAN without a world) keep their place at the end
			}
		}
		items.clear();
		items.addAll(ordered);
	}

	/** A copy without some items (shortcuts that make no sense on this screen, for example). */
	public MenuLayout without(java.util.Set<String> ids) {
		MenuLayout c = copy();
		java.util.Iterator<MenuItem> it = c.items.iterator();
		while (it.hasNext()) {
			if (ids.contains(it.next().id)) {
				it.remove();
			}
		}
		return c;
	}

	/** True when nothing differs from the preset as designed. */
	public boolean isDefault() {
		return toJson().equals(new MenuLayout(screen).toJson());
	}

	public MenuLayout copy() {
		MenuLayout c = new MenuLayout(screen);
		c.items.clear();
		for (MenuItem i : items) {
			c.items.add(i.copy());
		}
		c.logo = logo;
		c.logoStep = logoStep;
		c.logoAt = logoAt;
		c.background = background;
		c.solidColour = solidColour;
		c.image = image;
		c.panelWidth = panelWidth;
		c.nextShortcut = nextShortcut;
		return c;
	}

	public JsonObject toJson() {
		JsonObject o = new JsonObject();
		JsonArray list = new JsonArray();
		for (MenuItem i : items) {
			list.add(i.toJson());
		}
		o.add("items", list);
		o.addProperty("logo", logo);
		o.addProperty("logoStep", logoStep);
		if (logoAt != null) {
			o.add("logoAt", logoAt.toJson());
		}
		o.addProperty("background", background.id());
		o.addProperty("solidColour", String.format("#%08X", solidColour));
		o.addProperty("image", image);
		o.addProperty("panelWidth", panelWidth);
		return o;
	}

	/**
	 * Read a saved layout. Anything broken falls back to the preset's value, built-in buttons
	 * missing from the save (a newer Swoop may add some) are put back at their usual place, and
	 * built-ins this version doesn't know are dropped.
	 */
	public static MenuLayout fromJson(MenuScreen screen, JsonObject o) {
		MenuLayout l = new MenuLayout(screen);
		if (o == null) {
			return l;
		}
		try {
			JsonElement items = o.get("items");
			if (items != null && items.isJsonArray()) {
				List<MenuItem> defaults = defaults(screen);
				List<MenuItem> read = new ArrayList<MenuItem>();
				for (JsonElement e : items.getAsJsonArray()) {
					if (!e.isJsonObject()) {
						continue;
					}
					JsonObject io = e.getAsJsonObject();
					MenuItem item = null;
					if (io.has("kind")) {
						item = MenuItem.shortcutFromJson(io);
					} else if (io.has("id")) {
						String id = io.get("id").getAsString();
						for (MenuItem d : defaults) {
							if (d.id.equals(id)) {
								item = d.copy();
							}
						}
						if (item == null && id.startsWith(MenuItem.OTHER_MOD)) {
							// Another mod's button the player placed: kept (left out while that mod isn't there).
							item = new MenuItem(id, MenuItem.Kind.BUILTIN, "", io.has("label") ? io.get("label").getAsString() : "", false, true, "");
						}
					}
					if (item == null || contains(read, item.id)) {
						continue;
					}
					item.hidden = io.has("hidden") && io.get("hidden").getAsBoolean();
					JsonElement at = io.get("at");
					item.placement = at != null && at.isJsonObject() ? Placement.fromJson(at.getAsJsonObject()) : null;
					read.add(item);
					if (item.isShortcut()) {
						l.bumpShortcutCounter(item.id);
					}
				}
				for (int d = 0; d < defaults.size(); d++) {
					MenuItem def = defaults.get(d);
					if (!contains(read, def.id)) {
						read.add(Math.min(d, read.size()), def.copy());
					}
				}
				l.items.clear();
				l.items.addAll(read);
			}
			if (o.has("logo")) {
				l.logo = o.get("logo").getAsBoolean();
			}
			if (o.has("logoStep")) {
				l.setLogoStep(o.get("logoStep").getAsInt());
			}
			JsonElement at = o.get("logoAt");
			l.logoAt = at != null && at.isJsonObject() ? Placement.fromJson(at.getAsJsonObject()) : null;
			if (o.has("background")) {
				l.background = MenuBackground.parse(o.get("background").getAsString(), l.background);
			}
			if (o.has("solidColour")) {
				l.solidColour = parseColour(o.get("solidColour").getAsString(), l.solidColour);
			}
			if (o.has("image")) {
				l.image = o.get("image").getAsString();
			}
			if (o.has("panelWidth")) {
				l.setPanelWidth(o.get("panelWidth").getAsInt());
			}
		} catch (RuntimeException e) {
			// A hand-edited or damaged entry never stops the menu from opening.
			return new MenuLayout(screen);
		}
		return l;
	}

	private void bumpShortcutCounter(String id) {
		if (id.startsWith("shortcut-")) {
			try {
				nextShortcut = Math.max(nextShortcut, Integer.parseInt(id.substring(9)) + 1);
			} catch (NumberFormatException ignored) {
				// A custom id: the counter skips taken ids anyway.
			}
		}
	}

	private static boolean contains(List<MenuItem> list, String id) {
		for (MenuItem i : list) {
			if (i.id.equals(id)) {
				return true;
			}
		}
		return false;
	}

	private static int parseColour(String s, int fallback) {
		try {
			String hex = s.startsWith("#") ? s.substring(1) : s;
			long v = Long.parseLong(hex, 16);
			return hex.length() <= 6 ? (int) (0xFF000000L | v) : (int) v;
		} catch (RuntimeException e) {
			return fallback;
		}
	}
}
