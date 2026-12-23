package com.swoopclient.common.menus;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.HashMap;
import java.util.Map;

/**
 * Every menu customisation, kept per screen and per preset (so trying another preset never
 * loses what you did to the last one). Stored as the {@code menus} object in swoop.json:
 * <pre>{ "title": { "centred": {...}, "sidebar": {...} }, "pause": { ... } }</pre>
 * A preset with no entry is used as designed.
 */
public final class MenuLayouts {
	private final Map<String, MenuLayout> layouts = new HashMap<String, MenuLayout>();

	private static String key(MenuScreen s, MenuPreset p) {
		return s.id() + "/" + p.id();
	}

	/** The layout for a screen under a preset; changes to it are kept until {@link #reset}. */
	public MenuLayout get(MenuScreen screen, MenuPreset preset) {
		String k = key(screen, preset);
		MenuLayout l = layouts.get(k);
		if (l == null) {
			l = new MenuLayout(screen);
			layouts.put(k, l);
		}
		return l;
	}

	/** Back to the preset as designed. */
	public void reset(MenuScreen screen, MenuPreset preset) {
		layouts.remove(key(screen, preset));
	}

	public boolean isCustomised(MenuScreen screen, MenuPreset preset) {
		MenuLayout l = layouts.get(key(screen, preset));
		return l != null && !l.isDefault();
	}

	public JsonObject toJson() {
		JsonObject root = new JsonObject();
		for (MenuScreen s : MenuScreen.values()) {
			JsonObject per = new JsonObject();
			for (MenuPreset p : MenuPreset.values()) {
				MenuLayout l = layouts.get(key(s, p));
				if (l != null && !l.isDefault()) {
					per.add(p.id(), l.toJson());
				}
			}
			if (per.entrySet().size() > 0) {
				root.add(s.id(), per);
			}
		}
		return root;
	}

	public static MenuLayouts fromJson(JsonObject root) {
		MenuLayouts out = new MenuLayouts();
		if (root == null) {
			return out;
		}
		for (MenuScreen s : MenuScreen.values()) {
			JsonElement per = root.get(s.id());
			if (per == null || !per.isJsonObject()) {
				continue;
			}
			for (MenuPreset p : MenuPreset.values()) {
				JsonElement e = per.getAsJsonObject().get(p.id());
				if (e != null && e.isJsonObject()) {
					out.layouts.put(key(s, p), MenuLayout.fromJson(s, e.getAsJsonObject()));
				}
			}
		}
		return out;
	}
}
