package com.swoopclient.common.profiles;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * A saved set of Swoop settings: which modules are on and their settings (which includes the
 * HUD layout, HUD styles and the crosshair, since those are module settings), the interface
 * theme and the menu layouts. Applied over an instance's own settings; modules a version doesn't
 * have are kept in the profile and left alone there.
 *
 * <p>Rules pick a profile automatically: server address patterns, singleplayer, or being the
 * default. Spec: docs/rshift-menu.md.
 */
public final class Profile {
	String id;
	String name;
	/** Module id → {@code {"enabled": bool, "settings": {...}}}, like swoop.json's {@code modules}. */
	JsonObject modules = new JsonObject();
	/** {@code ui.theme} id, or null to leave the theme alone. */
	String theme;
	/** swoop.json's {@code menus} section, or null to leave the menus alone. */
	JsonObject menus;
	/** Address patterns ("*.hypixel.net", "play.example.net"); see {@link ProfileRules#matches}. */
	final List<String> servers = new ArrayList<String>();
	/** Use this profile in singleplayer worlds. */
	boolean singleplayer;

	Profile(String id, String name) {
		this.id = id;
		this.name = name;
	}

	public String id() {
		return id;
	}

	public String name() {
		return name;
	}

	public List<String> servers() {
		return new ArrayList<String>(servers);
	}

	public boolean singleplayer() {
		return singleplayer;
	}

	/** How many modules this profile has values for. */
	public int moduleCount() {
		return modules.entrySet().size();
	}

	JsonObject toJson() {
		JsonObject o = new JsonObject();
		o.addProperty("id", id);
		o.addProperty("name", name);
		o.add("modules", copy(modules));
		if (theme != null) {
			o.addProperty("theme", theme);
		}
		if (menus != null) {
			o.add("menus", copy(menus));
		}
		JsonArray s = new JsonArray();
		for (String p : servers) {
			s.add(new com.google.gson.JsonPrimitive(p));
		}
		o.add("servers", s);
		o.addProperty("singleplayer", singleplayer);
		return o;
	}

	/** Null when {@code o} isn't a usable profile (no name). */
	static Profile fromJson(JsonObject o) {
		String name = string(o, "name");
		if (name == null || name.trim().isEmpty()) {
			return null;
		}
		String id = string(o, "id");
		Profile p = new Profile(id == null || id.isEmpty() ? slug(name) : id, name.trim());
		JsonElement mods = o.get("modules");
		if (mods != null && mods.isJsonObject()) {
			p.modules = copy(mods.getAsJsonObject());
		}
		p.theme = string(o, "theme");
		JsonElement menus = o.get("menus");
		if (menus != null && menus.isJsonObject()) {
			p.menus = copy(menus.getAsJsonObject());
		}
		JsonElement servers = o.get("servers");
		if (servers != null && servers.isJsonArray()) {
			for (JsonElement e : servers.getAsJsonArray()) {
				if (e.isJsonPrimitive()) {
					String pat = ProfileRules.normalize(e.getAsString());
					if (!pat.isEmpty() && !p.servers.contains(pat)) {
						p.servers.add(pat);
					}
				}
			}
		}
		JsonElement sp = o.get("singleplayer");
		p.singleplayer = sp != null && sp.isJsonPrimitive() && sp.getAsJsonPrimitive().isBoolean() && sp.getAsBoolean();
		return p;
	}

	static String slug(String name) {
		String s = name.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
		return s.isEmpty() ? "profile" : s;
	}

	static JsonObject copy(JsonObject o) {
		return new com.google.gson.JsonParser().parse(o.toString()).getAsJsonObject();
	}

	private static String string(JsonObject o, String key) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() ? e.getAsString() : null;
	}
}
