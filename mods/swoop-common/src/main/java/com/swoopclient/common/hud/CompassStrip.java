package com.swoopclient.common.hud;

/** Where the marks of the compass strip go: half the horizon, with what you face in the middle. */
public final class CompassStrip {
	public static final int WIDTH = 130;
	/** One mark every 15 degrees. */
	public static final int MARKS = 24;
	private static final float SHOWN = 180;
	/** Minecraft's yaw 0 is south, 90 west. */
	private static final String[] NAMES = {"S", "SW", "W", "NW", "N", "NE", "E", "SE"};

	private CompassStrip() {
	}

	/** {@code degrees} as -180 (included) to 180. */
	public static float wrap(float degrees) {
		float d = degrees % 360;
		return d >= 180 ? d - 360 : d < -180 ? d + 360 : d;
	}

	/** The mark's centre, 0 to {@link #WIDTH}, or NaN when it's behind you. */
	public static float x(int mark, float yaw) {
		float off = wrap(mark * 15f - yaw);
		return Math.abs(off) > SHOWN / 2 ? Float.NaN : WIDTH / 2f + off / SHOWN * WIDTH;
	}

	/** The mark's letters, or null for a plain tick. */
	public static String name(int mark) {
		return mark % 3 == 0 ? NAMES[mark / 3] : null;
	}
}
