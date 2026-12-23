package com.swoopclient.common.cosmetics;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.file.Files;

/**
 * Notices when the launcher rewrites {@code swoop/cosmetics.json} (or a texture it names) while
 * the game runs. Looks at most once a second; {@code force} (a screen opening) looks at once.
 * Only the files' size and modification time are read between changes.
 */
public final class CosmeticsWatch {
	/** How often the files are looked at. */
	public static final long INTERVAL_MS = 1000;

	private final File dir;
	private final File json;
	private long lastPoll = Long.MIN_VALUE;
	/** The JSON's size and time, and the same with its textures' added. */
	private String stamp;
	private String fullStamp;
	private CosmeticsFile current = CosmeticsFile.NONE;

	public CosmeticsWatch(File gameDir) {
		this.json = CosmeticsFile.file(gameDir);
		this.dir = json.getParentFile();
	}

	/** The {@code swoop} folder the texture paths are relative to. */
	public File dir() {
		return dir;
	}

	/** What was read last ({@link CosmeticsFile#NONE} before the first poll or without a file). */
	public CosmeticsFile current() {
		return current;
	}

	/**
	 * Looks at the files if a second has passed (or {@code force}). Returns true when what's
	 * equipped, or one of its textures, changed since the last look (also on the first look when
	 * the file exists); {@link #current()} then has the new contents.
	 */
	public boolean poll(long nowMs, boolean force) {
		if (!force && lastPoll != Long.MIN_VALUE && nowMs - lastPoll < INTERVAL_MS && nowMs >= lastPoll) {
			return false;
		}
		lastPoll = nowMs;
		String s = stampOf(json);
		if (s.equals(stamp)) {
			// The JSON is the same: did a texture it names change?
			String full = s + textureStamps(current);
			if (full.equals(fullStamp)) {
				return false;
			}
			fullStamp = full;
			return true;
		}
		stamp = s;
		CosmeticsFile next = read();
		boolean changed = next != CosmeticsFile.NONE || current != CosmeticsFile.NONE;
		current = next;
		fullStamp = s + textureStamps(next);
		return changed;
	}

	private CosmeticsFile read() {
		if (!json.isFile()) {
			return CosmeticsFile.NONE;
		}
		try {
			return CosmeticsFile.parse(new String(Files.readAllBytes(json.toPath()), Charset.forName("UTF-8")));
		} catch (IOException e) {
			return CosmeticsFile.NONE;
		}
	}

	private String textureStamps(CosmeticsFile f) {
		StringBuilder b = new StringBuilder();
		for (String slot : f.equipped().keySet()) {
			File t = f.textureFile(dir, slot);
			if (t != null) {
				b.append('|').append(stampOf(t));
			}
		}
		return b.toString();
	}

	private static String stampOf(File f) {
		return f.isFile() ? f.length() + "@" + f.lastModified() : "-";
	}
}
