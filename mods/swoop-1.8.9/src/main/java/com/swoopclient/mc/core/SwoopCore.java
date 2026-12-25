package com.swoopclient.mc.core;

import com.swoopclient.common.SwoopConfig;
import com.swoopclient.common.Modules;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.WindowBranding;
import com.swoopclient.mc.safety.Session;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
import org.lwjgl.input.Keyboard;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * Swoop Core (mod id {@code swoop_core}): the part of Swoop that's safe in any modpack.
 * Config and the module registry, the settings screen (Right Shift), the Server API with its
 * notices and blocked states, the crash-safety session file, the window title/icon, and the
 * player's Swoop identity: Swoop cosmetics and the Wardrobe's offline skin. No HUD, menus,
 * title screen, tweaks or Better F3: those are the full Swoop mod ({@code swoop}), which
 * registers its modules and hooks here. Core also has the performance modules ({@code mc.perf}).
 * Same design as the modern mod (docs/mod-modern.md).
 */
public final class SwoopCore {
	public static final Logger LOGGER = LogManager.getLogger("Swoop");

	/** Every Swoop module, from Core and (when installed) the full mod. One swoop.json for both. */
	public static final Modules MODULES = new Modules();
	static {
		com.swoopclient.mc.gui.Interface.register(MODULES);
		Integrations.register(MODULES);
		// Swoop cosmetics are the player's Swoop identity, so Core carries them (and the
		// Wardrobe's offline skin).
		com.swoopclient.mc.cosmetics.Cosmetics.register(MODULES);
		// Other Swoop players' badges and friend toasts (docs/core-social.md).
		com.swoopclient.mc.social.Social.register(MODULES);
	}

	/** Opens Swoop settings. Listed under "Swoop" in Controls, so it can be rebound. */
	public static final KeyBinding OPEN_SETTINGS = new KeyBinding("Open Swoop settings", Keyboard.KEY_RSHIFT, "Swoop");

	/** Something the full mod runs with the game. */
	public interface Tick {
		void tick(MinecraftClient client);
	}

	private static final List<KeyBinding> KEYS = new ArrayList<KeyBinding>();
	private static final List<Tick> TICKS = new ArrayList<Tick>();
	private static Features features;
	private static SwoopConfig config;
	static {
		KEYS.add(OPEN_SETTINGS);
		KEYS.add(com.swoopclient.mc.social.Social.ACCEPT_INVITE);
		KEYS.add(com.swoopclient.mc.social.Social.OPEN_FRIENDS);
		KEYS.add(com.swoopclient.mc.cosmetics.Emoting.KEY);
	}

	/** Called once by the loader's entry point (core.fabric or core.forge). */
	public static void init() {
		config();
		registerPerformance();
		Session.start(MODULES);
		com.swoopclient.mc.social.Social.start();
		LOGGER.info("Swoop Core loaded (config {})", config.file());
	}

	/** The performance modules ({@code mc.perf}, docs/perf.md), in the Cores of the versions that have them. */
	private static void registerPerformance() {
		try {
			Class.forName("com.swoopclient.mc.perf.Perf").getMethod("register", Modules.class).invoke(null, MODULES);
		} catch (ClassNotFoundException e) {
			// Another mod does the job on this version (Sodium, Embeddium, Angelica).
		} catch (ReflectiveOperationException e) {
			LOGGER.warn("Could not start Swoop's performance modules", e);
		}
	}

	// ------------------------------------------------------------ for the full mod

	/** Adds a key to the game's list. Call from an entrypoint, before options load. */
	public static synchronized void addKey(KeyBinding key) {
		// Null while the key's class is still initialising (1.7.10 makes its options, which load
		// the full mod's key classes, before the entry points run): the caller adds it again later.
		if (key != null && !KEYS.contains(key)) {
			KEYS.add(key);
		}
	}

	public static synchronized void onTick(Tick tick) {
		TICKS.add(tick);
	}

	/** The full mod's screens and settings, for the parts of Core that link into them. */
	public static void setFeatures(Features f) {
		features = f;
	}

	/** The full mod's screens, or null with Swoop Core on its own. */
	public static Features features() {
		return features;
	}

	// ------------------------------------------------------------ config

	/** Swoop's settings, loaded on first use: game startup hooks can run before any entrypoint. */
	public static synchronized SwoopConfig config() {
		if (config == null) {
			File file = new File(Platform.configDir(), "swoop.json");
			config = new SwoopConfig(file);
			config.load(MODULES); // modules registered later still get their saved settings
			writeConfig(); // writes defaults on first run, keeps the file in step with new modules
		}
		return config;
	}

	/** Save swoop.json, and keep the active profile (if any) in step with what changed. */
	public static void saveConfig() {
		writeConfig();
		Profiles.settingsSaved();
	}

	/** Save swoop.json only. */
	static void writeConfig() {
		try {
			config().save(MODULES); // keeps entries for modules not installed (Core alone)
		} catch (IOException e) {
			LOGGER.warn("Could not save Swoop config", e);
		}
	}

	/**
	 * Right Shift. In a world with the full mod: edit mode (the HUD editable in place, with the
	 * Mods/Profiles/Settings bar). Otherwise (menus, or Swoop Core alone): the settings panel.
	 */
	public static void openMenu(MinecraftClient client) {
		if (client.currentScreen instanceof SwoopSettingsScreen) {
			return;
		}
		Features f = features;
		if (f != null && client.world != null && client.currentScreen == null) {
			f.openHudEditor(null);
		} else if (client.currentScreen == null || client.currentScreen.shouldPauseGame() || client.world == null) {
			client.setScreen(new SwoopSettingsScreen(client.currentScreen));
		}
	}

	// ------------------------------------------------------------ hooks (mixins)

	public static synchronized KeyBinding[] keys() {
		return KEYS.toArray(new KeyBinding[0]);
	}

	private static boolean titled;

	/** Every client tick. */
	public static void tick(MinecraftClient client) {
		if (!titled) {
			titled = true;
			Integrations.applyOnce(MODULES); // every mod has loaded by the first tick
			WindowBranding.setTitle(); // the game sets its own title while starting; ours goes on after
		}
		Session.refresh(); // modules registered after the last write (see Session)
		while (OPEN_SETTINGS.wasPressed()) {
			openMenu(client);
		}
		com.swoopclient.mc.gui.Blur.tick(client);
		com.swoopclient.mc.cosmetics.Cosmetics.tick(client);
		com.swoopclient.mc.social.Social.tick(client);
		com.swoopclient.mc.cosmetics.Emoting.tick(client);
		//? if >=1.8 {
		if (BuildFlags.DEV) com.swoopclient.mc.core.dev.CoreDevShots.tick(client);
		//?}
		if (BuildFlags.DEV) com.swoopclient.mc.core.dev.SocialDevShots.tick(client);
		Tick[] ticks;
		synchronized (SwoopCore.class) {
			ticks = TICKS.toArray(new Tick[0]);
		}
		for (Tick t : ticks) {
			t.tick(client);
		}
	}
}
