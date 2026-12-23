package com.swoopclient.mc;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;

/**
 * The hook for Swoop's own resource pack (drawn under packs/ in the repo). When the build
 * puts it in the jar at {@code /swoop/packs/Swoop.zip}, it's copied into the game's
 * resourcepacks folder on startup (and refreshed when the jar's copy changes), so it shows up
 * in Options → Resource Packs like any other pack. With no pack in the jar this does nothing.
 */
public final class BuiltinPack {
	static final String RESOURCE = "/swoop/packs/Swoop.zip";
	static final String FILE_NAME = "Swoop.zip";

	private BuiltinPack() {
	}

	public static void install(File gameDir) {
		try (InputStream in = BuiltinPack.class.getResourceAsStream(RESOURCE)) {
			if (in == null) {
				return;
			}
			byte[] bytes = readAll(in);
			File dir = new File(gameDir, "resourcepacks");
			File target = new File(dir, FILE_NAME);
			if (target.isFile() && sameContent(target, bytes)) {
				return;
			}
			if (!dir.isDirectory() && !dir.mkdirs()) {
				return;
			}
			File tmp = new File(dir, FILE_NAME + ".tmp");
			try (OutputStream out = new FileOutputStream(tmp)) {
				out.write(bytes);
			}
			if (target.exists() && !target.delete()) {
				return;
			}
			if (tmp.renameTo(target)) {
				SwoopMod.LOGGER.info("Installed the Swoop resource pack to {}", target);
			}
		} catch (Exception e) {
			SwoopMod.LOGGER.warn("Could not install the Swoop resource pack", e);
		}
	}

	private static boolean sameContent(File file, byte[] bytes) throws Exception {
		if (file.length() != bytes.length) {
			return false;
		}
		try (InputStream in = new java.io.FileInputStream(file)) {
			return MessageDigest.isEqual(sha1(readAll(in)), sha1(bytes));
		}
	}

	private static byte[] sha1(byte[] b) throws Exception {
		return MessageDigest.getInstance("SHA-1").digest(b);
	}

	private static byte[] readAll(InputStream in) throws java.io.IOException {
		java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
		byte[] buf = new byte[8192];
		for (int n; (n = in.read(buf)) > 0; ) {
			out.write(buf, 0, n);
		}
		return out.toByteArray();
	}
}
