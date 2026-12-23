package com.swoopclient.common;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Reader;
import java.io.Writer;
import java.nio.charset.Charset;
import java.util.Map;

import com.swoopclient.common.settings.Setting;

/**
 * Persists Swoop's settings to a JSON file:
 * <pre>{
 *   "ui": { "theme": "swoop", "classicOffered": false },
 *   "resourcePack": { "defaultApplied": true, "enabledBySwoop": true },
 *   "modules": { "fps": { "enabled": true, "settings": { "color": "#FFF5A524" } } }
 * }</pre>
 * Only uses Gson APIs present in Gson 2.2.4, which Minecraft 1.8.9 ships.
 */
public final class SwoopConfig {
	private static final Charset UTF_8 = Charset.forName("UTF-8");
	private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();

	private final File file;

	/** {@code ui.theme}: how menus are drawn. */
	private UiTheme theme = UiTheme.SWOOP;
	/** {@code ui.classicOffered}: whether the one-time "switch to Classic?" prompt was shown. */
	private boolean classicOffered;
	/** {@code resourcePack.defaultApplied}: the first-run "turn on the Swoop pack" step has run. */
	private boolean packDefaultApplied;
	/** {@code resourcePack.enabledBySwoop}: Swoop (not the player) turned the Swoop pack on. */
	private boolean packEnabledBySwoop;

	/**
	 * {@code modules} as last loaded. Modules registered after {@link #load} still get their saved
	 * settings, and entries for modules this build doesn't know are written back untouched.
	 */
	private JsonObject savedModules = new JsonObject();
	/**
	 * The whole file as last loaded, so top-level keys this class doesn't own (the launcher's
	 * {@code safety} record of modules it turned off after a crash) survive a save.
	 */
	private JsonObject savedRoot = new JsonObject();
	private boolean hooked;

	public SwoopConfig(File file) {
		this.file = file;
	}

	public File file() {
		return file;
	}

	public UiTheme theme() {
		return theme;
	}

	public void setTheme(UiTheme theme) {
		this.theme = theme == null ? UiTheme.SWOOP : theme;
	}

	public boolean classicOffered() {
		return classicOffered;
	}

	public void setClassicOffered(boolean offered) {
		this.classicOffered = offered;
	}

	public boolean packDefaultApplied() {
		return packDefaultApplied;
	}

	public void setPackDefaultApplied(boolean applied) {
		this.packDefaultApplied = applied;
	}

	public boolean packEnabledBySwoop() {
		return packEnabledBySwoop;
	}

	public void setPackEnabledBySwoop(boolean enabledBySwoop) {
		this.packEnabledBySwoop = enabledBySwoop;
	}

	/**
	 * A top-level object this class doesn't model itself (for example {@code menus}), as last
	 * loaded or set; null when there is none. Written back on every save.
	 */
	public JsonObject section(String key) {
		JsonElement e = savedRoot.get(key);
		return e != null && e.isJsonObject() ? e.getAsJsonObject() : null;
	}

	/** Replace a top-level object (see {@link #section}); it's written on the next save. */
	public void putSection(String key, JsonObject value) {
		savedRoot.remove(key);
		if (value != null) {
			savedRoot.add(key, value);
		}
	}

	/** Apply saved settings to the given modules. A missing or broken file is ignored. */
	public void load(Modules modules) {
		hook(modules);
		JsonObject root = read(file);
		if (root == null) {
			return;
		}
		savedRoot = root;

		JsonElement ui = root.get("ui");
		if (ui != null && ui.isJsonObject()) {
			JsonObject u = ui.getAsJsonObject();
			JsonElement t = u.get("theme");
			if (t != null && t.isJsonPrimitive()) {
				theme = UiTheme.parse(t.getAsString());
			}
			JsonElement offered = u.get("classicOffered");
			if (offered != null && offered.isJsonPrimitive() && offered.getAsJsonPrimitive().isBoolean()) {
				classicOffered = offered.getAsBoolean();
			}
		}

		JsonElement pack = root.get("resourcePack");
		if (pack != null && pack.isJsonObject()) {
			packDefaultApplied = bool(pack.getAsJsonObject(), "defaultApplied", packDefaultApplied);
			packEnabledBySwoop = bool(pack.getAsJsonObject(), "enabledBySwoop", packEnabledBySwoop);
		}

		JsonElement mods = root.get("modules");
		if (mods != null && mods.isJsonObject()) {
			savedModules = mods.getAsJsonObject();
		}
		for (Module module : modules.all()) {
			apply(module);
		}
	}

	/** A JSON file's object, or null: a missing or corrupt config must never stop the game from starting. */
	private static JsonObject read(File file) {
		if (!file.isFile()) {
			return null;
		}
		Reader in = null;
		try {
			in = new InputStreamReader(new java.io.FileInputStream(file), UTF_8);
			JsonElement parsed = new JsonParser().parse(in);
			return parsed.isJsonObject() ? parsed.getAsJsonObject() : null;
		} catch (Exception e) {
			return null;
		} finally {
			closeQuietly(in);
		}
	}

	/** Watch {@code modules} so ones registered later get their saved settings too. */
	private void hook(Modules modules) {
		if (!hooked) {
			hooked = true;
			modules.onRegister(new Modules.RegistrationHook() {
				@Override
				public void registered(Module module) {
					apply(module);
				}

				@Override
				public void settingAdded(Module module, Setting<?> setting) {
					applySetting(module, setting);
				}
			});
		}
	}

	private void apply(Module module) {
		JsonElement e = savedModules.get(module.id());
		if (e != null && e.isJsonObject()) {
			JsonObject saved = e.getAsJsonObject();
			JsonElement enabled = saved.get("enabled");
			if (enabled != null && enabled.isJsonPrimitive() && enabled.getAsJsonPrimitive().isBoolean()) {
				module.setUserEnabled(enabled.getAsBoolean());
			}
			for (Setting<?> s : module.settings()) {
				applySetting(module, s);
			}
		}
	}

	private void applySetting(Module module, Setting<?> s) {
		JsonElement e = savedModules.get(module.id());
		if (e == null || !e.isJsonObject()) {
			return;
		}
		JsonElement settings = e.getAsJsonObject().get("settings");
		if (settings == null || !settings.isJsonObject()) {
			return;
		}
		JsonElement v = settings.getAsJsonObject().get(s.key());
		if (v == null) {
			v = s.legacyValue(settings.getAsJsonObject()); // saved before this setting existed
		}
		if (v != null) {
			try {
				s.fromJson(v);
			} catch (RuntimeException ignored) {
				// A bad value keeps the default.
			}
		}
	}

	/** Write all modules' settings, atomically (temp file + rename). */
	public void save(Modules modules) throws IOException {
		JsonObject mods = new JsonObject();
		for (Map.Entry<String, JsonElement> e : savedModules.entrySet()) {
			Module known = modules.get(e.getKey());
			if (known == null) {
				mods.add(e.getKey(), e.getValue());
			}
		}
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
			mods.add(m.id(), entry);
		}
		JsonObject ui = new JsonObject();
		ui.addProperty("theme", theme.id());
		ui.addProperty("classicOffered", classicOffered);
		JsonObject root = new JsonObject();
		root.add("ui", ui);
		JsonObject pack = new JsonObject();
		pack.addProperty("defaultApplied", packDefaultApplied);
		pack.addProperty("enabledBySwoop", packEnabledBySwoop);
		root.add("resourcePack", pack);
		root.add("modules", mods);
		for (Map.Entry<String, JsonElement> e : savedRoot.entrySet()) {
			if (!root.has(e.getKey())) {
				root.add(e.getKey(), e.getValue());
			}
		}

		File dir = file.getAbsoluteFile().getParentFile();
		if (dir != null && !dir.isDirectory() && !dir.mkdirs()) {
			throw new IOException("could not create " + dir);
		}
		File tmp = new File(file.getPath() + ".tmp");
		Writer out = new OutputStreamWriter(new java.io.FileOutputStream(tmp), UTF_8);
		try {
			out.write(GSON.toJson(root));
		} finally {
			out.close();
		}
		AtomicFiles.replace(tmp, file);
	}

	private static boolean bool(JsonObject o, String key, boolean fallback) {
		JsonElement e = o.get(key);
		return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isBoolean() ? e.getAsBoolean() : fallback;
	}

	private static void closeQuietly(Reader r) {
		if (r != null) {
			try {
				r.close();
			} catch (IOException ignored) {
			}
		}
	}
}
