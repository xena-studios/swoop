package com.swoopclient.common.waypoints;

import java.util.Locale;

/**
 * Which waypoints apply: one key per server (or singleplayer world) and dimension, e.g.
 * {@code server:play.example.net/0} or {@code world:New World/-1}.
 */
public final class Scope {
	private Scope() {
	}

	/** A multiplayer server. The address is normalized so "Play.Example.net:25565" and "play.example.net" match. */
	public static String server(String address, int dimension) {
		return "server:" + normalizeAddress(address) + "/" + dimension;
	}

	/** A singleplayer world, by its save folder name. */
	public static String world(String levelName, int dimension) {
		String name = levelName == null ? "" : levelName.trim();
		return "world:" + (name.isEmpty() ? "world" : name) + "/" + dimension;
	}

	static String normalizeAddress(String address) {
		String a = address == null ? "" : address.trim().toLowerCase(Locale.ROOT);
		if (a.endsWith(":25565")) {
			a = a.substring(0, a.length() - ":25565".length());
		}
		// A fully qualified name ("example.net.") is the same server.
		if (a.endsWith(".")) {
			a = a.substring(0, a.length() - 1);
		}
		return a.isEmpty() ? "unknown" : a;
	}

	/** The dimension a scope key is for, or 0 if it has none. */
	public static int dimension(String scope) {
		int slash = scope.lastIndexOf('/');
		if (slash < 0) {
			return 0;
		}
		try {
			return Integer.parseInt(scope.substring(slash + 1));
		} catch (NumberFormatException e) {
			return 0;
		}
	}

	/**
	 * The dimension a server-side world name means, for server waypoints: "world_nether" or
	 * "minecraft:the_nether" is the Nether (-1), anything with "end" the End (1), "world" or
	 * "overworld" the Overworld (0). Empty or unknown means every dimension (null), so a
	 * waypoint is never lost to an unusual world name.
	 */
	public static Integer dimensionOf(String world) {
		String w = world == null ? "" : world.trim().toLowerCase(Locale.ROOT);
		if (w.isEmpty()) {
			return null;
		}
		if (w.contains("nether")) {
			return -1;
		}
		if (w.endsWith("end") || w.contains("the_end")) {
			return 1;
		}
		if (w.equals("world") || w.endsWith("overworld")) {
			return 0;
		}
		return null;
	}

	/** Human label for a dimension number (1.8.9: -1 Nether, 0 Overworld, 1 End). */
	public static String dimensionName(int dimension) {
		switch (dimension) {
			case -1: return "Nether";
			case 0: return "Overworld";
			case 1: return "The End";
			default: return "Dimension " + dimension;
		}
	}
}
