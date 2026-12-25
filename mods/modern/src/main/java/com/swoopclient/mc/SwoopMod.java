package com.swoopclient.mc;

import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.core.Features;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.menus.MenuThumbs;
import com.swoopclient.mc.menus.Menus;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.gui.screens.Screen;

/**
 * The full Swoop mod (mod id {@code swoop}): HUD and its editor, menu layouts, the Swoop
 * resource pack, tweaks, waypoints, Better F3 and 3D skin layers. Built on Swoop Core
 * ({@code swoop_core}), which owns config, settings, the Server API and cosmetics. See docs/mod-modern.md.
 */
public final class SwoopMod {
	private SwoopMod() {
	}

	/** From the loader's entrypoint (src/loader/<loader>), after Swoop Core's. */
	public static void init() {
		Menus.register(SwoopCore.MODULES);
		Hud.init();
		com.swoopclient.mc.tweaks.Tweaks.register(SwoopCore.MODULES);
		com.swoopclient.mc.waypoints.Waypoints.register(SwoopCore.MODULES);
		com.swoopclient.mc.debug.BetterF3.register(SwoopCore.MODULES);
		com.swoopclient.mc.skins.Skins3D.register(SwoopCore.MODULES);
		Hud.add(new com.swoopclient.mc.tweaks.SprintStatusModule()); // its status comes from Toggle Sprint
		SwoopCore.addKey(Hud.EDIT_KEY);
		SwoopCore.addKey(Hud.STOPWATCH_KEY);
		SwoopCore.onOptionsReady(SwoopPack::applyFirstRun);
		SwoopCore.onTick(SwoopPack::tick);
		SwoopCore.onTick(Hud::tick);
		SwoopCore.onTick(com.swoopclient.mc.tweaks.Tweaks::tick);
		SwoopCore.onTick(com.swoopclient.mc.waypoints.Waypoints::tick);
		//? if <1.16 {
		/*// 1.14, 1.15 and 1.15.1 name the window once, when it opens (no updateTitle to hook): name it on the first tick.
		SwoopCore.onTick(new SwoopCore.Tick() {
			private boolean done;

			@Override
			public void tick(net.minecraft.client.Minecraft client) {
				if (!done && Mc.window() != null) {
					done = true;
					org.lwjgl.glfw.GLFW.glfwSetWindowTitle(Mc.window().getWindow(), WindowTitle.text());
				}
			}
		});
		*///?}
		if (com.swoopclient.mc.core.BuildFlags.DEV) {
			SwoopCore.onTick(com.swoopclient.mc.dev.DevShots::tick);
			SwoopCore.onTick(com.swoopclient.mc.dev.HudPixelCheck::tick);
		}
		SwoopCore.setFeatures(new FullFeatures());
		SwoopCore.LOG.info("Swoop loaded ({} modules)", SwoopCore.MODULES.all().size());
	}

	private static final class FullFeatures implements Features {
		@Override
		public void openHudEditor(Screen parent) {
			Mc.setScreen(new HudEditorScreen(parent));
		}

		@Override
		public boolean isHudEditor(Screen screen) {
			return screen instanceof HudEditorScreen;
		}

		@Override
		public void openMenuEditor(Screen parent, MenuScreen screen) {
			Menus.openEditor(parent, screen);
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
	}
}
