package com.swoopclient.common.motion;

/**
 * Swoop's easing curves. Two strong cubic-béziers, sampled once into lookup tables so easing
 * a value every frame costs a table read and no allocation.
 * <ul>
 * <li>{@link #out}: (0.23, 1, 0.32, 1). Things entering, leaving, or responding to input.</li>
 * <li>{@link #inOut}: (0.77, 0, 0.175, 1). Things moving from one place on screen to another.</li>
 * </ul>
 * There is deliberately no ease-in: it starts slow, which delays the moment people are watching.
 */
public final class Ease {
	private static final int SAMPLES = 512;
	private static final float[] OUT = table(0.23f, 1f, 0.32f, 1f);
	private static final float[] IN_OUT = table(0.77f, 0f, 0.175f, 1f);

	private Ease() {
	}

	/** Strong ease-out. */
	public static float out(float t) {
		return sample(OUT, t);
	}

	/** Strong ease-in-out, for on-screen movement. */
	public static float inOut(float t) {
		return sample(IN_OUT, t);
	}

	/** Plain linear, for things like progress that should read as steady. */
	public static float linear(float t) {
		return clamp01(t);
	}

	/** {@code a} to {@code b} by {@code t}. */
	public static float lerp(float a, float b, float t) {
		return a + (b - a) * t;
	}

	/** Blend two ARGB colours channel by channel. */
	public static int lerpColor(int from, int to, float t) {
		if (t <= 0) {
			return from;
		}
		if (t >= 1) {
			return to;
		}
		int a = Math.round(lerp(from >>> 24, to >>> 24, t));
		int r = Math.round(lerp(from >> 16 & 255, to >> 16 & 255, t));
		int g = Math.round(lerp(from >> 8 & 255, to >> 8 & 255, t));
		int b = Math.round(lerp(from & 255, to & 255, t));
		return a << 24 | r << 16 | g << 8 | b;
	}

	public static float clamp01(float t) {
		return t < 0 ? 0 : t > 1 ? 1 : t;
	}

	private static float sample(float[] table, float t) {
		if (t <= 0) {
			return 0;
		}
		if (t >= 1) {
			return 1;
		}
		float f = t * SAMPLES;
		int i = (int) f;
		return table[i] + (table[i + 1] - table[i]) * (f - i);
	}

	/** y at evenly spaced x for the curve (0,0) (x1,y1) (x2,y2) (1,1). */
	private static float[] table(float x1, float y1, float x2, float y2) {
		float[] out = new float[SAMPLES + 1];
		for (int i = 0; i <= SAMPLES; i++) {
			float x = i / (float) SAMPLES;
			out[i] = bezier(solveT(x, x1, x2), y1, y2);
		}
		out[0] = 0;
		out[SAMPLES] = 1;
		return out;
	}

	private static float bezier(float t, float p1, float p2) {
		float u = 1 - t;
		return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
	}

	/** The curve parameter whose x is {@code x}, by bisection (the x curve is monotonic). */
	private static float solveT(float x, float x1, float x2) {
		float lo = 0;
		float hi = 1;
		for (int i = 0; i < 40; i++) {
			float mid = (lo + hi) / 2;
			if (bezier(mid, x1, x2) < x) {
				lo = mid;
			} else {
				hi = mid;
			}
		}
		return (lo + hi) / 2;
	}
}
