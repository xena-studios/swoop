package com.swoopclient.common.settings;

import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;

/** A number within [min, max], snapped to step: drawn as a slider. */
public final class NumberSetting extends Setting<Double> {
	private final double min;
	private final double max;
	private final double step;
	private String suffix = "";

	public NumberSetting(String key, String name, double defaultValue, double min, double max, double step) {
		super(key, name, defaultValue);
		if (!(min <= defaultValue && defaultValue <= max) || step < 0) {
			throw new IllegalArgumentException(key + ": default outside [min, max] or negative step");
		}
		this.min = min;
		this.max = max;
		this.step = step;
	}

	public double min() {
		return min;
	}

	public double max() {
		return max;
	}

	public double step() {
		return step;
	}

	/** Shown after the value, e.g. "%" or "px". */
	public String suffix() {
		return suffix;
	}

	public NumberSetting suffix(String suffix) {
		this.suffix = suffix == null ? "" : suffix;
		return this;
	}

	public int getInt() {
		return (int) Math.round(value);
	}

	public float getFloat() {
		return value.floatValue();
	}

	/** Position along the slider, 0–1. */
	public double fraction() {
		return max == min ? 0 : (value - min) / (max - min);
	}

	public void setFraction(double fraction) {
		set(min + Math.max(0, Math.min(1, fraction)) * (max - min));
	}

	@Override
	public void set(Double v) {
		if (v == null || v.isNaN() || v.isInfinite()) {
			return;
		}
		double x = Math.max(min, Math.min(max, v));
		if (step > 0) {
			x = min + Math.round((x - min) / step) * step;
			x = Math.max(min, Math.min(max, x));
			// Drop floating-point noise from the snap (0.30000000000000004).
			x = Math.round(x * 1e6) / 1e6;
		}
		value = x;
	}

	/** The value as shown: no decimals for whole-number steps. */
	public String display() {
		boolean whole = step >= 1 && step == Math.rint(step);
		String n = whole ? Long.toString(Math.round(value)) : trim(value);
		return n + suffix;
	}

	private static String trim(double d) {
		String s = String.format(java.util.Locale.ROOT, "%.2f", d);
		while (s.endsWith("0")) {
			s = s.substring(0, s.length() - 1);
		}
		return s.endsWith(".") ? s.substring(0, s.length() - 1) : s;
	}

	@Override
	public JsonElement toJson() {
		return new JsonPrimitive(value);
	}

	@Override
	public void fromJson(JsonElement json) {
		if (json != null && json.isJsonPrimitive() && json.getAsJsonPrimitive().isNumber()) {
			set(json.getAsDouble());
		}
	}
}
