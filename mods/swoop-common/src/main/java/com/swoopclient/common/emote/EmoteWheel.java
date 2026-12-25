package com.swoopclient.common.emote;

/** The emote wheel's layout: eight places round the middle, the first at the top, clockwise. */
public final class EmoteWheel {
	private EmoteWheel() {
	}

	/** The middle of place {@code i}, from the wheel's middle. */
	public static float x(int i, float radius) {
		return (float) Math.sin(angle(i)) * radius;
	}

	public static float y(int i, float radius) {
		return (float) -Math.cos(angle(i)) * radius;
	}

	private static double angle(int i) {
		return Math.PI * 2 * i / Emote.values().length;
	}

	/** The place the mouse points at, from the wheel's middle; -1 near the middle. */
	public static int at(double dx, double dy, double deadZone) {
		if (dx * dx + dy * dy < deadZone * deadZone) {
			return -1;
		}
		int n = Emote.values().length;
		double turn = Math.atan2(dx, -dy) / (Math.PI * 2);
		return (int) Math.floor(turn * n + 0.5 + n) % n;
	}
}
