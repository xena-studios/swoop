package com.swoopclient.beacon;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The beacon's JSON config, shared by the proxy plugins (Velocity, BungeeCord) and the
 * Fabric server mod. The Paper plugin keeps its config.yml. Unknown keys are ignored and
 * bad values become warnings, so a typo never stops the server.
 *
 * <pre>
 * {
 *   "game": "", "loader": "",
 *   "pack": {"url": "", "sha1": ""},
 *   "modules": {"disabled": ["zoom"]},
 *   "waypoints": [{"id": "spawn", "name": "Spawn", "x": 0, "y": 64, "z": 0, "color": "#F5A524"}],
 *   "servers": {"pvp": {"modules": {"disabled": ["hitboxes"]}, "replace": false}}
 * }
 * </pre>
 *
 * {@code servers} is for proxies: extra (or, with {@code replace}, instead-of) disabled
 * modules for players on that backend server.
 */
public final class BeaconConfig {
	public final SwoopInfo info;
	public final List<String> disabled;
	public final List<Waypoint> waypoints;
	public final Map<String, ServerOverride> servers;
	/** Human-readable problems, empty if none. */
	public final String warnings;
	/** {@code profile}: a Swoop profile to suggest to players, or null. */
	public final String profile;

	public static final class ServerOverride {
		public final List<String> disabled;
		public final boolean replace;

		ServerOverride(List<String> disabled, boolean replace) {
			this.disabled = disabled;
			this.replace = replace;
		}
	}

	public static final class Waypoint {
		public final String id;
		public final String name;
		public final double x;
		public final double y;
		public final double z;
		public final String color;
		public final String world;

		Waypoint(String id, String name, double x, double y, double z, String color, String world) {
			this.id = id;
			this.name = name;
			this.x = x;
			this.y = y;
			this.z = z;
			this.color = color;
			this.world = world;
		}

		public byte[] message() {
			return ServerMessages.waypointAdd(id, name, x, y, z, color, world);
		}
	}

	private BeaconConfig(SwoopInfo info, List<String> disabled, List<Waypoint> waypoints,
			Map<String, ServerOverride> servers, String warnings, String profile) {
		this.profile = profile;
		this.info = info;
		this.disabled = disabled;
		this.waypoints = waypoints;
		this.servers = servers;
		this.warnings = warnings;
	}

	/** An empty config: advertise nothing but the version, disable nothing. */
	public static BeaconConfig empty() {
		return parse("{}");
	}

	/** Modules turned off for a player on {@code server} (null on a plain Minecraft server). */
	public List<String> disabledFor(String server) {
		ServerOverride o = server == null ? null : servers.get(server);
		if (o == null) {
			return disabled;
		}
		if (o.replace) {
			return o.disabled;
		}
		Set<String> merged = new LinkedHashSet<String>(disabled);
		merged.addAll(o.disabled);
		return Collections.unmodifiableList(new ArrayList<String>(merged));
	}

	public static BeaconConfig parse(String json) {
		StringBuilder warnings = new StringBuilder();
		JsonObject root;
		try {
			// The instance parse() runs on every Gson a server ships (1.16 has 2.8.0, no parseString).
			@SuppressWarnings("deprecation")
			JsonElement e = new JsonParser().parse(json);
			root = e.isJsonObject() ? e.getAsJsonObject() : new JsonObject();
			if (!e.isJsonObject()) {
				warnings.append("The config must be a JSON object; using defaults. ");
			}
		} catch (RuntimeException e) {
			warnings.append("The config isn't valid JSON (").append(e.getMessage()).append("); using defaults. ");
			root = new JsonObject();
		}

		JsonObject pack = object(root, "pack");
		SwoopInfo info = SwoopInfo.of(string(root, "game"), string(root, "loader"), string(pack, "url"), string(pack, "sha1"));
		if (!info.warnings.isEmpty()) {
			warnings.append(info.warnings).append(' ');
		}
		List<String> disabled = modules(object(root, "modules"), "", warnings);

		List<Waypoint> waypoints = new ArrayList<Waypoint>();
		JsonElement wps = root.get("waypoints");
		if (wps != null && wps.isJsonArray()) {
			for (JsonElement w : wps.getAsJsonArray()) {
				if (!w.isJsonObject()) {
					continue;
				}
				JsonObject o = w.getAsJsonObject();
				String id = string(o, "id");
				if (id.isEmpty() || !number(o, "x") || !number(o, "y") || !number(o, "z")) {
					warnings.append("A waypoint needs an id and numeric x, y and z; skipped one. ");
					continue;
				}
				waypoints.add(new Waypoint(id, string(o, "name"), o.get("x").getAsDouble(), o.get("y").getAsDouble(),
						o.get("z").getAsDouble(), string(o, "color"), string(o, "world")));
			}
		}

		Map<String, ServerOverride> servers = new LinkedHashMap<String, ServerOverride>();
		JsonObject s = object(root, "servers");
		for (Map.Entry<String, JsonElement> e : s.entrySet()) {
			if (!e.getValue().isJsonObject()) {
				continue;
			}
			JsonObject o = e.getValue().getAsJsonObject();
			boolean replace = o.has("replace") && o.get("replace").isJsonPrimitive() && o.get("replace").getAsBoolean();
			servers.put(e.getKey(), new ServerOverride(modules(object(o, "modules"), e.getKey() + ": ", warnings), replace));
		}

		String profile = null;
		JsonElement pe = root.get("profile");
		if (pe != null && pe.isJsonPrimitive() && !pe.getAsString().trim().isEmpty()) {
			profile = pe.getAsString().trim();
		}
		return new BeaconConfig(info, Collections.unmodifiableList(disabled), Collections.unmodifiableList(waypoints),
				Collections.unmodifiableMap(servers), warnings.toString().trim(), profile);
	}

	private static List<String> modules(JsonObject modules, String where, StringBuilder warnings) {
		List<String> out = new ArrayList<String>();
		JsonElement list = modules.get("disabled");
		if (list == null) {
			return out;
		}
		if (!list.isJsonArray()) {
			warnings.append(where).append("modules.disabled must be a list. ");
			return out;
		}
		JsonArray array = list.getAsJsonArray();
		for (JsonElement id : array) {
			String s = id.isJsonPrimitive() ? id.getAsString().trim() : "";
			if (ServerMessages.validModuleId(s)) {
				out.add(s);
			} else {
				warnings.append(where).append("ignored module id '").append(s).append("'. ");
			}
		}
		return out;
	}

	private static JsonObject object(JsonObject o, String key) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonObject() ? e.getAsJsonObject() : new JsonObject();
	}

	private static String string(JsonObject o, String key) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() ? e.getAsString() : "";
	}

	private static boolean number(JsonObject o, String key) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isNumber();
	}

	/** The config written on first start. */
	public static String defaultJson(boolean proxy) {
		return "{\n"
				+ "  \"_docs\": \"Tells Swoop Client what it needs to join, and which Swoop modules are off here. https://swoopclient.com/docs/server-api/\",\n"
				+ "  \"game\": \"\",\n"
				+ "  \"loader\": \"\",\n"
				+ "  \"pack\": {\"url\": \"\", \"sha1\": \"\"},\n"
				+ "  \"modules\": {\"disabled\": []},\n"
				+ "  \"waypoints\": []" + (proxy ? ",\n"
				+ "  \"servers\": {\n"
				+ "    \"_example\": {\"modules\": {\"disabled\": [\"hitboxes\"]}, \"replace\": false}\n"
				+ "  }\n" : "\n")
				+ "}\n";
	}
}
