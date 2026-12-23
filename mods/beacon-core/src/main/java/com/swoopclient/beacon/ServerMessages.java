package com.swoopclient.beacon;

import java.nio.charset.Charset;
import java.util.Collection;
import java.util.regex.Pattern;

/**
 * Messages the server sends Swoop players on the {@code swoop:main} plugin channel: one
 * UTF-8 JSON object each, {@code {"v":1,"type":...}} (see docs/server-protocol.md).
 */
public final class ServerMessages {
	public static final String CHANNEL = "swoop:main";
	private static final Pattern MODULE_ID = Pattern.compile("[a-z0-9._-]+");
	private static final Charset UTF_8 = Charset.forName("UTF-8");

	private ServerMessages() {
	}

	/** Whether {@code id} is a valid module id (lowercase letters, digits, '.', '_' and '-'). */
	public static boolean validModuleId(String id) {
		return id != null && MODULE_ID.matcher(id).matches();
	}

	/** Turn these modules off for the player (replaces any earlier policy). Invalid ids are skipped. */
	public static byte[] policy(Collection<String> disabledModuleIds) {
		return policy(disabledModuleIds, null);
	}

	/**
	 * As {@link #policy(Collection)}, also suggesting a Swoop profile by name (null for none).
	 * A hint only: players' own profile rules win.
	 */
	public static byte[] policy(Collection<String> disabledModuleIds, String profile) {
		StringBuilder json = new StringBuilder("{\"v\":1,\"type\":\"policy\",");
		if (profile != null && !profile.trim().isEmpty()) {
			String p = profile.trim();
			json.append("\"profile\":").append(SwoopInfo.quote(p.length() > 64 ? p.substring(0, 64) : p)).append(',');
		}
		json.append("\"disabled\":[");
		boolean first = true;
		for (String id : disabledModuleIds) {
			if (!validModuleId(id)) {
				continue;
			}
			json.append(first ? "" : ",").append(SwoopInfo.quote(id));
			first = false;
		}
		return json.append("]}").toString().getBytes(UTF_8);
	}

	/** A toast in the top-right corner. */
	public static byte[] notify(String title, String text, double seconds) {
		return ("{\"v\":1,\"type\":\"notify\",\"title\":" + SwoopInfo.quote(title == null ? "" : title)
				+ ",\"text\":" + SwoopInfo.quote(text == null ? "" : text)
				+ ",\"seconds\":" + seconds + "}").getBytes(UTF_8);
	}

	/** Add or replace a waypoint. {@code name}, {@code color} ("#RRGGBB") and {@code world} may be null. */
	public static byte[] waypointAdd(String id, String name, double x, double y, double z, String color, String world) {
		StringBuilder json = new StringBuilder("{\"v\":1,\"type\":\"waypoint.add\",\"id\":")
				.append(SwoopInfo.quote(id == null ? "" : id));
		if (name != null && !name.isEmpty()) {
			json.append(",\"name\":").append(SwoopInfo.quote(name));
		}
		json.append(",\"x\":").append(number(x)).append(",\"y\":").append(number(y)).append(",\"z\":").append(number(z));
		if (color != null && color.matches("#[0-9a-fA-F]{6}")) {
			json.append(",\"color\":").append(SwoopInfo.quote(color.toUpperCase()));
		}
		if (world != null && !world.isEmpty()) {
			json.append(",\"world\":").append(SwoopInfo.quote(world));
		}
		return json.append('}').toString().getBytes(UTF_8);
	}

	/** Remove one waypoint by id. */
	public static byte[] waypointRemove(String id) {
		return ("{\"v\":1,\"type\":\"waypoint.remove\",\"id\":" + SwoopInfo.quote(id == null ? "" : id) + "}").getBytes(UTF_8);
	}

	/** Remove all of this server's waypoints. */
	public static byte[] waypointClear() {
		return "{\"v\":1,\"type\":\"waypoint.clear\"}".getBytes(UTF_8);
	}

	private static String number(double d) {
		return d == Math.rint(d) && Math.abs(d) < 1e15 ? Long.toString((long) d) : Double.toString(d);
	}

	/** Whether a client message is Swoop's hello (sent right after joining). */
	public static boolean isHello(byte[] message) {
		String s = new String(message, UTF_8);
		return s.contains("\"type\":\"hello\"");
	}
}
