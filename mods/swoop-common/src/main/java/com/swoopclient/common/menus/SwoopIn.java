package com.swoopclient.common.menus;

/**
 * The title screen's entrance for the mark: the bird swoops in from the upper left, dips a
 * little under its place and rises into it, its beak following the way it flies. It always
 * comes from the left, because it faces right. The site's hero does the same (web/apps/site,
 * Bird.astro).
 */
public final class SwoopIn {
	/** How long the flight takes, in ms. */
	public static final int DURATION = 760;
	/** How far it flies across, in mark widths. */
	public static final float TRAVEL = 2.5f;
	/** The dive: at u (1 at the start, 0 at rest) the bird is u * (DIP - DROP * u) marks lower. */
	private static final float DIP = 1.34f;
	private static final float DROP = 2.24f;
	/** How much of the flight's slope the bird leans into. */
	private static final double LEAN = 0.6;

	private SwoopIn() {
	}

	/** Flight progress (0..1) {@code elapsedMs} in: fast at first, slowing down evenly. */
	public static float progress(float elapsedMs) {
		float t = clamp(elapsedMs / DURATION);
		return 1 - (1 - t) * (1 - t);
	}

	/** How far right of its place a mark {@code size} wide is at progress {@code p} (0..1). */
	public static float x(float p, int size) {
		return -(1 - clamp(p)) * TRAVEL * size;
	}

	/** How far below its place it is: above at the start, a little under it before it lands. */
	public static float y(float p, int size) {
		float u = 1 - clamp(p);
		return u * (DIP - DROP * u) * size;
	}

	/** How far the bird is turned (radians, clockwise on screen): nose down, then up, then level. */
	public static double angle(float p) {
		double u = 1 - clamp(p);
		double settle = Math.min(1, u / 0.35);
		settle = settle * settle * (3 - 2 * settle);
		return LEAN * settle * Math.atan2(2 * DROP * u - DIP, TRAVEL);
	}

	private static float clamp(float v) {
		return Math.max(0, Math.min(1, v));
	}
}
