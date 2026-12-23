package com.swoopclient.common.waypoints;

/**
 * How waypoints look with distance: the beam fades out up close (so it never blocks the view of
 * what you're standing at) and dims far away; labels keep a constant size on screen.
 */
public final class WaypointFade {
	private WaypointFade() {
	}

	/** Beam opacity, 0–1, at {@code d} blocks. */
	public static float beamAlpha(double d) {
		float near = clamp((float) ((d - 3) / 9)); // 0 within 3 blocks, full from 12
		float far = 1 - 0.6f * clamp((float) ((d - 256) / 1024)); // down to 40% at 1280+
		return 0.55f * near * far;
	}

	/** Label opacity, 0–1: readable everywhere, softer far away. */
	public static float labelAlpha(double d) {
		return 1 - 0.35f * clamp((float) ((d - 128) / 896));
	}

	/**
	 * World-space scale for text at {@code d} blocks so it's the same size on screen as a
	 * name tag about 6 blocks away. Never smaller than a name tag up close.
	 */
	public static float labelScale(double d) {
		return (float) (0.0045 * Math.max(d, 6));
	}

	/**
	 * Waypoints further than {@code maxDistance} are drawn on the line to them at that
	 * distance (scaled), so the far clip plane never hides them. Returns the factor to apply
	 * to the offset from the camera (1 when within range).
	 */
	public static double clampFactor(double d, double maxDistance) {
		return d <= maxDistance || d <= 0 ? 1 : maxDistance / d;
	}

	/** "12m", "1.4km". */
	public static String distanceLabel(double d) {
		if (d < 1000) {
			return Math.round(d) + "m";
		}
		double km = Math.round(d / 100) / 10.0;
		return (km == Math.floor(km) ? String.valueOf((long) km) : String.valueOf(km)) + "km";
	}

	private static float clamp(float v) {
		return v < 0 ? 0 : v > 1 ? 1 : v;
	}
}
