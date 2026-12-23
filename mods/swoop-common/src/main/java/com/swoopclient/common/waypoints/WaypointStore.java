package com.swoopclient.common.waypoints;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Every waypoint, by {@link Scope}. The player's and death waypoints are saved to a JSON file;
 * server waypoints are kept apart, in memory, for the current connection only:
 * <pre>{
 *   "scopes": {
 *     "server:play.example.net/0": [
 *       { "id": "…", "kind": "user", "name": "Base", "x": 10, "y": 64, "z": -3,
 *         "color": "#F5A524", "visible": true }
 *     ]
 *   }
 * }</pre>
 * Only uses Gson APIs present in Gson 2.2.4, which Minecraft 1.8.9 ships.
 */
public final class WaypointStore {
	private static final Charset UTF_8 = Charset.forName("UTF-8");
	private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();

	private final File file;
	private final Map<String, List<Waypoint>> saved = new LinkedHashMap<String, List<Waypoint>>();
	/** Server waypoints for the current connection: id -> (waypoint, dimension or null for all). */
	private final Map<String, ServerWaypoint> server = new LinkedHashMap<String, ServerWaypoint>();

	private static final class ServerWaypoint {
		final Waypoint waypoint;
		final Integer dimension;

		ServerWaypoint(Waypoint waypoint, Integer dimension) {
			this.waypoint = waypoint;
			this.dimension = dimension;
		}
	}

	public WaypointStore(File file) {
		this.file = file;
	}

	public File file() {
		return file;
	}

	// ---------- reading ----------

	/** Every waypoint for a scope: saved ones first, then the server's for that dimension. */
	public List<Waypoint> list(String scope) {
		List<Waypoint> out = new ArrayList<Waypoint>(savedList(scope));
		int dim = Scope.dimension(scope);
		for (ServerWaypoint s : server.values()) {
			if (s.dimension == null || s.dimension == dim) {
				out.add(s.waypoint);
			}
		}
		return Collections.unmodifiableList(out);
	}

	/**
	 * Adds what {@link #list} would return to {@code out}, without copying or wrapping: for
	 * drawing every frame. {@code out} is the caller's own list.
	 */
	public void collect(String scope, List<Waypoint> out) {
		List<Waypoint> l = saved.get(scope);
		if (l != null) {
			for (int i = 0; i < l.size(); i++) {
				out.add(l.get(i));
			}
		}
		if (server.isEmpty()) {
			return;
		}
		int dim = Scope.dimension(scope);
		for (ServerWaypoint s : server.values()) {
			if (s.dimension == null || s.dimension == dim) {
				out.add(s.waypoint);
			}
		}
	}

	public Waypoint get(String scope, String id) {
		for (Waypoint w : list(scope)) {
			if (w.id().equals(id)) {
				return w;
			}
		}
		return null;
	}

	/** How many saved waypoints a scope has (for naming the next one "Waypoint N"). */
	public int savedCount(String scope) {
		return savedList(scope).size();
	}

	private List<Waypoint> savedList(String scope) {
		List<Waypoint> l = saved.get(scope);
		return l == null ? Collections.<Waypoint>emptyList() : l;
	}

	// ---------- the player's waypoints ----------

	/** A new player waypoint with a fresh id (not added yet). */
	public static Waypoint create(String name, int x, int y, int z, int color) {
		return new Waypoint(UUID.randomUUID().toString(), Waypoint.Kind.USER, name, x, y, z, color);
	}

	/** Add (or replace, by id) a saved waypoint. Server waypoints go through {@link #putServer}. */
	public void put(String scope, Waypoint w) {
		if (w.kind() == Waypoint.Kind.SERVER) {
			throw new IllegalArgumentException("server waypoints aren't saved; use putServer");
		}
		List<Waypoint> l = saved.get(scope);
		if (l == null) {
			l = new ArrayList<Waypoint>();
			saved.put(scope, l);
		}
		for (int i = 0; i < l.size(); i++) {
			if (l.get(i).id().equals(w.id())) {
				l.set(i, w);
				return;
			}
		}
		l.add(w);
	}

	/** Remove a saved waypoint. Returns false if there was none with that id. */
	public boolean remove(String scope, String id) {
		List<Waypoint> l = saved.get(scope);
		if (l == null) {
			return false;
		}
		for (int i = 0; i < l.size(); i++) {
			if (l.get(i).id().equals(id)) {
				l.remove(i);
				if (l.isEmpty()) {
					saved.remove(scope);
				}
				return true;
			}
		}
		return false;
	}

	/** Record a death: replaces the scope's previous death waypoint. */
	public Waypoint setDeath(String scope, int x, int y, int z) {
		List<Waypoint> l = saved.get(scope);
		if (l != null) {
			for (int i = l.size() - 1; i >= 0; i--) {
				if (l.get(i).kind() == Waypoint.Kind.DEATH) {
					l.remove(i);
				}
			}
		}
		Waypoint death = new Waypoint(UUID.randomUUID().toString(), Waypoint.Kind.DEATH, "Death", x, y, z, WaypointColors.DEATH);
		put(scope, death);
		return death;
	}

	// ---------- server waypoints (Swoop server API) ----------

	/**
	 * Add or replace a server waypoint for this connection.
	 *
	 * @param dimension the dimension it's in, or null for every dimension
	 */
	public Waypoint putServer(String id, String name, int x, int y, int z, int rgb, Integer dimension) {
		Waypoint w = new Waypoint(id, Waypoint.Kind.SERVER, name, x, y, z, rgb);
		server.put(id, new ServerWaypoint(w, dimension));
		return w;
	}

	public boolean removeServer(String id) {
		return server.remove(id) != null;
	}

	/** On disconnect: server waypoints never outlive their connection. */
	public void clearServer() {
		server.clear();
	}

	public boolean hasServerWaypoints() {
		return !server.isEmpty();
	}

	// ---------- the file ----------

	/** Read the file. A missing or broken file leaves the store empty (never stops the game). */
	public void load() {
		saved.clear();
		if (!file.isFile()) {
			return;
		}
		Reader in = null;
		try {
			in = new InputStreamReader(new FileInputStream(file), UTF_8);
			JsonElement root = new JsonParser().parse(in);
			if (!root.isJsonObject()) {
				return;
			}
			JsonElement scopes = root.getAsJsonObject().get("scopes");
			if (scopes == null || !scopes.isJsonObject()) {
				return;
			}
			for (Map.Entry<String, JsonElement> e : scopes.getAsJsonObject().entrySet()) {
				if (!e.getValue().isJsonArray()) {
					continue;
				}
				for (JsonElement item : e.getValue().getAsJsonArray()) {
					Waypoint w = read(item);
					if (w != null) {
						put(e.getKey(), w);
					}
				}
			}
		} catch (Exception e) {
			// Corrupt file: start empty rather than crash.
		} finally {
			if (in != null) {
				try {
					in.close();
				} catch (IOException ignored) {
				}
			}
		}
	}

	/** Write saved waypoints atomically (temp file + rename). */
	public void save() throws IOException {
		JsonObject scopes = new JsonObject();
		for (Map.Entry<String, List<Waypoint>> e : saved.entrySet()) {
			JsonArray arr = new JsonArray();
			for (Waypoint w : e.getValue()) {
				arr.add(write(w));
			}
			scopes.add(e.getKey(), arr);
		}
		JsonObject root = new JsonObject();
		root.add("scopes", scopes);

		File dir = file.getAbsoluteFile().getParentFile();
		if (dir != null && !dir.isDirectory() && !dir.mkdirs()) {
			throw new IOException("could not create " + dir);
		}
		File tmp = new File(file.getPath() + ".tmp");
		Writer out = new OutputStreamWriter(new FileOutputStream(tmp), UTF_8);
		try {
			out.write(GSON.toJson(root));
		} finally {
			out.close();
		}
		com.swoopclient.common.AtomicFiles.replace(tmp, file);
	}

	private static JsonObject write(Waypoint w) {
		JsonObject o = new JsonObject();
		o.addProperty("id", w.id());
		o.addProperty("kind", w.kind() == Waypoint.Kind.DEATH ? "death" : "user");
		o.addProperty("name", w.name());
		o.addProperty("x", w.x());
		o.addProperty("y", w.y());
		o.addProperty("z", w.z());
		o.addProperty("color", String.format("#%06X", w.color()));
		o.addProperty("visible", w.visible());
		return o;
	}

	private static Waypoint read(JsonElement e) {
		if (!e.isJsonObject()) {
			return null;
		}
		JsonObject o = e.getAsJsonObject();
		String id = str(o, "id");
		Integer x = num(o, "x");
		Integer y = num(o, "y");
		Integer z = num(o, "z");
		if (id == null || id.isEmpty() || x == null || y == null || z == null) {
			return null;
		}
		Waypoint.Kind kind = "death".equals(str(o, "kind")) ? Waypoint.Kind.DEATH : Waypoint.Kind.USER;
		int color = parseColor(str(o, "color"), WaypointColors.PALETTE[0]);
		Waypoint w = new Waypoint(id, kind, str(o, "name"), x, y, z, color);
		JsonElement visible = o.get("visible");
		if (visible != null && visible.isJsonPrimitive() && visible.getAsJsonPrimitive().isBoolean()) {
			w.setVisible(visible.getAsBoolean());
		}
		return w;
	}

	private static String str(JsonObject o, String key) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() ? e.getAsString() : null;
	}

	private static Integer num(JsonObject o, String key) {
		JsonElement e = o.get(key);
		if (e == null || !e.isJsonPrimitive() || !e.getAsJsonPrimitive().isNumber()) {
			return null;
		}
		return e.getAsInt();
	}

	static int parseColor(String s, int fallback) {
		if (s == null) {
			return fallback;
		}
		String h = s.trim();
		if (h.startsWith("#")) {
			h = h.substring(1);
		}
		if (h.length() != 6) {
			return fallback;
		}
		try {
			return Integer.parseInt(h, 16);
		} catch (NumberFormatException e) {
			return fallback;
		}
	}
}
