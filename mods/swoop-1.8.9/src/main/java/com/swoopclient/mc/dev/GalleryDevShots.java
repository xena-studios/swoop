package com.swoopclient.mc.dev;

import com.swoopclient.common.UiTheme;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;

import java.util.ArrayList;
import java.util.List;

/**
 * Development only: compiled out of release builds, and off unless SWOOP_GALLERY is set. From
 * the title screen, at GUI scale 2 and then 3, saves screenshots/gallery-*.png of the {@link
 * GalleryScreen} in each interface style, Preferences, the Mods grid and the title screen in the
 * Swoop and Pixel styles, and vanilla's Options and Video Settings as Swoop paints them. Then
 * it puts the style and GUI scale back and quits. No OS input.
 */
public final class GalleryDevShots {
	public static final boolean ENABLED = System.getenv("SWOOP_GALLERY") != null;

	private static final List<Object[]> STEPS = new ArrayList<Object[]>();
	private static int at = -1;
	private static int wait;
	private static int guiScale;

	private GalleryDevShots() {
	}

	public static void tick(final MinecraftClient client) {
		if (!ENABLED) {
			return;
		}
		client.options.pauseOnLostFocus = false;
		if (at < 0) {
			if (!(client.currentScreen instanceof TitleScreen || client.currentScreen instanceof SwoopTitleScreen) || ++wait < 60) {
				return;
			}
			guiScale = client.options.guiScale;
			plan(client);
			at = 0;
			wait = 0;
		}
		if (at >= STEPS.size()) {
			return;
		}
		Object[] step = STEPS.get(at);
		if (wait == 0) {
			((Runnable) step[1]).run();
		}
		// Long enough for entrances and the screen transition to finish.
		if (++wait < 40) {
			return;
		}
		if (step[0] != null) {
			Shots.save(client, "gallery-" + step[0] + ".png");
			SwoopMod.LOGGER.info("[gallery] saved {}", step[0]);
		}
		wait = 0;
		at++;
		if (at == STEPS.size()) {
			Theme.set(UiTheme.SWOOP);
			client.options.guiScale = guiScale;
			client.options.save();
			client.scheduleStop();
		}
	}

	private static void step(String shot, Runnable r) {
		STEPS.add(new Object[] {shot, r});
	}

	private static void open(final MinecraftClient client, final UiTheme style, final Screen screen) {
		Theme.set(style);
		client.setScreen(screen);
	}

	private static void plan(final MinecraftClient client) {
		for (final int scale : new int[] {2, 3}) {
			final String gui = "gui" + scale;
			step(null, new Runnable() {
				@Override
				public void run() {
					client.options.guiScale = scale;
					client.setScreen(null);
				}
			});
			for (final UiTheme style : UiTheme.values()) {
				step(style.id() + "-" + gui, new Runnable() {
					@Override
					public void run() {
						open(client, style, new GalleryScreen());
					}
				});
			}
			for (final UiTheme style : new UiTheme[] {UiTheme.SWOOP, UiTheme.PIXEL}) {
				step("preferences-" + style.id() + "-" + gui, new Runnable() {
					@Override
					public void run() {
						open(client, style, new SwoopSettingsScreen(null, SwoopSettingsScreen.Section.PREFERENCES));
					}
				});
				step("mods-" + style.id() + "-" + gui, new Runnable() {
					@Override
					public void run() {
						open(client, style, new SwoopSettingsScreen(null, SwoopSettingsScreen.Section.MODS));
					}
				});
				step("title-" + style.id() + "-" + gui, new Runnable() {
					@Override
					public void run() {
						Theme.set(style); // first: the title screen is made for the current style
					client.setScreen(Theme.titleScreen());
					}
				});
			}
			step("options-swoop-" + gui, new Runnable() {
				@Override
				public void run() {
					open(client, UiTheme.SWOOP, new net.minecraft.client.gui.screen.SettingsScreen(Theme.titleScreen(), client.options));
				}
			});
			//? if >=1.8 <1.9 {
			step("video-pixel-" + gui, new Runnable() {
				@Override
				public void run() {
					open(client, UiTheme.PIXEL, new net.minecraft.client.gui.screen.VideoOptionsScreen(Theme.titleScreen(), client.options));
				}
			});
			//?}
		}
	}
}
