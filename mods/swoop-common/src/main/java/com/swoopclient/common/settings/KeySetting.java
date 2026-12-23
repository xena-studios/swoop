package com.swoopclient.common.settings;

import com.google.gson.JsonElement;
import com.google.gson.JsonPrimitive;

/**
 * A key, as the game's key code (LWJGL 2 key codes on 1.8.9; {@link #NONE} for unbound). On
 * 1.8.9 a mouse button is stored as vanilla's key bindings store it, {@code button - 100}
 * (-98 middle, -97 and -96 the side buttons). Drawn as a button that captures the next key press
 * or mouse button.
 */
public final class KeySetting extends Setting<Integer> {
	public static final int NONE = 0;

	public KeySetting(String key, String name, int defaultKeyCode) {
		super(key, name, defaultKeyCode);
	}

	public int keyCode() {
		return value;
	}

	public boolean isBound() {
		return value != NONE;
	}

	@Override
	public JsonElement toJson() {
		return new JsonPrimitive(value);
	}

	@Override
	public void fromJson(JsonElement json) {
		if (json != null && json.isJsonPrimitive() && json.getAsJsonPrimitive().isNumber()) {
			value = json.getAsInt();
		}
	}
}
