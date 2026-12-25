package com.swoopclient.common.serverapi;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Other clients' mod names mapped to Swoop module ids, so a server already running
 * Badlion's mod API or Lunar's Apollo turns off the matching Swoop modules too.
 * Names Swoop has no module for map to nothing and are ignored.
 */
public final class ModNames {
	private ModNames() {
	}

	/** Badlion mod name (as in its config.json "modsDisallowed") -> Swoop id. */
	private static final Map<String, String> BADLION = new HashMap<String, String>();
	/** Lunar mod id (Apollo "mod_setting" option prefix, e.g. "zoom" in "zoom.enabled") -> Swoop id. */
	private static final Map<String, String> LUNAR = new HashMap<String, String>();

	static {
		//      Badlion name        Lunar id             Swoop id
		both("Zoom",              "zoom",             "zoom");
		both("Perspective",       "freelook",         "freelook");
		both("MiniMap",           "minimap",          "minimap");
		both("Waypoints",         "waypoints",        "waypoints");
		both("Hitboxes",          "hitbox",           "hitboxes");
		both("FPS",               "fps",              "fps");
		both("CPS",               "cps",              "cps");
		both("Keystrokes",        "keystrokes",       "keystrokes");
		both("Armor Status",      "armorstatus",      "armor");
		both("Potion Status",     "potion-effects",   "potions");
		both("Coordinates",       "coordinates",      "coords");
		both("Ping",              "ping",             "ping");
		both("Clock",             "clock",            "clock");
		both("Combo Counter",     "combo",            "combo");
		both("Reach Display",     "reach-display",    "reach");
		both("Crosshair",         "crosshair",        "crosshair");
		both("Hit Color",         "hit-color",        "hitcolor");
		both("Animations",        "one-seven-visuals","oldanimations");
		both("Particles",         "particle-changer", "particles");
		both("Fog Customizer",    "fog",              "nofog");
		both("Fullbright",        "lighting",         "fullbright");
		both("ToggleSprint",      "toggle-sneak",     "togglesprint");
		both("Motion Blur",       "motion-blur",      "motionblur");
		both("Item Physics",      "item-physics",     "itemphysics");
		BADLION.put(key("Item Size"), "itemmodel");
		LUNAR.put(key("day-counter"), "day");
		LUNAR.put(key("direction-hud"), "compass");
		LUNAR.put(key("item-counter"), "helditems");
		LUNAR.put(key("momentum"), "speed");
		LUNAR.put(key("saturation"), "saturation");
		LUNAR.put(key("server-address"), "server");
		LUNAR.put(key("view-angles"), "rotation");
	}

	private static void both(String badlion, String lunar, String swoop) {
		BADLION.put(key(badlion), swoop);
		LUNAR.put(key(lunar), swoop);
	}

	/** Only letters and digits count: "Armor Status", "armorstatus" and "armor-status" are the same. */
	private static String key(String name) {
		return name.replace(" ", "").replace("_", "").replace("-", "").toLowerCase(Locale.ROOT);
	}

	/** The Swoop module id for a Badlion mod name, or null. */
	public static String fromBadlion(String badlionName) {
		return badlionName == null ? null : BADLION.get(key(badlionName));
	}

	/** The Swoop module id for a Lunar mod id, or null. */
	public static String fromLunar(String lunarId) {
		return lunarId == null ? null : LUNAR.get(key(lunarId));
	}
}
