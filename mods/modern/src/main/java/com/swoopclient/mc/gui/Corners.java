package com.swoopclient.mc.gui;

import com.swoopclient.mc.platform.DynamicTextures;

import java.util.HashMap;
import java.util.Map;

/**
 * Anti-aliased discs for {@link Draw#round}: one texture per corner radius in screen pixels, a
 * disc exactly {@code 2r} pixels across, so each corner lands texel for texel on the screen.
 * Made from plain pixel arithmetic (no java.awt) the first time a radius is used.
 */
final class Corners {
	private static final Map<Integer, String> TEXTURES = new HashMap<Integer, String>();

	private Corners() {
	}

	/** The texture path for radius {@code r} (screen pixels). */
	static String texture(int r) {
		String path = TEXTURES.get(r);
		if (path == null) {
			int n = 2 * r;
			int[] argb = new int[n * n];
			int s = 4;
			for (int y = 0; y < n; y++) {
				for (int x = 0; x < n; x++) {
					int hits = 0;
					for (int sy = 0; sy < s; sy++) {
						for (int sx = 0; sx < s; sx++) {
							double dx = x + (sx + 0.5) / s - r;
							double dy = y + (sy + 0.5) / s - r;
							if (dx * dx + dy * dy <= (double) r * r) {
								hits++;
							}
						}
					}
					argb[y * n + x] = Math.round(255f * hits / (s * s)) << 24 | 0xFFFFFF;
				}
			}
			path = DynamicTextures.upload("corner-" + r, argb, n, n, false);
			TEXTURES.put(r, path);
		}
		return path;
	}
}
