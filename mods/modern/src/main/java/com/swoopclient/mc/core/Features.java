package com.swoopclient.mc.core;

import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import net.minecraft.client.gui.screens.Screen;

/**
 * What the full Swoop mod adds to the settings screen: the HUD editor, the menu layouts and
 * their editor. Null in {@link SwoopCore#features()} when Swoop Core runs on its own, and the
 * settings screen leaves those parts out.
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
}
