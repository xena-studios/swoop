package com.swoopclient.common.profiles;

import java.util.List;
import java.util.Locale;

/**
 * Which profile fits where. Order: the player's own rules (the first profile whose server
 * pattern matches, or that's marked for singleplayer), then the server's suggestion (a profile
 * with that name or id), then the default profile. Player rules always win over servers.
 */
public final class ProfileRules {
	private ProfileRules() {
	}

	/**
	 * The profile for {@code address} (null for singleplayer), given the server's suggested
	 * profile name (or null). Null when nothing fits.
	 */
	public static Profile pick(List<Profile> profiles, String defaultId, String address, String serverHint) {
		if (address == null) {
			for (Profile p : profiles) {
				if (p.singleplayer) {
					return p;
				}
			}
		} else {
			for (Profile p : profiles) {
				for (String pattern : p.servers) {
					if (matches(pattern, address)) {
						return p;
					}
				}
			}
			if (serverHint != null && !serverHint.trim().isEmpty()) {
				String hint = serverHint.trim();
				for (Profile p : profiles) {
					if (p.name.equalsIgnoreCase(hint) || p.id.equalsIgnoreCase(hint)) {
						return p;
					}
				}
			}
		}
		if (defaultId != null) {
			for (Profile p : profiles) {
				if (p.id.equals(defaultId)) {
					return p;
				}
			}
		}
		return null;
	}

	/**
	 * Whether an address pattern matches a server address. Case and ports are ignored.
	 * {@code *} matches everything; {@code *.example.net} matches {@code example.net} and every
	 * name under it; anything else must match exactly.
	 */
	public static boolean matches(String pattern, String address) {
		String p = normalize(pattern);
		String a = normalize(address);
		if (p.isEmpty() || a.isEmpty()) {
			return false;
		}
		if (p.equals("*")) {
			return true;
		}
		if (p.startsWith("*.")) {
			String base = p.substring(2);
			return a.equals(base) || a.endsWith("." + base);
		}
		return a.equals(p);
	}

	/** Lower case, no port, no trailing dot, no surrounding spaces. */
	public static String normalize(String s) {
		if (s == null) {
			return "";
		}
		String t = s.trim().toLowerCase(Locale.ROOT);
		int colon = t.lastIndexOf(':');
		if (colon > 0 && t.indexOf(':') == colon) { // host:port (not an IPv6 literal)
			t = t.substring(0, colon);
		}
		while (t.endsWith(".")) {
			t = t.substring(0, t.length() - 1);
		}
		return t;
	}
}
