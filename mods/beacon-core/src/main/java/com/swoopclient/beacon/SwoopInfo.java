package com.swoopclient.beacon;

import java.util.regex.Pattern;

/**
 * The {@code swoop} object added to status responses (see docs/server-protocol.md).
 * Immutable; the plugin swaps in a new instance on reload.
 */
public final class SwoopInfo {
	private static final Pattern SHA1 = Pattern.compile("[0-9a-fA-F]{40}");
	private static final Pattern LOADER = Pattern.compile("fabric|legacy-fabric|vanilla");

	/** Serialized JSON object, e.g. {@code {"v":1,"game":"1.8.9"}}. */
	public final String json;
	/** Human-readable problems with the config, empty if none. */
	public final String warnings;

	private SwoopInfo(String json, String warnings) {
		this.json = json;
		this.warnings = warnings;
	}

	public static SwoopInfo of(String game, String loader, String packUrl, String packSha1) {
		StringBuilder json = new StringBuilder("{\"v\":1");
		StringBuilder warnings = new StringBuilder();
		game = trim(game);
		loader = trim(loader);
		packUrl = trim(packUrl);
		packSha1 = trim(packSha1);

		if (!game.isEmpty()) {
			json.append(",\"game\":").append(quote(game));
		}
		if (!loader.isEmpty()) {
			if (LOADER.matcher(loader).matches()) {
				json.append(",\"loader\":").append(quote(loader));
			} else {
				warnings.append("loader must be fabric, legacy-fabric or vanilla (got '").append(loader).append("'). ");
			}
		}
		if (!packUrl.isEmpty()) {
			if (!packUrl.startsWith("https://") && !packUrl.startsWith("http://")) {
				warnings.append("pack.url must start with https://. ");
			} else if (!SHA1.matcher(packSha1).matches()) {
				warnings.append("pack.sha1 must be the 40-character SHA-1 of the .mrpack; pack not advertised. ");
			} else {
				json.append(",\"pack\":{\"url\":").append(quote(packUrl))
					.append(",\"sha1\":").append(quote(packSha1.toLowerCase())).append('}');
			}
		}
		json.append('}');
		return new SwoopInfo(json.toString(), warnings.toString().trim());
	}

	private static String trim(String s) {
		return s == null ? "" : s.trim();
	}

	public static String quote(String s) {
		StringBuilder out = new StringBuilder(s.length() + 2).append('"');
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			switch (c) {
				case '"': out.append("\\\""); break;
				case '\\': out.append("\\\\"); break;
				case '\n': out.append("\\n"); break;
				case '\r': out.append("\\r"); break;
				case '\t': out.append("\\t"); break;
				default:
					if (c < 0x20) {
						out.append(String.format("\\u%04x", (int) c));
					} else {
						out.append(c);
					}
			}
		}
		return out.append('"').toString();
	}
}
