package com.swoopclient.common.serverapi;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.swoopclient.common.SafeJson;

import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

/**
 * Badlion Client's mod API (github.com/BadlionClient/BadlionClientModAPI, MIT). On join, its
 * server plugin sends its whole config.json on {@code badlion:modapi}:
 * <pre>{"modsDisallowed": {"Zoom": {"disabled": true}, "ToggleSneak": {"disabled": false, ...}}}</pre>
 * Mods with {@code "disabled": true} turn off the matching Swoop modules ({@link ModNames}).
 * Per-feature {@code extra_data} toggles and the CPS limits have no Swoop equivalent and are ignored.
 */
public final class BadlionCompat {
	public static final String CHANNEL = "badlion:modapi";
	/** Older plugin versions. */
	public static final String[] LEGACY_CHANNELS = {"badlion:mods", "BLC|M"};

	private BadlionCompat() {
	}

	public static boolean handles(String channel) {
		if (CHANNEL.equals(channel)) {
			return true;
		}
		for (String c : LEGACY_CHANNELS) {
			if (c.equals(channel)) {
				return true;
			}
		}
		return false;
	}

	/** Swoop module ids the message disables, or null if it isn't a mod-API config. */
	public static Set<String> disabled(byte[] payload) {
		JsonObject o;
		try {
			JsonElement e = SafeJson.parse(payload);
			if (e == null || !e.isJsonObject()) {
				return null;
			}
			o = e.getAsJsonObject();
		} catch (RuntimeException ex) {
			return null;
		}
		JsonElement mods = o.get("modsDisallowed");
		if (mods == null || !mods.isJsonObject()) {
			return null;
		}
		Set<String> out = new LinkedHashSet<String>();
		for (Map.Entry<String, JsonElement> entry : mods.getAsJsonObject().entrySet()) {
			JsonElement v = entry.getValue();
			if (!v.isJsonObject()) {
				continue;
			}
			JsonElement disabled = v.getAsJsonObject().get("disabled");
			if (disabled != null && disabled.isJsonPrimitive() && disabled.getAsBoolean()) {
				String id = ModNames.fromBadlion(entry.getKey());
				if (id != null) {
					out.add(id);
				}
			}
		}
		return out;
	}
}
