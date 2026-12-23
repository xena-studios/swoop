package com.swoopclient.common.menus;

import com.google.gson.JsonObject;

/**
 * Where the player dragged something, as the centre's position in fractions of the screen, so it
 * stays in the same place relative to the window at any size.
 */
public final class Placement {
	public final float fx;
	public final float fy;

	public Placement(float fx, float fy) {
		this.fx = clamp01(fx);
		this.fy = clamp01(fy);
	}

	/** The placement that puts a {@code w}x{@code h} box at {@code x},{@code y} on a screen of the given size. */
	public static Placement of(int x, int y, int w, int h, int screenW, int screenH) {
		return new Placement((x + w / 2f) / Math.max(1, screenW), (y + h / 2f) / Math.max(1, screenH));
	}

	/** Top-left of a {@code w}x{@code h} box placed here, kept fully on screen. */
	public int x(int w, int screenW) {
		return clamp(Math.round(fx * screenW - w / 2f), 0, Math.max(0, screenW - w));
	}

	public int y(int h, int screenH) {
		return clamp(Math.round(fy * screenH - h / 2f), 0, Math.max(0, screenH - h));
	}

	JsonObject toJson() {
		JsonObject o = new JsonObject();
		o.addProperty("x", Math.round(fx * 10000) / 10000f);
		o.addProperty("y", Math.round(fy * 10000) / 10000f);
		return o;
	}

	static Placement fromJson(JsonObject o) {
		if (o == null || !o.has("x") || !o.has("y")) {
			return null;
		}
		try {
			return new Placement(o.get("x").getAsFloat(), o.get("y").getAsFloat());
		} catch (RuntimeException e) {
			return null;
		}
	}

	private static float clamp01(float v) {
		return Float.isNaN(v) ? 0.5f : Math.max(0, Math.min(1, v));
	}

	private static int clamp(int v, int lo, int hi) {
		return Math.max(lo, Math.min(hi, v));
	}

	@Override
	public boolean equals(Object o) {
		return o instanceof Placement && ((Placement) o).fx == fx && ((Placement) o).fy == fy;
	}

	@Override
	public int hashCode() {
		return Float.floatToIntBits(fx) * 31 + Float.floatToIntBits(fy);
	}
}
