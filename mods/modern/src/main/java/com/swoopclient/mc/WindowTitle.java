package com.swoopclient.mc;

import com.swoopclient.common.Brand;
import com.swoopclient.mc.platform.Mc;

/**
 * The game window's title. The Swoop launcher passes the instance's name
 * ({@code -Dswoop.instanceName}); without it (Prism, Modrinth App, CurseForge) the title is
 * "Minecraft &lt;version&gt; · Swoop".
 */
public final class WindowTitle {
	private WindowTitle() {
	}

	public static String text() {
		String instance = System.getProperty("swoop.instanceName", "").trim();
		String base = instance.isEmpty() ? "Minecraft " + Mc.gameVersion() : instance;
		return base + " · " + Brand.NAME;
	}
}
