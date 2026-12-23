package com.swoopclient.mc.core.loader;

import com.swoopclient.mc.gui.SwoopSettingsScreen;
import io.github.prospector.modmenu.api.ModMenuApi;
import net.minecraft.client.gui.screens.Screen;

import java.util.function.Function;

/**
 * Mod Menu's "Config" button on 1.14 and 1.15, whose Mod Menu has the older API (a screen
 * function, and the mod id on 1.14). Built into Fabric nodes before 1.16 instead of ModMenuEntry.
 */
public final class LegacyModMenuEntry implements ModMenuApi {
	@Override
	public String getModId() {
		return "swoop_core";
	}

	@Override
	public Function<Screen, ? extends Screen> getConfigScreenFactory() {
		return SwoopSettingsScreen::new;
	}
}
