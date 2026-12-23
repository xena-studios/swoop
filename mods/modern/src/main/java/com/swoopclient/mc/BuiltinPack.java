package com.swoopclient.mc;

import com.swoopclient.mc.core.SwoopCore;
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
			byte[] bytes = forThisVersion(readAll(in), com.swoopclient.mc.platform.Mc.gameVersion());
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
				SwoopCore.LOG.info("Installed the Swoop resource pack to {}", target);
			}
		} catch (Exception e) {
			SwoopCore.LOG.warn("Could not install the Swoop resource pack", e);
		}
	}

	/**
	 * The pack in the jar declares pack_format 15 (1.20.1) and newer formats through fields only
	 * 1.20.2+ read. Before 1.20 the game reads only pack_format, so it would call the pack
	 * incompatible and drop it from the options on startup: there the zip is rewritten with the
	 * running version's format. Sheets whose layout differs on that version are left out, so the
	 * game's own show instead (packs/swoop/README.md, "Older versions").
	 */
	static byte[] forThisVersion(byte[] zip, String version) throws java.io.IOException {
		int format = packFormat(version);
		if (format < 0) {
			return zip;
		}
		int[] v = parse(version);
		java.util.Set<String> drop = new java.util.HashSet<String>();
		if (before(v, 1, 19, 4)) {
			drop.add("assets/minecraft/textures/gui/container/smithing.png"); // two-input layout before 1.19.4
		}
		if (before(v, 1, 19, 3)) {
			drop.add("assets/minecraft/textures/gui/container/creative_inventory/tabs.png"); // six 28 px tabs per row
		}
		if (before(v, 1, 14, 0)) {
			drop.add("assets/minecraft/textures/gui/container/inventory.png"); // 1.13's effect icons sit in it
		}
		java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream(zip.length);
		try (java.util.zip.ZipInputStream zin = new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(zip));
				java.util.zip.ZipOutputStream zout = new java.util.zip.ZipOutputStream(out)) {
			for (java.util.zip.ZipEntry e; (e = zin.getNextEntry()) != null; ) {
				if (drop.contains(e.getName())) {
					continue;
				}
				byte[] data = readAll(zin);
				if (e.getName().equals("pack.mcmeta")) {
					String meta = new String(data, "UTF-8")
							.replaceFirst("\"pack_format\":\\s*\\d+", "\"pack_format\": " + format)
							.replaceFirst("(\"description\":\\s*\"[^\"]*?)\\s*·[^\"]*\"", "$1 · " + version + "\"");
					data = meta.getBytes("UTF-8");
				}
				java.util.zip.ZipEntry copy = new java.util.zip.ZipEntry(e.getName());
				copy.setTime(e.getTime());
				zout.putNextEntry(copy);
				zout.write(data);
				zout.closeEntry();
			}
		}
		return out.toByteArray();
	}

	/** The resource pack format of a version before 1.20, or -1 (1.20 and later read the jar's pack as it is). */
	static int packFormat(String version) {
		int[] v = parse(version);
		if (v == null || !before(v, 1, 20, 0)) {
			return -1;
		}
		if (before(v, 1, 15, 0)) {
			return 4;
		}
		if (before(v, 1, 16, 2)) {
			return 5;
		}
		if (before(v, 1, 17, 0)) {
			return 6;
		}
		if (before(v, 1, 18, 0)) {
			return 7;
		}
		if (before(v, 1, 19, 0)) {
			return 8;
		}
		if (before(v, 1, 19, 3)) {
			return 9;
		}
		return before(v, 1, 19, 4) ? 12 : 13;
	}

	private static int[] parse(String version) {
		String[] p = version.split("\\.");
		try {
			return new int[] {Integer.parseInt(p[0]), p.length > 1 ? Integer.parseInt(p[1]) : 0, p.length > 2 ? Integer.parseInt(p[2]) : 0};
		} catch (RuntimeException e) {
			return null; // a snapshot name: leave the pack alone
		}
	}

	private static boolean before(int[] v, int major, int minor, int patch) {
		if (v[0] != major) {
			return v[0] < major;
		}
		return v[1] != minor ? v[1] < minor : v[2] < patch;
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
