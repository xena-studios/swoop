package com.swoopclient.mc.hud;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;

/** The HUD's shared style, which every element follows unless it has its own. */
public final class HudStyleModule extends Module {
	public final StyleSettings settings;

	HudStyleModule() {
		super("hudstyle", "HUD style", Category.HUD, true);
		describe("The look of every HUD element you haven't customised.");
		alwaysOn();
		settings = new StyleSettings(this, false);
	}
}
