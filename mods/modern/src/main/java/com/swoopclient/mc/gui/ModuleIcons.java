package com.swoopclient.mc.gui;

import com.swoopclient.common.Brand;
import com.swoopclient.common.Module;
import com.swoopclient.mc.core.SwoopCore;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Each module's 16×16 pixel icon, from the atlas the 1.8.9 mod uses too
 * (mods/swoop-1.8.9/tools/module_icons.py: module_icons.png, 8 columns, and module_icons.txt,
 * the ids in cell order). Drawn as runs of pixels like {@link PixelArt}, so Swoop Core needs no
 * texture registration on any loader. Modules without an icon get their initial on a tile.
 */
public final class ModuleIcons {
	private static final int COLS = 8;
	private static final int CELL = 16;
	/** Per module id: runs of x, y, length, argb within its 16×16 cell. */
	private static Map<String, int[]> icons;

	private ModuleIcons() {
	}

	/** Draw {@code m}'s icon at {@code size} GUI pixels (a multiple of 16 stays crisp); {@code tint} multiplies it. */
	public static void draw(Module m, int x, int y, int size, int tint) {
		int[] runs = icons().get(m.id());
		if (runs != null) {
			float s = size / (float) CELL;
			Draw.push();
			Draw.translate(x, y);
			Draw.scale(s, s);
			for (int i = 0; i < runs.length; i += 4) {
				Draw.rect(runs[i], runs[i + 1], runs[i + 2], 1, tinted(runs[i + 3], tint));
			}
			Draw.pop();
			return;
		}
		Draw.rounded(x + size / 8, y + size / 8, size * 3 / 4, size * 3 / 4, tinted(Brand.MUTED, tint));
		String t = m.name().isEmpty() ? "?" : m.name().substring(0, 1).toUpperCase(Locale.ROOT);
		UiText.text(t, x + (size - UiText.width(t, UiText.Face.STRONG)) / 2f, y + (size - 8) / 2f + 1, tinted(Brand.ACCENT, tint), UiText.Face.STRONG);
	}

	private static int tinted(int argb, int tint) {
		if (tint == 0xFFFFFFFF) {
			return argb;
		}
		int a = (argb >>> 24) * (tint >>> 24) / 255;
		int r = (argb >> 16 & 255) * (tint >> 16 & 255) / 255;
		int g = (argb >> 8 & 255) * (tint >> 8 & 255) / 255;
		int b = (argb & 255) * (tint & 255) / 255;
		return a << 24 | r << 16 | g << 8 | b;
	}

	private static synchronized Map<String, int[]> icons() {
		if (icons != null) {
			return icons;
		}
		icons = new HashMap<String, int[]>();
		List<String> ids = new ArrayList<String>();
		try (InputStream in = ModuleIcons.class.getResourceAsStream("/assets/swoop/textures/gui/module_icons.txt")) {
			if (in == null) {
				return icons;
			}
			BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
			String line;
			while ((line = r.readLine()) != null) {
				if (!line.trim().isEmpty()) {
					ids.add(line.trim());
				}
			}
		} catch (Exception e) {
			SwoopCore.LOG.warn("Swoop: no module icons", e);
			return icons;
		}
		try (InputStream in = ModuleIcons.class.getResourceAsStream("/assets/swoop/textures/gui/module_icons.png")) {
			BufferedImage img = in == null ? null : ImageIO.read(in);
			if (img == null) {
				return icons;
			}
			for (int i = 0; i < ids.size(); i++) {
				int ox = (i % COLS) * CELL;
				int oy = (i / COLS) * CELL;
				if (ox + CELL > img.getWidth() || oy + CELL > img.getHeight()) {
					break;
				}
				List<Integer> out = new ArrayList<Integer>();
				for (int y = 0; y < CELL; y++) {
					int x = 0;
					while (x < CELL) {
						int c = img.getRGB(ox + x, oy + y);
						int start = x;
						while (x < CELL && img.getRGB(ox + x, oy + y) == c) {
							x++;
						}
						if ((c >>> 24) != 0) {
							out.add(start);
							out.add(y);
							out.add(x - start);
							out.add(c);
						}
					}
				}
				int[] runs = new int[out.size()];
				for (int k = 0; k < runs.length; k++) {
					runs[k] = out.get(k);
				}
				icons.put(ids.get(i), runs);
			}
		} catch (Exception e) {
			SwoopCore.LOG.warn("Swoop: could not read module icons", e);
		}
		return icons;
	}
}
