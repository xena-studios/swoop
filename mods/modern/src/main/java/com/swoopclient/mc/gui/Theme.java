package com.swoopclient.mc.gui;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.common.UiTheme;

/**
 * The one place that decides how Swoop's UI is drawn. Everything else asks here, so switching
 * between the styles (Swoop, Pixel, Minecraft) never needs changes elsewhere.
 */
public final class Theme {
	private Theme() {
	}

	public static UiTheme current() {
		return SwoopCore.config().theme();
	}

	/** Swoop's own screens (the Swoop or Pixel style), rather than Minecraft's. */
	public static boolean swoop() {
		return current().ownScreens();
	}

	/** The Swoop style: the launcher's typefaces and smooth panels (Pixel keeps the chunky look). */
	public static boolean smooth() {
		return current() == UiTheme.SWOOP;
	}

	public static void set(UiTheme theme) {
		SwoopCore.config().setTheme(theme);
		SwoopCore.saveConfig();
	}
}
