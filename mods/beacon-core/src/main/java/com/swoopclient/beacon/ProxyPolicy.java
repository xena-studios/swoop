package com.swoopclient.beacon;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * A proxy and the server behind it can both send a {@code policy}, and the client keeps only
 * the latest one, so a backend's policy would wipe out the proxy's (and the proxy's, sent on
 * every server switch, the backend's). The proxy beacons catch the backend's and send one
 * policy with both: every module either turns off stays off, and the proxy's profile hint wins.
 */
public final class ProxyPolicy {
	private static final Charset UTF_8 = Charset.forName("UTF-8");
	/** Real policies are a few hundred bytes. */
	private static final int MAX_BYTES = 64 * 1024;

	/** What a backend's policy asked for. */
	public static final class Backend {
		/** Which backend sent it (the proxy's name for the server). */
		public final String server;
		public final List<String> disabled;
		/** Its profile hint, or null. */
		public final String profile;

		Backend(String server, List<String> disabled, String profile) {
			this.server = server;
			this.disabled = Collections.unmodifiableList(disabled);
			this.profile = profile;
		}
	}

	private ProxyPolicy() {
	}

	/**
	 * The backend policy in a {@code swoop:main} message from {@code server}, or null when the
	 * message is anything else (notifications and waypoints pass through untouched).
	 */
	public static Backend parse(String server, byte[] message) {
		if (message == null || message.length > MAX_BYTES) {
			return null;
		}
		try {
			JsonElement e = new JsonParser().parse(new String(message, UTF_8));
			if (e == null || !e.isJsonObject()) {
				return null;
			}
			JsonObject o = e.getAsJsonObject();
			JsonElement type = o.get("type");
			if (type == null || !type.isJsonPrimitive() || !"policy".equals(type.getAsString())) {
				return null;
			}
			List<String> disabled = new ArrayList<String>();
			JsonElement list = o.get("disabled");
			if (list != null && list.isJsonArray()) {
				for (JsonElement id : list.getAsJsonArray()) {
					if (id.isJsonPrimitive()) {
						disabled.add(id.getAsString());
					}
				}
			}
			JsonElement profile = o.get("profile");
			String hint = profile != null && profile.isJsonPrimitive() ? profile.getAsString().trim() : "";
			return new Backend(server, disabled, hint.isEmpty() ? null : hint);
		} catch (RuntimeException ex) {
			return null;
		} catch (StackOverflowError ex) {
			return null;
		}
	}

	/**
	 * One policy message for the player: the proxy's modules plus the backend's (if it sent a
	 * policy for {@code server}, the player's current backend), and the proxy's profile hint,
	 * else the backend's.
	 */
	public static byte[] merged(Collection<String> proxyDisabled, String proxyProfile, Backend backend, String server) {
		Set<String> disabled = new LinkedHashSet<String>(proxyDisabled);
		String profile = proxyProfile;
		if (backend != null && backend.server != null && backend.server.equals(server)) {
			disabled.addAll(backend.disabled);
			if (profile == null || profile.trim().isEmpty()) {
				profile = backend.profile;
			}
		}
		return ServerMessages.policy(disabled, profile);
	}
}
