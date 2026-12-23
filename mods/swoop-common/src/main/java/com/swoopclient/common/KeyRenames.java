package com.swoopclient.common;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

/**
 * Swoop's keys are saved in the game's options.txt under their names ("key_Edit HUD:..."), so
 * renaming one would lose the key a player bound to it. Before the game reads options.txt, the
 * old names are rewritten to the new ones (once: only while the new name isn't there yet).
 */
public final class KeyRenames {
	/** Old name, new name. */
	private static final String[][] RENAMED = {
			{"Edit HUD layout", "Edit HUD"},
	};

	private KeyRenames() {
	}

	/** Rewrite old key names in {@code optionsTxt}. True if the file changed. Never throws. */
	public static boolean apply(File optionsTxt) {
		try {
			if (optionsTxt == null || !optionsTxt.isFile()) {
				return false;
			}
			List<String> lines = Files.readAllLines(optionsTxt.toPath(), StandardCharsets.UTF_8);
			List<String> out = rename(lines);
			if (out == null) {
				return false;
			}
			Files.write(optionsTxt.toPath(), out, StandardCharsets.UTF_8);
			return true;
		} catch (IOException | RuntimeException e) {
			return false; // the player just binds the key again
		}
	}

	/** The lines with old key names renamed, or null when there's nothing to do. */
	static List<String> rename(List<String> lines) {
		boolean changed = false;
		List<String> out = new ArrayList<String>(lines);
		for (String[] r : RENAMED) {
			String from = "key_" + r[0] + ":";
			String to = "key_" + r[1] + ":";
			int old = -1;
			boolean hasNew = false;
			for (int i = 0; i < out.size(); i++) {
				String l = out.get(i);
				if (l.startsWith(from)) {
					old = i;
				} else if (l.startsWith(to)) {
					hasNew = true;
				}
			}
			if (old >= 0 && !hasNew) {
				out.set(old, to + out.get(old).substring(from.length()));
				changed = true;
			}
		}
		return changed ? out : null;
	}
}
