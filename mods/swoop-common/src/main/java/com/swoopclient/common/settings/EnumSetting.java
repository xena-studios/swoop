package com.swoopclient.common.settings;

import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;

/** One of a fixed list of options (ids), cycled by clicking. */
public final class EnumSetting extends Setting<String> {
	private final String[] options;
	private final String[] labels;
	/** Old saved values and what they mean now ({@link #alias}). */
	private final java.util.Map<String, String> aliases = new java.util.HashMap<String, String>();

	/** @param labels shown text for each option, or null to show the ids */
	public EnumSetting(String key, String name, String defaultValue, String[] options, String[] labels) {
		super(key, name, defaultValue);
		if (options.length == 0 || indexOf(options, defaultValue) < 0) {
			throw new IllegalArgumentException(key + ": default must be one of the options");
		}
		if (labels != null && labels.length != options.length) {
			throw new IllegalArgumentException(key + ": one label per option");
		}
		this.options = options.clone();
		this.labels = labels == null ? options.clone() : labels.clone();
	}

	public EnumSetting(String key, String name, String defaultValue, String... options) {
		this(key, name, defaultValue, options, null);
	}

	/** Read the old saved value {@code from} as {@code to} (an option), so old configs keep their choice. */
	public EnumSetting alias(String from, String to) {
		if (indexOf(options, to) < 0) {
			throw new IllegalArgumentException(key() + ": alias target must be one of the options");
		}
		aliases.put(from, to);
		return this;
	}

	public String[] options() {
		return options.clone();
	}

	public int index() {
		return indexOf(options, value);
	}

	public String label() {
		return labels[index()];
	}

	/** What every option is shown as. */
	public String[] labels() {
		return labels.clone();
	}

	public boolean is(String option) {
		return value.equals(option);
	}

	/** Next option (or previous, with {@code -1}), wrapping around. */
	public void cycle(int direction) {
		int n = options.length;
		value = options[((index() + direction) % n + n) % n];
	}

	@Override
	public void set(String v) {
		if (v != null && indexOf(options, v) >= 0) {
			value = v;
		}
	}

	@Override
	public JsonElement toJson() {
		return new JsonPrimitive(value);
	}

	@Override
	public void fromJson(JsonElement json) {
		if (json != null && json.isJsonPrimitive() && json.getAsJsonPrimitive().isString()) {
			String v = json.getAsString();
			set(aliases.containsKey(v) ? aliases.get(v) : v);
		}
	}

	private static int indexOf(String[] a, String v) {
		for (int i = 0; i < a.length; i++) {
			if (a[i].equals(v)) {
				return i;
			}
		}
		return -1;
	}
}
