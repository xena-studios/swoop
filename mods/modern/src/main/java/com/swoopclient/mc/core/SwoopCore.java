package com.swoopclient.mc.core;

import com.swoopclient.common.SwoopConfig;
import com.swoopclient.common.Modules;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.serverapi.Toasts;
import com.swoopclient.mc.core.loader.LoaderImpl;
import com.swoopclient.mc.platform.Keys;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
//? if >=1.19 || (>=1.17 && !forge) {
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
//?} else {
/*import org.apache.logging.log4j.LogManager;
import org.apache.logging.log4j.Logger;
*///?}

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * Swoop Core (mod id {@code swoop_core}): the part of Swoop that's safe in any modpack.
 * Config and the module registry, the settings screen (Right Shift, or Mod Menu's config
 * button), the Server API with its notices and blocked states, the "Other mods" hand-over,
 * and the player's Swoop identity: cosmetics and the Wardrobe's offline skin. No HUD, menus,
 * title screen, tweaks or gameplay changes: those are the full Swoop mod
 * ({@code swoop}), which registers its modules and hooks here. On the versions no
 * other mod covers, Core also has the performance modules ({@code mc.perf}, docs/perf.md).
 * See docs/mod-modern.md.
 */
public final class SwoopCore {
	//? if >=1.19 || (>=1.17 && !forge) {
	public static final Logger LOG = LoggerFactory.getLogger("Swoop");
	//?} else {
	/*public static final Logger LOG = LogManager.getLogger("Swoop"); // no slf4j before 1.17; on Forge before 1.19 (Forge 1.18 and 1.18.1 have none, and the 1.18.2 jar runs there)
	*///?}

	/** Every Swoop module, from Core and (when installed) the full mod. One swoop.json for both. */
	public static final Modules MODULES = new Modules();
	static {
		com.swoopclient.mc.gui.Interface.register(MODULES);
		Integrations.register(MODULES);
	}

	/** Opens Swoop settings. Listed under "Swoop" in Controls, so it can be rebound. */
	public static final KeyMapping OPEN_SETTINGS = Mc.key("Open Swoop settings", Keys.RSHIFT);

	/** Something the full mod (or a later add-on) runs with the game. */
	public interface Tick {
		void tick(Minecraft client);
	}

	/** Runs once the game's options exist (after every mod's entrypoint), before the first resource load. */
	public interface OptionsReady {
		void ready(Options options, File gameDir);
	}

	private static final List<KeyMapping> KEYS = new ArrayList<KeyMapping>();
	private static final List<Tick> TICKS = new ArrayList<Tick>();
	private static final List<OptionsReady> OPTIONS_READY = new ArrayList<OptionsReady>();
	private static Features features;
	private static Options readyOptions;
	private static File readyDir;
	private static boolean ticked;
	private static SwoopConfig config;
	static {
		KEYS.add(OPEN_SETTINGS);
	}

	private SwoopCore() {
	}

	/** From the loader's entrypoint (src/loader/<loader>). */
	public static void init() {
		warmUpImages();
		// The player's Swoop identity ships in Core: Swoop cosmetics and the Wardrobe's offline
		// skin (the cape and skin through LocalSkinMixin).
		com.swoopclient.mc.cosmetics.Cosmetics.register(MODULES); // only where BuildFlags.COSMETICS
		com.swoopclient.mc.social.Social.register(MODULES); // friends and badges (docs/core-social.md)
		if (BuildFlags.DEV) {
			onTick(com.swoopclient.mc.core.dev.CoreShots::tick); // the Core-alone walk (dev builds only)
			onTick(com.swoopclient.mc.core.dev.SocialShots::tick); // the two-player social walk
		}
		config();
		registerPerformance();
		LOG.info("Swoop Core loaded on {} (config {})", LoaderImpl.name(), config.file());
	}

	/**
	 * Java 8 (Minecraft 1.14 to 1.16) on macOS under Quilt Loader: AWT's native library, which
	 * ImageIO and BufferedImage need to read a PNG, hangs the game when it first loads in a frame,
	 * so it's loaded here, at startup. Under Fabric Loader the opposite holds (loading it here
	 * hangs, loading it in a frame doesn't), so there it's left alone. Both found by trial.
	 */
	private static void warmUpImages() {
		if (!System.getProperty("os.name", "").startsWith("Mac") || !System.getProperty("java.specification.version", "").startsWith("1.")
				|| !"Quilt".equals(LoaderImpl.name())) {
			return;
		}
		try {
			new java.awt.image.BufferedImage(1, 1, java.awt.image.BufferedImage.TYPE_INT_ARGB).getRGB(0, 0);
			javax.imageio.ImageIO.setUseCache(false);
		} catch (Throwable e) {
			LOG.warn("Swoop could not load AWT's image support", e);
		}
	}

	/** The performance modules ({@code mc.perf}, docs/perf.md), in the Cores of the versions that have them. */
	private static void registerPerformance() {
		try {
			Class.forName("com.swoopclient.mc.perf.Perf").getMethod("register", Modules.class).invoke(null, MODULES);
		} catch (ClassNotFoundException e) {
			// Another mod does the job on this version (Sodium, Embeddium, Angelica).
		} catch (ReflectiveOperationException e) {
			LOG.warn("Could not start Swoop's performance modules", e);
		}
	}

	// ------------------------------------------------------------ for the full mod

	/** Adds a key to the game's list (call from an entrypoint, before options load). */
	public static synchronized void addKey(KeyMapping key) {
		KEYS.add(key);
	}

	public static synchronized void onTick(Tick tick) {
		TICKS.add(tick);
	}

	/** Runs {@code hook} once options exist: now, if they already do (some loaders build them first). */
	public static void onOptionsReady(OptionsReady hook) {
		synchronized (SwoopCore.class) {
			if (readyOptions == null) {
				OPTIONS_READY.add(hook);
				return;
			}
		}
		hook.ready(readyOptions, readyDir);
	}

	/** The full mod's screens, for the settings screen's links into them. */
	public static void setFeatures(Features f) {
		features = f;
	}

	/** The full mod's screens, or null with Swoop Core on its own. */
	public static Features features() {
		return features;
	}

	// ------------------------------------------------------------ config

	/** Swoop's settings, loaded on first use (startup hooks can run before the entrypoint). */
	public static synchronized SwoopConfig config() {
		if (config == null) {
			File file = new File(LoaderImpl.configDir().toFile(), "swoop.json");
			config = new SwoopConfig(file);
			config.load(MODULES); // modules registered later still get their saved settings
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
			LOG.warn("Could not save Swoop config", e);
		}
	}

	/**
	 * Right Shift (docs/rshift-menu.md). In a world with the full mod and no screen open: edit
	 * mode (the HUD editable in place, with the Mods/Profiles/Settings bar). Otherwise (menus, a
	 * pause-type screen, or Swoop Core alone): the panel, over that screen.
	 */
	public static void openMenu(Minecraft client) {
		net.minecraft.client.gui.screens.Screen current = Mc.screen();
		if (current instanceof SwoopSettingsScreen) {
			return;
		}
		Features f = features;
		if (f != null && client.level != null && current == null) {
			f.openHudEditor(null);
		} else if (current == null || current.isPauseScreen() || client.level == null) {
			Mc.setScreen(new SwoopSettingsScreen(current));
		}
	}

	/**
	 * The menu key pressed while a screen is open (key bindings don't fire then). Swoop's own
	 * menus decide ({@link com.swoopclient.mc.gui.MenuKey}); over the title screen or the pause
	 * menu it opens the panel. Returns true if it was used.
	 */
	public static boolean menuKey() {
		net.minecraft.client.gui.screens.Screen s = Mc.screen();
		if (s instanceof com.swoopclient.mc.gui.MenuKey) {
			return ((com.swoopclient.mc.gui.MenuKey) s).onMenuKey();
		}
		if (s instanceof net.minecraft.client.gui.screens.TitleScreen || s instanceof net.minecraft.client.gui.screens.PauseScreen) {
			Mc.setScreen(new SwoopSettingsScreen(s));
			return true;
		}
		return false;
	}

	// ------------------------------------------------------------ hooks (mixins)

	public static synchronized KeyMapping[] keys() {
		return KEYS.toArray(new KeyMapping[0]);
	}

	/** From the Options constructor: every entrypoint has run, so every module is registered. */
	public static void optionsReady(Options options, File gameDir) {
		Integrations.apply(MODULES);
		writeConfig(); // writes defaults on first run, keeps the file in step with new modules
		List<OptionsReady> hooks;
		synchronized (SwoopCore.class) {
			readyOptions = options;
			readyDir = gameDir;
			hooks = new ArrayList<OptionsReady>(OPTIONS_READY);
			OPTIONS_READY.clear();
		}
		for (OptionsReady h : hooks) {
			h.ready(options, gameDir);
		}
		Session.start(MODULES, gameDir);
	}

	/** Every client tick. */
	public static void tick(Minecraft client) {
		if (!ticked) {
			ticked = true;
			Integrations.apply(MODULES); // again: on some loaders mods finish loading after options
		}
		Session.refresh(); // Forge and NeoForge register most modules after options (see Session)
		while (OPEN_SETTINGS.consumeClick()) {
			openMenu(client);
		}
		Toasts.tick();
		for (Tick t : TICKS) {
			t.tick(client);
		}
	}
}
