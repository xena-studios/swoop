package com.swoopclient.mc.menus;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.common.menus.MenuLayout;
import com.swoopclient.common.menus.MenuLayouts;
import com.swoopclient.common.menus.MenuPreset;
import com.swoopclient.common.menus.MenuScreen;
import com.swoopclient.common.settings.EnumSetting;

/**
 * Menu layouts: which preset each menu uses (Swoop settings, "Menus"), and what the player
 * changed on top of it (saved as {@code menus} in swoop.json, edited in {@link MenuEditorScreen}).
 */
public final class Menus {
	public static Module MODULE;
	public static EnumSetting TITLE;
	public static EnumSetting PAUSE;
	/** Swoop settings: tabs down the left ("side") or along the top ("top"). */
	public static EnumSetting SETTINGS_TABS;
	/** Swoop settings: modules as a list ("list") or as cards ("grid"). */
	public static EnumSetting SETTINGS_VIEW;

	private static MenuLayouts layouts;

	private Menus() {
	}

	public static void register(Modules modules) {
		MODULE = modules.register(new Module("menus", "Menus", Category.MENUS, true)
				.describe("How the title screen, pause menu and this panel are laid out.")
				.notServerBlockable()
				.alwaysOn());
		TITLE = MODULE.add(new EnumSetting("title", "Title screen", MenuPreset.CENTRED.id(), MenuPreset.ids(), MenuPreset.labels())
				.alias("swoop", MenuPreset.CENTRED.id()));
		PAUSE = MODULE.add(new EnumSetting("pause", "Pause menu", MenuPreset.CLASSIC.id(), MenuPreset.ids(), MenuPreset.labels())
				.alias("swoop", MenuPreset.CENTRED.id()));
		SETTINGS_TABS = MODULE.add(new EnumSetting("settingsTabs", "Settings tabs", "side",
				new String[] {"side", "top"}, new String[] {"Left", "Top"}));
		SETTINGS_VIEW = MODULE.add(new EnumSetting("settingsView", "Settings modules", "grid",
				new String[] {"list", "grid"}, new String[] {"List", "Cards"}));
	}

	public static MenuPreset preset(MenuScreen screen) {
		EnumSetting s = screen == MenuScreen.TITLE ? TITLE : PAUSE;
		return s == null ? MenuPreset.CENTRED : MenuPreset.parse(s.get());
	}

	public static void setPreset(MenuScreen screen, MenuPreset preset) {
		(screen == MenuScreen.TITLE ? TITLE : PAUSE).set(preset.id());
		SwoopCore.saveConfig();
	}

	public static boolean settingsTabsOnTop() {
		return SETTINGS_TABS != null && SETTINGS_TABS.is("top");
	}

	public static boolean settingsAsCards() {
		return SETTINGS_VIEW != null && SETTINGS_VIEW.is("grid");
	}

	public static synchronized MenuLayouts layouts() {
		if (layouts == null) {
			layouts = MenuLayouts.fromJson(SwoopCore.config().section("menus"));
		}
		return layouts;
	}

	/** The player's layout for a menu under its current preset. */
	public static MenuLayout layout(MenuScreen screen) {
		return layouts().get(screen, preset(screen));
	}

	public static void save() {
		SwoopCore.config().putSection("menus", layouts().toJson());
		SwoopCore.saveConfig();
	}

	/** Opens the menu layout editor for {@code screen}. */
	public static void openEditor(net.minecraft.client.gui.screens.Screen parent, MenuScreen screen) {
		com.swoopclient.mc.platform.Mc.setScreen(new MenuEditorScreen(parent, screen));
	}
}
