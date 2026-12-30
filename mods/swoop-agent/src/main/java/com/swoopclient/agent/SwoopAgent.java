package com.swoopclient.agent;

import java.io.File;
import java.lang.instrument.Instrumentation;
import java.util.jar.JarFile;

/** Starts {@link Patches} on macOS, the only system it's for. */
public final class SwoopAgent {
	private SwoopAgent() {}

	public static void premain(String args, Instrumentation inst) throws ReflectiveOperationException {
		if (!System.getProperty("os.name", "").toLowerCase().contains("mac")) {
			return;
		}
		// Mod loaders load LWJGL in class loaders of their own. They can all ask the boot
		// loader, so everything but this class runs from there.
		try {
			File jar = new File(SwoopAgent.class.getProtectionDomain().getCodeSource().getLocation().toURI());
			inst.appendToBootstrapClassLoaderSearch(new JarFile(jar));
		} catch (Exception e) {
			System.err.println("[Swoop] couldn't add the Mac fixes: " + e);
			return;
		}
		Class.forName("com.swoopclient.agent.Patches", true, null)
				.getMethod("install", Instrumentation.class)
				.invoke(null, inst);
	}
}
