package com.swoopclient.mc.core.loader;

import com.terraformersmc.modmenu.api.ConfigScreenFactory;
import com.terraformersmc.modmenu.api.ModMenuApi;
import com.swoopclient.mc.gui.SwoopSettingsScreen;

/**
 * Mod Menu's "Config" button opens Swoop settings. Fabric only loads this class when Mod Menu
 * asks for it, so Swoop doesn't need Mod Menu installed.
 */
public final class ModMenuEntry implements ModMenuApi {
	@Override
	public ConfigScreenFactory<?> getModConfigScreenFactory() {
		return SwoopSettingsScreen::new;
	}
}
