package com.swoopclient.common.profiles;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.swoopclient.common.SwoopConfig;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.UiTheme;
import com.swoopclient.common.settings.Setting;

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
import java.util.List;
import java.util.Map;

/**
 * The player's profiles, kept in one file shared by every instance (the launcher passes its
 * path; standalone it lives in the game's config folder):
 * <pre>{ "version": 1, "active": "pvp", "default": "pvp", "profiles": [ {...} ] }</pre>
 * Changes are written back atomically. Another instance may have written the file in the
 * meantime, so callers {@link #reload()} before showing or changing profiles.
 */
public final class ProfileStore {
	private static final Charset UTF_8 = Charset.forName("UTF-8");
	private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
	/** swoop.json section names a profile carries besides modules. */
	public static final String MENUS_SECTION = "menus";

	private final File file;
	private final List<Profile> profiles = new ArrayList<Profile>();
	private String active;
	/**
	 * While a server's suggested profile is in use ({@link #applyTemporarily}): the player's own
	 * active profile id ("" for none), which is what {@link #save()} writes. Null otherwise.
	 */
	private String savedActive;
	private String defaultId;

	public ProfileStore(File file) {
		this.file = file;
	}

	public File file() {
		return file;
	}

	public List<Profile> all() {
		return Collections.unmodifiableList(profiles);
	}

	public Profile get(String id) {
		if (id == null) {
			return null;
		}
		for (Profile p : profiles) {
			if (p.id.equals(id)) {
				return p;
			}
		}
		return null;
	}

	/** The profile in use, or null when the instance's own settings are in use. */
	public Profile active() {
		return get(active);
	}

	public Profile defaultProfile() {
		return get(defaultId);
	}

	public void setDefault(String id) {
		defaultId = get(id) == null ? null : id;
	}

	// ------------------------------------------------------------ editing

	/** A new profile holding the current settings. */
	public Profile create(String name, Modules modules, SwoopConfig config) {
		Profile p = new Profile(uniqueId(Profile.slug(name)), uniqueName(name.trim().isEmpty() ? "Profile" : name.trim()));
		capture(p, modules, config);
		profiles.add(p);
		return p;
	}

	public Profile duplicate(String id) {
		Profile from = get(id);
		if (from == null) {
			return null;
		}
		JsonObject o = from.toJson();
		Profile p = Profile.fromJson(o);
		p.name = uniqueName(from.name + " copy");
		p.id = uniqueId(Profile.slug(p.name));
		p.servers.clear(); // a copy shouldn't take over the original's servers
		p.singleplayer = false;
		profiles.add(profiles.indexOf(from) + 1, p);
		return p;
	}

	public boolean rename(String id, String name) {
		Profile p = get(id);
		if (p == null || name == null || name.trim().isEmpty()) {
			return false;
		}
		String n = name.trim();
		for (Profile other : profiles) {
			if (other != p && other.name.equalsIgnoreCase(n)) {
				return false;
			}
		}
		p.name = n;
		return true;
	}

	public boolean delete(String id) {
		Profile p = get(id);
		if (p == null) {
			return false;
		}
		profiles.remove(p);
		if (id.equals(active)) {
			active = null;
		}
		if (id.equals(savedActive)) {
			savedActive = "";
		}
		if (id.equals(defaultId)) {
			defaultId = null;
		}
		return true;
	}

	/** Server patterns, one per entry; blanks dropped, normalized, duplicates removed. */
	public void setServers(String id, List<String> patterns) {
		Profile p = get(id);
		if (p == null) {
			return;
		}
		p.servers.clear();
		for (String s : patterns) {
			String n = ProfileRules.normalize(s);
			if (!n.isEmpty() && !p.servers.contains(n)) {
				p.servers.add(n);
			}
		}
	}

	/** Only one profile is used in singleplayer: turning it on here turns it off elsewhere. */
	public void setSingleplayer(String id, boolean on) {
		for (Profile p : profiles) {
			p.singleplayer = on && p.id.equals(id);
		}
	}

	/** One profile as a small JSON file to share. */
	public String export(String id) {
		Profile p = get(id);
		if (p == null) {
			return null;
		}
		JsonObject o = p.toJson();
		o.addProperty("swoopProfile", 1);
		o.remove("servers"); // someone else's servers aren't yours
		o.remove("singleplayer");
		return GSON.toJson(o);
	}

	/** Add a shared profile; its name and id get a suffix if they're taken. Null if unreadable. */
	public Profile importJson(String json) {
		try {
			// Pasted from someone else: bounded like a server payload (a profile is a few KB).
			JsonElement e = com.swoopclient.common.SafeJson.parse(json, 1024 * 1024);
			if (e == null || !e.isJsonObject()) {
				return null;
			}
			Profile p = Profile.fromJson(e.getAsJsonObject());
			if (p == null) {
				return null;
			}
			p.servers.clear();
			p.singleplayer = false;
			p.name = uniqueName(p.name);
			p.id = uniqueId(Profile.slug(p.name));
			profiles.add(p);
			return p;
		} catch (RuntimeException ex) {
			return null;
		}
	}

	// ------------------------------------------------------------ settings

	/**
	 * Store the current settings into {@code p}: every registered module's values, the theme and
	 * the menu layout. Values for modules this game doesn't have stay in the profile.
	 */
	public void capture(Profile p, Modules modules, SwoopConfig config) {
		for (Module m : modules.all()) {
			JsonObject entry = new JsonObject();
			entry.addProperty("enabled", m.isUserEnabled());
			if (!m.settings().isEmpty()) {
				JsonObject settings = new JsonObject();
				for (Setting<?> s : m.settings()) {
					settings.add(s.key(), s.toJson());
				}
				entry.add("settings", settings);
			}
			p.modules.remove(m.id());
			p.modules.add(m.id(), entry);
		}
		p.theme = config.theme().id();
		JsonObject menus = config.section(MENUS_SECTION);
		p.menus = menus == null ? null : Profile.copy(menus);
	}

	/** Store the current settings into the active profile, if there is one. */
	public void captureActive(Modules modules, SwoopConfig config) {
		Profile p = active();
		if (p != null) {
			capture(p, modules, config);
		}
	}

	/**
	 * Use {@code p}: its values go onto the registered modules (modules it doesn't mention keep
	 * theirs), and its theme and menu layout onto the config. Null switches back to the
	 * instance's own settings without changing anything.
	 */
	public void apply(Profile p, Modules modules, SwoopConfig config) {
		active = p == null ? null : p.id;
		savedActive = null; // the player's choice (or a switch back): saved as it is
		if (p == null) {
			return;
		}
		for (Map.Entry<String, JsonElement> e : p.modules.entrySet()) {
			Module m = modules.get(e.getKey());
			if (m == null || !e.getValue().isJsonObject()) {
				continue;
			}
			JsonObject entry = e.getValue().getAsJsonObject();
			JsonElement enabled = entry.get("enabled");
			if (enabled != null && enabled.isJsonPrimitive() && enabled.getAsJsonPrimitive().isBoolean()) {
				m.setUserEnabled(enabled.getAsBoolean());
			}
			JsonElement settings = entry.get("settings");
			if (settings != null && settings.isJsonObject()) {
				for (Setting<?> s : m.settings()) {
					JsonElement v = settings.getAsJsonObject().get(s.key());
					if (v == null) {
						v = s.legacyValue(settings.getAsJsonObject()); // a profile saved before this setting
					}
					if (v != null) {
						try {
							s.fromJson(v);
						} catch (RuntimeException ignored) {
							// A bad value keeps the current one.
						}
					}
				}
			}
		}
		if (p.theme != null) {
			config.setTheme(UiTheme.parse(p.theme));
		}
		if (p.menus != null) {
			config.putSection(MENUS_SECTION, Profile.copy(p.menus));
		}
	}

	/**
	 * Use {@code p} for now without making it the saved choice: {@link #save()} keeps writing
	 * the profile that was active before, so a server's suggestion never outlives the session
	 * (even if the game is closed while connected). Ends with the next {@link #apply} or
	 * {@link #endTemporary()}.
	 */
	public void applyTemporarily(Profile p, Modules modules, SwoopConfig config) {
		String saved = savedActive != null ? savedActive : active == null ? "" : active;
		apply(p, modules, config);
		savedActive = saved;
	}

	/** Whether the active profile is only in use for now ({@link #applyTemporarily}). */
	public boolean temporary() {
		return savedActive != null;
	}

	/** Make the active profile the saved choice again (it's the one the player had anyway). */
	public void endTemporary() {
		savedActive = null;
	}

	// ------------------------------------------------------------ file

	/** Read the file again; a missing or broken file means no profiles. */
	public void reload() {
		String temporaryActive = savedActive != null ? active : null;
		profiles.clear();
		active = null;
		defaultId = null;
		if (!file.isFile()) {
			savedActive = null;
			return;
		}
		Reader in = null;
		try {
			in = new InputStreamReader(new FileInputStream(file), UTF_8);
			JsonElement e = new JsonParser().parse(in);
			if (!e.isJsonObject()) {
				return;
			}
			JsonObject root = e.getAsJsonObject();
			JsonElement list = root.get("profiles");
			if (list != null && list.isJsonArray()) {
				for (JsonElement pe : list.getAsJsonArray()) {
					if (pe.isJsonObject()) {
						Profile p = Profile.fromJson(pe.getAsJsonObject());
						if (p != null && get(p.id) == null) {
							profiles.add(p);
						}
					}
				}
			}
			active = get(string(root, "active")) == null ? null : string(root, "active");
			defaultId = get(string(root, "default")) == null ? null : string(root, "default");
			if (temporaryActive != null && get(temporaryActive) != null) {
				// Still on the suggested profile; the file has the player's own choice.
				savedActive = active == null ? "" : active;
				active = temporaryActive;
			} else {
				savedActive = null;
			}
		} catch (Exception ex) {
			// A broken file must never stop the game; profiles just aren't there.
			profiles.clear();
		} finally {
			if (in != null) {
				try {
					in.close();
				} catch (IOException ignored) {
				}
			}
		}
	}

	public void save() throws IOException {
		JsonObject root = new JsonObject();
		root.addProperty("version", 1);
		String saved = savedActive != null ? (savedActive.isEmpty() ? null : savedActive) : active;
		if (saved != null) {
			root.addProperty("active", saved);
		}
		if (defaultId != null) {
			root.addProperty("default", defaultId);
		}
		JsonArray list = new JsonArray();
		for (Profile p : profiles) {
			list.add(p.toJson());
		}
		root.add("profiles", list);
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

	// ------------------------------------------------------------ helpers

	private String uniqueId(String base) {
		String id = base;
		for (int i = 2; get(id) != null; i++) {
			id = base + "-" + i;
		}
		return id;
	}

	private String uniqueName(String base) {
		String name = base;
		for (int i = 2; nameTaken(name); i++) {
			name = base + " " + i;
		}
		return name;
	}

	private boolean nameTaken(String name) {
		for (Profile p : profiles) {
			if (p.name.equalsIgnoreCase(name)) {
				return true;
			}
		}
		return false;
	}

	private static String string(JsonObject o, String key) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() ? e.getAsString() : null;
	}
}
