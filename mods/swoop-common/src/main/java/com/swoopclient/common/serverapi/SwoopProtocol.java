package com.swoopclient.common.serverapi;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonPrimitive;
import com.swoopclient.common.SafeJson;

import java.nio.charset.Charset;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * Swoop's server API on the {@code swoop:main} plugin channel: one UTF-8 JSON object per
 * plugin message, {@code {"v":1,"type":...}}. Spec: docs/server-protocol.md.
 *
 * <p>JSON rather than protobuf: Gson already ships with Minecraft and with every Bukkit
 * server, so neither side needs a new dependency; messages are tiny and rare; and server
 * owners can read and write them by hand. {@code v} versions the format.
 */
public final class SwoopProtocol {
	public static final String CHANNEL = "swoop:main";
	public static final int VERSION = 1;
	/** Longest waypoint id accepted (longer ones are refused). */
	public static final int MAX_WAYPOINT_ID = 64;
	/** Longest waypoint name kept (longer ones are cut). */
	public static final int MAX_WAYPOINT_NAME = 64;
	/** Longest world name accepted (longer ones are refused). */
	public static final int MAX_WORLD = 128;

	private static final Charset UTF_8 = Charset.forName("UTF-8");

	private SwoopProtocol() {
	}

	/** What the client sends after joining. */
	public static byte[] hello(String swoopVersion, String minecraftVersion, Collection<String> moduleIds) {
		JsonObject o = message("hello");
		o.addProperty("swoop", swoopVersion);
		o.addProperty("minecraft", minecraftVersion);
		JsonArray modules = new JsonArray();
		for (String id : moduleIds) {
			modules.add(new JsonPrimitive(id));
		}
		o.add("modules", modules);
		return o.toString().getBytes(UTF_8);
	}

	private static JsonObject message(String type) {
		JsonObject o = new JsonObject();
		o.addProperty("v", VERSION);
		o.addProperty("type", type);
		return o;
	}

	/** A message from the server. Exactly one of the fields is set, per {@link #type}. */
	public static final class Message {
		public final String type;
		/** {@code policy}: module ids the server turns off (replaces the previous policy). */
		public final Set<String> disabled;
		/** {@code notify} */
		public final Notification notification;
		/** {@code waypoint.add} */
		public final ServerWaypoint waypoint;
		/** {@code waypoint.remove} */
		public final String waypointId;
		/**
		 * {@code policy}: the profile the server suggests ({@code "profile": "Bedwars"}), or null.
		 * A hint only: the player's own profile rules win.
		 */
		public final String profile;

		private Message(String type, Set<String> disabled, Notification notification, ServerWaypoint waypoint, String waypointId) {
			this(type, disabled, notification, waypoint, waypointId, null);
		}

		private Message(String type, Set<String> disabled, Notification notification, ServerWaypoint waypoint, String waypointId, String profile) {
			this.type = type;
			this.disabled = disabled;
			this.notification = notification;
			this.waypoint = waypoint;
			this.waypointId = waypointId;
			this.profile = profile;
		}
	}

	/**
	 * Parse a server message, or null if it isn't one this client understands (bad JSON, a
	 * different {@code v}, an unknown {@code type}, or missing fields). Unknown fields are ignored.
	 */
	public static Message decode(byte[] payload) {
		JsonObject o;
		try {
			JsonElement e = SafeJson.parse(payload);
			if (e == null || !e.isJsonObject()) {
				return null;
			}
			o = e.getAsJsonObject();
		} catch (RuntimeException ex) {
			return null;
		}
		if (intOr(o, "v", -1) != VERSION) {
			return null;
		}
		String type = stringOr(o, "type", "");
		try {
			if (type.equals("policy")) {
				Set<String> disabled = new LinkedHashSet<String>();
				if (o.has("disabled") && o.get("disabled").isJsonArray()) {
					for (JsonElement id : o.getAsJsonArray("disabled")) {
						if (id.isJsonPrimitive()) {
							disabled.add(id.getAsString());
						}
					}
				}
				String profile = stringOr(o, "profile", "").trim();
				if (profile.length() > 64) {
					profile = profile.substring(0, 64);
				}
				return new Message(type, disabled, null, null, null, profile.isEmpty() ? null : profile);
			}
			if (type.equals("notify")) {
				String title = stringOr(o, "title", "");
				String text = stringOr(o, "text", "");
				if (title.isEmpty() && text.isEmpty()) {
					return null;
				}
				return new Message(type, null, new Notification(title, text, doubleOr(o, "seconds", 5)), null, null);
			}
			if (type.equals("waypoint.add")) {
				String id = stringOr(o, "id", "");
				String world = stringOr(o, "world", "");
				// An id or world cut short could match the wrong waypoint or world: refuse instead.
				if (id.isEmpty() || id.length() > MAX_WAYPOINT_ID || world.length() > MAX_WORLD
						|| !o.has("x") || !o.has("y") || !o.has("z")) {
					return null;
				}
				ServerWaypoint w = new ServerWaypoint(id, Notification.clip(stringOr(o, "name", id), MAX_WAYPOINT_NAME),
						intOr(o, "x", 0), intOr(o, "y", 0), intOr(o, "z", 0),
						parseColor(stringOr(o, "color", "")), world);
				return new Message(type, null, null, w, null);
			}
			if (type.equals("waypoint.remove")) {
				String id = stringOr(o, "id", "");
				return id.isEmpty() || id.length() > MAX_WAYPOINT_ID ? null : new Message(type, null, null, null, id);
			}
			if (type.equals("waypoint.clear")) {
				return new Message(type, null, null, null, null);
			}
		} catch (RuntimeException ex) {
			return null;
		}
		return null;
	}

	/** "#F5A524" or "F5A524"; Swoop's accent if missing or malformed. */
	static int parseColor(String s) {
		String hex = s.startsWith("#") ? s.substring(1) : s;
		if (hex.length() == 6) {
			try {
				return Integer.parseInt(hex, 16);
			} catch (NumberFormatException ignored) {
				// fall through
			}
		}
		return com.swoopclient.common.Brand.ACCENT & 0xFFFFFF;
	}

	private static String stringOr(JsonObject o, String key, String fallback) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() ? e.getAsString() : fallback;
	}

	private static int intOr(JsonObject o, String key, int fallback) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isNumber() ? (int) Math.floor(e.getAsDouble()) : fallback;
	}

	private static double doubleOr(JsonObject o, String key, double fallback) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isNumber() ? e.getAsDouble() : fallback;
	}
}
