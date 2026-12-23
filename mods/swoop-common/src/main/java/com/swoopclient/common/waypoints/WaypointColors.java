package com.swoopclient.common.waypoints;

/** The colours offered for waypoints (RGB), warm white first. Chosen to read on any sky. */
public final class WaypointColors {
	private WaypointColors() {
	}

	public static final int[] PALETTE = {
			0xF3EFE7, // warm white
			0xFB718C, // rose
			0x6BD88A, // green
			0x5CB8FF, // sky
			0xB98CFF, // violet
			0xFFE066, // yellow
			0x4FE0D0, // teal
			0xF5A524, // gold
	};

	/** Used for the automatic death waypoint. */
	public static final int DEATH = 0xFF5A5A;

	/** The palette colour after {@code rgb} (the first if {@code rgb} isn't in the palette). */
	public static int next(int rgb) {
		int c = rgb & 0xFFFFFF;
		for (int i = 0; i < PALETTE.length; i++) {
			if (PALETTE[i] == c) {
				return PALETTE[(i + 1) % PALETTE.length];
			}
		}
		return PALETTE[0];
	}

	/** A palette colour for the n-th waypoint, so new ones don't all look the same. */
	public static int forIndex(int n) {
		return PALETTE[Math.abs(n) % PALETTE.length];
	}
}
