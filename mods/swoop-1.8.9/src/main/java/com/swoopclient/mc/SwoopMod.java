package com.swoopclient.mc;

import com.swoopclient.common.SwoopConfig;
import com.swoopclient.common.Modules;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.BuildFlags;
import com.swoopclient.mc.core.Features;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.menus.MenuEditorScreen;
import com.swoopclient.mc.menus.MenuThumbs;
import com.swoopclient.mc.menus.Menus;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.option.KeyBinding;
import org.apache.logging.log4j.Logger;

/**
 * The full Swoop mod (mod id {@code swoop}): HUD and its editor, menu layouts and the title
 * screen, PvP and visual tweaks, waypoints, Better F3, 3D skin layers and the Swoop resource
 * pack. Built on Swoop Core ({@code swoop_core}), which owns config, settings, the Server API,
 * Swoop cosmetics, and the performance modules with the renderer (com.swoopclient.mc.perf).
 */
public final class SwoopMod {
	/** Core's logger and module registry: one for both mods. */
	public static final Logger LOGGER = SwoopCore.LOGGER;
	public static final Modules MODULES = SwoopCore.MODULES;
	public static final KeyBinding OPEN_SETTINGS = SwoopCore.OPEN_SETTINGS;

	static {
		// Forge's title menu has a "Mods" button; Swoop's keeps it (menus.MenuLayout).
		com.swoopclient.common.menus.MenuLayout.modListButton = "forge".equals(com.swoopclient.mc.core.Platform.loader());
		Hud.init();
		com.swoopclient.mc.tweaks.Tweaks.register(MODULES);
		Hud.add(new com.swoopclient.mc.tweaks.SprintStatusModule()); // its status comes from Toggle Sprint
		com.swoopclient.mc.waypoints.Waypoints.register(MODULES);
		Menus.register(MODULES);
		com.swoopclient.mc.debug.BetterF3.register(MODULES);
		// 3D skin layers hook the player and skull models (on 1.7.10, its biped model's hat).
		com.swoopclient.mc.skins.Skins3D.register(MODULES);
		SwoopCore.addKey(Hud.EDIT_KEY);
		SwoopCore.addKey(Hud.STOPWATCH_KEY);
		SwoopCore.addKey(com.swoopclient.mc.tweaks.Tweaks.ZOOM_KEY);
		SwoopCore.setFeatures(new FullFeatures());
	}

	/**
	 * Loads this class first, so the classes it sets up (the HUD, waypoints, Better F3) load in
	 * the order they expect. For hooks that can run before the entry points: 1.7.10 makes its
	 * options, which add Swoop's keys, before them.
	 */
	public static void load() {
	}

	/** Called once by the loader's entry point (fabric or forge), after Swoop Core's. */
	public static void init() {
		SwoopCore.addKey(Hud.STOPWATCH_KEY);
		SwoopCore.addKey(Hud.EDIT_KEY); // again: null above if Hud was loading then
		SwoopCore.addKey(com.swoopclient.mc.tweaks.Tweaks.ZOOM_KEY);
		BuiltinPack.install(com.swoopclient.mc.core.Platform.gameDir());
		com.swoopclient.mc.safety.Session.start(MODULES); // again, now with the full mod's modules
		SwoopCore.onTick(new SwoopCore.Tick() {
			@Override
			public void tick(MinecraftClient client) {
				SwoopMod.tick(client);
			}
		});
		LOGGER.info("Swoop loaded ({} modules)", MODULES.all().size());
	}

	public static SwoopConfig config() {
		return SwoopCore.config();
	}

	public static void saveConfig() {
		SwoopCore.saveConfig();
	}

	/** Every client tick, after Core's. */
	static void tick(MinecraftClient client) {
		Hud.tick(client);
		com.swoopclient.mc.debug.BetterF3.tick(client);
		if (BuildFlags.DEV) {
			com.swoopclient.mc.dev.DevHooks.tick(client);
			com.swoopclient.mc.dev.GalleryDevShots.tick(client);
			com.swoopclient.mc.dev.SkinsDevShots.tick(client);
			com.swoopclient.mc.dev.LocalSkinDevShots.tick(client);
			com.swoopclient.mc.dev.CosmeticsDevShots.tick(client);
			com.swoopclient.mc.dev.ServerApiDevCheck.tick(client);
			com.swoopclient.mc.dev.SafetyDevCrash.tick();
		}
	}

	private static final class FullFeatures implements Features {
		@Override
		public void openHudEditor(Screen parent) {
			MinecraftClient.getInstance().setScreen(new HudEditorScreen(parent));
		}

		@Override
		public boolean isHudEditor(Screen screen) {
			return screen instanceof HudEditorScreen;
		}

		@Override
		public void openMenuEditor(Screen parent, MenuScreen screen) {
			MinecraftClient.getInstance().setScreen(new MenuEditorScreen(parent, screen));
		}

		@Override
		public MenuPreset preset(MenuScreen screen) {
			return Menus.preset(screen);
		}

		@Override
		public void setPreset(MenuScreen screen, MenuPreset preset) {
			Menus.setPreset(screen, preset);
		}

		@Override
		public void drawMenuThumb(MenuScreen screen, MenuPreset preset, int x, int y, int w, int h, boolean selected, float hover) {
			MenuThumbs.draw(screen, preset, x, y, w, h, selected, hover);
		}

		@Override
		public boolean settingsTabsOnTop() {
			return Menus.settingsTabsOnTop();
		}

		@Override
		public boolean settingsAsCards() {
			return Menus.settingsAsCards();
		}

		@Override
		public Screen swoopTitleScreen() {
			return new SwoopTitleScreen();
		}

		@Override
		public boolean isSwoopTitleScreen(Screen screen) {
			return screen instanceof SwoopTitleScreen;
		}

		@Override
		public boolean shouldOfferPackDisable(MinecraftClient client) {
			return SwoopPack.shouldOfferDisable(client);
		}

		@Override
		public void disablePack(MinecraftClient client) {
			SwoopPack.disable(client);
		}
	}
}
