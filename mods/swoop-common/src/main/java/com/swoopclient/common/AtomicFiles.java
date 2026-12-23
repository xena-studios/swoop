package com.swoopclient.common;

import java.io.File;
import java.io.IOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;

/** Replacing a file with a freshly written one, so a crash midway never leaves it missing. */
public final class AtomicFiles {
	private AtomicFiles() {
	}

	/**
	 * Move {@code tmp} over {@code target} in one step where the file system allows it (readers
	 * see the old file or the new one, never neither); otherwise a plain replacing move.
	 */
	public static void replace(File tmp, File target) throws IOException {
		try {
			Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
		} catch (AtomicMoveNotSupportedException e) {
			Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
		}
	}
}
