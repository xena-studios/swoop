package com.swoopclient.common.settings;

import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;

/** An ARGB colour, saved as "#AARRGGBB": drawn as a swatch with a picker. */
public final class ColorSetting extends Setting<Integer> {
	private final boolean alpha;

	/** @param alpha whether the picker offers transparency */
	public ColorSetting(String key, String name, int defaultArgb, boolean alpha) {
		super(key, name, defaultArgb);
		this.alpha = alpha;
	}

	public boolean allowsAlpha() {
		return alpha;
	}

	public int argb() {
		return value;
	}

	@Override
	public void set(Integer argb) {
		if (argb != null) {
			value = alpha ? argb : (argb | 0xFF000000);
		}
	}

	public static String hex(int argb) {
		return String.format("#%08X", argb);
	}

	/** "#RRGGBB" or "#AARRGGBB" (case-insensitive); null if invalid. */
	public static Integer parse(String s) {
		if (s == null) {
			return null;
		}
		String h = s.trim();
		if (h.startsWith("#")) {
			h = h.substring(1);
		}
		if (h.length() != 6 && h.length() != 8) {
			return null;
		}
		try {
			long v = Long.parseLong(h, 16);
			return (int) (h.length() == 6 ? (0xFF000000L | v) : v);
		} catch (NumberFormatException e) {
			return null;
		}
	}

	@Override
	public JsonElement toJson() {
		return new JsonPrimitive(hex(value));
	}

	@Override
	public void fromJson(JsonElement json) {
		if (json != null && json.isJsonPrimitive() && json.getAsJsonPrimitive().isString()) {
			Integer c = parse(json.getAsString());
			if (c != null) {
				set(c);
			}
		}
	}
}
