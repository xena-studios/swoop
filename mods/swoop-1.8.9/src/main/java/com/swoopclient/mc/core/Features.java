package com.swoopclient.mc.core;

import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.Screen;

/**
 * What the full Swoop mod adds to Core's screens: the HUD and menu editors, menu presets,
 * the Swoop title screen and the Swoop resource pack. Null in {@link SwoopCore#features()}
 * when Swoop Core runs on its own, and Core leaves those parts out.
 */
public interface Features {
	void openHudEditor(Screen parent);

	/** True for the HUD editor (settings opened from it aren't a pause screen). */
	boolean isHudEditor(Screen screen);

	void openMenuEditor(Screen parent, MenuScreen screen);

	MenuPreset preset(MenuScreen screen);

	void setPreset(MenuScreen screen, MenuPreset preset);

	void drawMenuThumb(MenuScreen screen, MenuPreset preset, int x, int y, int w, int h, boolean selected, float hover);

	boolean settingsTabsOnTop();

	boolean settingsAsCards();

	/** The title screen for the Swoop theme. */
	Screen swoopTitleScreen();

	boolean isSwoopTitleScreen(Screen screen);

	/** Switching to Classic: whether to offer turning the Swoop pack off, and doing it. */
	boolean shouldOfferPackDisable(MinecraftClient client);

	void disablePack(MinecraftClient client);
}
