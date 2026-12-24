package com.swoopclient.common.cosmetics;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.swoopclient.common.SafeJson;

import java.io.File;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What the local player wears: {@code <game dir>/swoop/cosmetics.json}, written by the launcher
 * before each launch (docs/cosmetics.md, "What the game wears"). Equipped item ids by slot, and
 * the texture file of each item, relative to the {@code swoop} folder. Slots and fields the mod
 * doesn't know are kept out of the way, not treated as errors.
 */
public final class CosmeticsFile {
	public static final String FOLDER = "swoop";
	public static final String NAME = "cosmetics.json";
	public static final String CAPE = "cape";
	public static final String WINGS = "wings";

	/** Bigger than any real file (a few KB); more isn't read. */
	static final int MAX_CHARS = 256 * 1024;

	/** Nothing equipped (no file, or a file that can't be read). */
	public static final CosmeticsFile NONE = new CosmeticsFile(0, null,
			Collections.<String, String>emptyMap(), Collections.<String, String>emptyMap());

	private final int version;
	private final String player;
	private final Map<String, String> equipped;
	private final Map<String, String> textures;

	private CosmeticsFile(int version, String player, Map<String, String> equipped, Map<String, String> textures) {
		this.version = version;
		this.player = player;
		this.equipped = equipped;
		this.textures = textures;
	}

	/** {@code <game dir>/swoop/cosmetics.json}. */
	public static File file(File gameDir) {
		return new File(new File(gameDir, FOLDER), NAME);
	}

	/**
	 * Reads the file's text. Anything that isn't a version-1-or-later object gives {@link #NONE};
	 * entries that aren't strings, and texture paths that leave the folder, are skipped.
	 */
	public static CosmeticsFile parse(String json) {
		if (json == null) {
			return NONE;
		}
		JsonElement root = SafeJson.parse(json, MAX_CHARS);
		if (root == null || !root.isJsonObject()) {
			return NONE;
		}
		JsonObject o = root.getAsJsonObject();
		int version = intOf(o.get("version"));
		if (version < 1) {
			return NONE;
		}
		Map<String, String> equipped = strings(o.get("equipped"), false);
		Map<String, String> textures = strings(o.get("textures"), true);
		JsonElement p = o.get("player");
		String player = p != null && p.isJsonPrimitive() ? p.getAsString() : null;
		return new CosmeticsFile(version, player, equipped, textures);
	}

	private static int intOf(JsonElement e) {
		try {
			return e != null && e.isJsonPrimitive() && e.getAsJsonPrimitive().isNumber() ? e.getAsInt() : 0;
		} catch (RuntimeException ex) {
			return 0;
		}
	}

	private static Map<String, String> strings(JsonElement e, boolean paths) {
		Map<String, String> out = new LinkedHashMap<String, String>();
		if (e == null || !e.isJsonObject()) {
			return Collections.unmodifiableMap(out);
		}
		for (Map.Entry<String, JsonElement> entry : e.getAsJsonObject().entrySet()) {
			JsonElement v = entry.getValue();
			if (v == null || !v.isJsonPrimitive() || !v.getAsJsonPrimitive().isString()) {
				continue;
			}
			String s = v.getAsString().trim();
			if (s.isEmpty() || (paths && !safePath(s))) {
				continue;
			}
			out.put(entry.getKey(), s);
		}
		return Collections.unmodifiableMap(out);
	}

	/** A relative path inside the swoop folder: no absolute paths, drive letters or "..". */
	static boolean safePath(String path) {
		String p = path.replace('\\', '/');
		if (p.startsWith("/") || p.contains(":") || p.contains("\0")) {
			return false;
		}
		for (String part : p.split("/")) {
			if (part.equals("..")) {
				return false;
			}
		}
		return true;
	}

	public int version() {
		return version;
	}

	/** The player's UUID without dashes, as the launcher wrote it (may be null). */
	public String player() {
		return player;
	}

	/** The item id in this slot, or null when the slot is empty. */
	public String equipped(String slot) {
		return equipped.get(slot);
	}

	public Map<String, String> equipped() {
		return equipped;
	}

	/** The texture path (relative to the swoop folder) of this item, or null. */
	public String texture(String itemId) {
		return itemId == null ? null : textures.get(itemId);
	}

	/** The texture file of whatever is in this slot, or null when the slot is empty or has no texture. */
	public File textureFile(File swoopDir, String slot) {
		String path = texture(equipped(slot));
		return path == null ? null : new File(swoopDir, path.replace('\\', '/'));
	}

	/**
	 * Whether a texture is the right shape for the slot: capes and wings are 64x32 (or a larger
	 * multiple with the same 2:1 shape, for HD art).
	 */
	public static boolean textureFits(String slot, int width, int height) {
		if (CAPE.equals(slot) || WINGS.equals(slot)) {
			return width >= 64 && height >= 32 && width == height * 2 && width % 64 == 0 && width <= 1024;
		}
		return false;
	}
}
