package com.swoopclient.common;

import com.google.gson.JsonElement;
import com.google.gson.JsonParser;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.file.Files;

/**
 * Parses JSON that came from somewhere we don't control (a server's plugin message, a pasted
 * profile, a config file a modpack shipped) without letting it crash the game.
 *
 * <p>The Gson that Minecraft ships (2.2.4 on 1.7.10/1.8.9, 2.8.x on 1.14 to 1.19) parses nested
 * arrays and objects recursively, so a payload of a few hundred thousand {@code [} characters
 * throws {@link StackOverflowError}, which isn't a {@link RuntimeException} and would take the
 * client down. Before handing text to Gson this checks its size and scans it once for nesting
 * depth (skipping string contents), and it also catches the error in case anything gets past.
 */
public final class SafeJson {
	/** Largest payload accepted from a server, in bytes. Real messages are well under 1 KB. */
	public static final int MAX_BYTES = 64 * 1024;
	/** Deepest nesting of arrays and objects accepted. Real messages nest 3 or 4 levels. */
	public static final int MAX_DEPTH = 32;

	private static final Charset UTF_8 = Charset.forName("UTF-8");

	private SafeJson() {
	}

	/** A UTF-8 payload parsed, or null if it's too big, too deep or not JSON. Never throws. */
	public static JsonElement parse(byte[] payload) {
		if (payload == null || payload.length > MAX_BYTES) {
			return null;
		}
		return parse(new String(payload, UTF_8), MAX_BYTES);
	}

	/** Largest settings file read, in bytes. Real ones are well under 1 MB. */
	private static final int MAX_FILE_BYTES = 8 * 1024 * 1024;

	/** A UTF-8 file parsed, or null if it's missing, unreadable, too big, too deep or not JSON. Never throws. */
	public static JsonElement read(File file) {
		try {
			if (!file.isFile() || file.length() > MAX_FILE_BYTES) {
				return null;
			}
			return parse(new String(Files.readAllBytes(file.toPath()), UTF_8), MAX_FILE_BYTES);
		} catch (IOException e) {
			return null;
		} catch (RuntimeException e) {
			return null;
		}
	}

	/** Text parsed, or null if it's longer than {@code maxChars}, too deep or not JSON. Never throws. */
	public static JsonElement parse(String text, int maxChars) {
		if (text == null || text.length() > maxChars || !shallowEnough(text, MAX_DEPTH)) {
			return null;
		}
		try {
			return new JsonParser().parse(text);
		} catch (RuntimeException e) {
			return null;
		} catch (StackOverflowError e) {
			return null;
		}
	}

	/**
	 * Whether arrays and objects in the text nest no deeper than {@code maxDepth}. Brackets inside
	 * strings don't count. Gson's lenient mode also reads single-quoted strings, so those are
	 * skipped too. Malformed text is left for Gson to reject.
	 */
	static boolean shallowEnough(String text, int maxDepth) {
		int depth = 0;
		char quote = 0;
		for (int i = 0, n = text.length(); i < n; i++) {
			char c = text.charAt(i);
			if (quote != 0) {
				if (c == '\\') {
					i++;
				} else if (c == quote) {
					quote = 0;
				}
			} else if (c == '"' || c == '\'') {
				quote = c;
			} else if (c == '[' || c == '{') {
				if (++depth > maxDepth) {
					return false;
				}
			} else if (c == ']' || c == '}') {
				depth--;
			}
		}
		return true;
	}
}
