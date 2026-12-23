package com.swoopclient.mixinloader;

import cpw.mods.modlauncher.Launcher;
import org.spongepowered.asm.service.modlauncher.MixinServiceModLauncher;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Mixin's ModLauncher service, accepted on ModLauncher 2 (Mixin's own asks for 4 or later) and
 * reading mixin configs and classes straight from the jars in {@code mods/} that name them: FML
 * hands those jars to the game's class loader only later.
 */
public final class SwoopMixinService extends MixinServiceModLauncher {
	private final List<ZipFile> jars = new ArrayList<ZipFile>();

	@Override
	public String getName() {
		return "ModLauncher (Swoop)";
	}

	@Override
	public boolean isValid() {
		try {
			Class.forName("cpw.mods.modlauncher.Launcher");
			return Launcher.INSTANCE != null;
		} catch (ClassNotFoundException e) {
			return false;
		}
	}

	public synchronized void addJar(Path jar) throws IOException {
		jars.add(new ZipFile(jar.toFile()));
	}

	/** A file from one of the jars that name mixin configs, or null. */
	public synchronized byte[] readFromJars(String path) throws IOException {
		for (ZipFile z : jars) {
			ZipEntry e = z.getEntry(path);
			if (e != null) {
				try (InputStream in = z.getInputStream(e)) {
					ByteArrayOutputStream out = new ByteArrayOutputStream();
					byte[] buf = new byte[8192];
					for (int n; (n = in.read(buf)) > 0; ) {
						out.write(buf, 0, n);
					}
					return out.toByteArray();
				}
			}
		}
		return null;
	}

	@Override
	public InputStream getResourceAsStream(String name) {
		try {
			byte[] b = readFromJars(name);
			if (b != null) {
				return new ByteArrayInputStream(b);
			}
		} catch (IOException e) {
			// fall through to the class loader
		}
		return super.getResourceAsStream(name);
	}
}
