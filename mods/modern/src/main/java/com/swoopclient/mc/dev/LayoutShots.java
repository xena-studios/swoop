package com.swoopclient.mc.dev;

import com.swoopclient.common.UiTheme;
import com.swoopclient.common.menus.MenuGeometry;
import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.menus.MenuEditorScreen;
import com.swoopclient.mc.menus.Menus;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.PauseScreen;
import net.minecraft.client.gui.screens.TitleScreen;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=layouts[:host:port]}): the restyled title screen in
 * every preset, the layout editor (with a drag), the Classic theme, the loading overlay, then
 * (with a server) the pause menu in every preset. Driven from inside the game; DevShots logs each
 * "SWOOP-SHOT" for scripts/modern-shots.sh.
 */
final class LayoutShots {
	private static final MenuPreset[] ORDER = {MenuPreset.CENTRED, MenuPreset.SIDEBAR, MenuPreset.DOCK, MenuPreset.COMPACT, MenuPreset.CLASSIC};
	private int step;
	private int sub;
	private final String server;

	LayoutShots(String server) {
		this.server = server;
	}

	/** One tick; returns a shot name to take, "" to wait, or null when finished. */
	String tick(Minecraft client) {
		switch (step) {
			case 0: // the title screen in each preset
				if (sub < ORDER.length) {
					Theme.set(UiTheme.SWOOP);
					Menus.setPreset(MenuScreen.TITLE, ORDER[sub]);
					Mc.setScreen(new TitleScreen());
					return next("title-" + ORDER[sub++].id(), false);
				}
				Menus.setPreset(MenuScreen.TITLE, MenuPreset.CENTRED);
				step++;
				sub = 0;
				return "";
			case 1: // the editor, then a drag of Singleplayer
				if (sub == 0) {
					Mc.setScreen(new MenuEditorScreen(new TitleScreen(), MenuScreen.TITLE));
					return next("editor-title", true);
				}
				if (Mc.screen() instanceof MenuEditorScreen && sub == 1) {
					MenuEditorScreen e = (MenuEditorScreen) Mc.screen();
					MenuGeometry.Box b = e.debugBox("singleplayer");
					if (b != null) {
						int cx = b.x + b.w / 2;
						int cy = b.y + b.h / 2;
						e.debugPress(cx, cy);
						e.debugDrag(cx - 60, cy - 40);
						e.debugRelease(cx - 60, cy - 40);
						SwoopCore.LOG.info("SWOOP-LAYOUT dragged singleplayer from {} to {}", b, e.debugBox("singleplayer"));
					}
					sub++;
					return "editor-drag";
				}
				Mc.setScreen(new TitleScreen());
				step++;
				sub = 0;
				return "title-dragged";
			case 2: // put the layout back, then the Classic theme
				Menus.layouts().reset(MenuScreen.TITLE, MenuPreset.CENTRED);
				Menus.save();
				Theme.set(UiTheme.CLASSIC);
				Mc.setScreen(new TitleScreen());
				step++;
				return "title-classic-theme";
			case 3: // the loading overlay
				Theme.set(UiTheme.SWOOP);
				Mc.setScreen(new TitleScreen());
				//? if >=1.14 {
				client.reloadResourcePacks();
				//?}
				step++;
				sub = 0;
				return "";
			case 4:
				//? if <1.14 {
				/*if (step == 4) { // 1.13 reloads in place, with no overlay to capture
					step++;
					return "";
				}
				*///?}
				if (Mc.loading() && sub++ == 3) {
					return "!loading";
				}
				if (!Mc.loading() && sub > 3) {
					step++;
					sub = 0;
				}
				return "";
			case 5: // join the server, if any
				if (server == null) {
					return null;
				}
				Menus.setPreset(MenuScreen.PAUSE, MenuPreset.CLASSIC);
				Shortcuts.run(new TitleScreen(), new MenuItem("dev", MenuItem.Kind.JOIN_SERVER, server, "Dev", false, false, "server"));
				step++;
				return "";
			case 6:
				if (client.player == null) {
					return "";
				}
				if (sub++ < 80) {
					if (sub > 60 && Mc.screen() != null) {
						Mc.setScreen(null);
					}
					return "";
				}
				step++;
				sub = 0;
				return "";
			case 7: // the pause menu in each preset
				if (sub < ORDER.length) {
					MenuPreset p = ORDER[(sub + ORDER.length - 1) % ORDER.length]; // Classic first (the default)
					Menus.setPreset(MenuScreen.PAUSE, p);
					//? if >=1.15 {
					Mc.setScreen(new PauseScreen(true));
					//?} else {
					/*Mc.setScreen(pauseScreen()); // 1.13 and 1.14 have no flag argument; 1.14.1+ do
					*///?}
					sub++;
					return "pause-" + p.id();
				}
				Menus.setPreset(MenuScreen.PAUSE, MenuPreset.CLASSIC);
				Mc.setScreen(new MenuEditorScreen(null, MenuScreen.PAUSE));
				step++;
				return "editor-pause";
			default:
				Mc.setScreen(null);
				return null;
		}
	}

	private String next(String name, boolean advanceSub) {
		if (advanceSub) {
			sub++;
		}
		return name;
	}

	//? if <1.15 {
	/*private static net.minecraft.client.gui.screens.Screen pauseScreen() {
		try {
			return PauseScreen.class.getConstructor(boolean.class).newInstance(true);
		} catch (ReflectiveOperationException e) {
			try {
				return PauseScreen.class.getConstructor().newInstance();
			} catch (ReflectiveOperationException e2) {
				throw new IllegalStateException(e2);
			}
		}
	}
	*///?}
}
