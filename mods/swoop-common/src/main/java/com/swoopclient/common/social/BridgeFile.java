package com.swoopclient.common.social;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * {@code <game dir>/swoop/bridge.json}: where the launcher's bridge listens for this game
 * (docs/core-social.md, "Finding it"). Written by the launcher before launch, removed when the
 * game exits.
 */
public final class BridgeFile {
	public static final String NAME = "bridge.json";
	/** Bigger than any real bridge file; anything larger isn't read. */
	static final int MAX_BYTES = 16 * 1024;
	private static final Pattern TOKEN = Pattern.compile("[0-9a-f]{32}");

	private final int port;
	private final String token;
	private final String api;
	private final String player;

	BridgeFile(int port, String token, String api, String player) {
		this.port = port;
		this.token = token;
		this.api = api;
		this.player = player;
	}

	/** {@code <game dir>/swoop/bridge.json}. */
	public static File file(File gameDir) {
		return new File(new File(gameDir, "swoop"), NAME);
	}

	/** The game folder's bridge file, or null when there's none or it can't be used. */
	public static BridgeFile read(File gameDir) {
		File f = file(gameDir);
		if (!f.isFile() || f.length() > MAX_BYTES) {
			return null;
		}
		try {
			return parse(new String(Files.readAllBytes(f.toPath()), Charset.forName("UTF-8")));
		} catch (IOException e) {
			return null;
		}
	}

	/** The file's text, or null when it isn't a usable version-1 bridge file. */
	public static BridgeFile parse(String json) {
		if (json == null) {
			return null;
		}
		JsonObject o;
		try {
			JsonElement root = new JsonParser().parse(json);
			if (root == null || !root.isJsonObject()) {
				return null;
			}
			o = root.getAsJsonObject();
		} catch (RuntimeException e) {
			return null;
		}
		int version = number(o.get("version"));
		int port = number(o.get("port"));
		String token = string(o.get("token"));
		if (version < 1 || port < 1 || port > 65535 || token == null || !TOKEN.matcher(token).matches()) {
			return null;
		}
		String api = string(o.get("api"));
		if (api != null) {
			String lower = api.toLowerCase(Locale.ROOT);
			if (!lower.startsWith("https://") && !lower.startsWith("http://")) {
				api = null;
			}
		}
		String player = string(o.get("player"));
		return new BridgeFile(port, token, api, player == null ? null : player.replace("-", "").toLowerCase(Locale.ROOT));
	}

	private static int number(JsonElement e) {
		try {
			return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isNumber() ? e.getAsInt() : -1;
		} catch (RuntimeException ex) {
			return -1;
		}
	}

	private static String string(JsonElement e) {
		if (e == null || !e.isJsonPrimitive() || !e.getAsJsonPrimitive().isString()) {
			return null;
		}
		String s = e.getAsString().trim();
		return s.isEmpty() ? null : s;
	}

	public int port() {
		return port;
	}

	/** This launch's token, sent back in {@code hello}. */
	public String token() {
		return token;
	}

	/** The Swoop API the launcher uses, or null. */
	public String api() {
		return api;
	}

	/** The local player's UUID without dashes, or null. */
	public String player() {
		return player;
	}

	@Override
	public boolean equals(Object o) {
		if (!(o instanceof BridgeFile)) {
			return false;
		}
		BridgeFile b = (BridgeFile) o;
		return port == b.port && token.equals(b.token);
	}

	@Override
	public int hashCode() {
		return port * 31 + token.hashCode();
	}
}
