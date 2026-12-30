package com.swoopclient.mc.gui;

import com.swoopclient.common.Brand;
import com.swoopclient.common.Module;
import net.minecraft.client.MinecraftClient;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Each module's 16×16 pixel icon, from one atlas drawn by tools/module_icons.py. Modules
 * without one (another mod's, a new one) get their initial on a small tile instead.
 */
public final class ModuleIcons {
	private static final int COLS = 8;
	private static Map<String, Integer> cells;

	private ModuleIcons() {
	}

	/** Draw {@code m}'s icon at {@code size} pixels (a multiple of 16 stays crisp). */
	public static void draw(Module m, int x, int y, int size, int tint) {
		Integer cell = cells().get(m.id());
		if (cell != null && Textures.MODULE_ICONS.bind()) {
			Draw.region(Textures.MODULE_ICONS, x, y, size, size, (cell % COLS) * 16, (cell / COLS) * 16, 16, 16, tint);
			return;
		}
		Draw.rounded(x + size / 8, y + size / 8, size * 3 / 4, size * 3 / 4, Brand.MUTED);
		String s = m.name().isEmpty() ? "?" : m.name().substring(0, 1).toUpperCase(Locale.ROOT);
		MinecraftClient c = MinecraftClient.getInstance();
		int tw = UiText.width(c.textRenderer, s, UiText.Face.STRONG);
		UiText.text(c.textRenderer, s, x + (size - tw) / 2f, y + (size - 8) / 2f + 1, Brand.ACCENT, UiText.Face.STRONG);
	}

	private static synchronized Map<String, Integer> cells() {
		if (cells == null) {
			cells = new HashMap<String, Integer>();
			InputStream in = ModuleIcons.class.getResourceAsStream("/assets/swoop/textures/gui/module_icons.txt");
			if (in != null) {
				try {
					BufferedReader r = new BufferedReader(new InputStreamReader(in, "UTF-8"));
					String line;
					int i = 0;
					while ((line = r.readLine()) != null) {
						if (!line.trim().isEmpty()) {
							cells.put(line.trim(), i++);
						}
					}
					r.close();
				} catch (Exception ignored) {
					// No icons: initials instead.
				}
			}
		}
		return cells;
	}
}
