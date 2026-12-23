package com.swoopclient.common.settings;

import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;

/** On or off: drawn as a switch. */
public final class BoolSetting extends Setting<Boolean> {
	public BoolSetting(String key, String name, boolean defaultValue) {
		super(key, name, defaultValue);
	}

	public boolean isOn() {
		return value;
	}

	public void toggle() {
		value = !value;
	}

	@Override
	public JsonElement toJson() {
		return new JsonPrimitive(value);
	}

	@Override
	public void fromJson(JsonElement json) {
		if (json != null && json.isJsonPrimitive() && json.getAsJsonPrimitive().isBoolean()) {
			value = json.getAsBoolean();
		}
	}
}
