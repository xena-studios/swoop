package com.swoopclient.mc.core;

import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;

/**
 * Tells the launcher how a session ended (the crash-safety net, as on 1.8.9). Once options are
 * ready this writes {@code <game>/swoop/session.json} with {@code "state": "running"} and the
 * modules that are on; a clean exit rewrites it as {@code "stopped"}. If the Swoop launcher finds
 * it still "running" after the game is gone, the game crashed, and its safety net (swoop-core
 * {@code safety.rs}) works out whether a Swoop module is to blame. Other launchers simply ignore
 * the file.
 *
 * <p>On Forge and NeoForge the game's options exist before the mods are constructed, so Swoop
 * Core's cosmetics and social modules and the full mod's modules register after that first
 * write. Each later registration marks the file stale, and the next client tick
 * ({@link #refresh}) writes it again with every module.
 */
public final class Session {
	private static long started;
	private static String modules = "[]";
	private static File gameDir;
	private static Modules registry;
	private static volatile boolean stale;

	private Session() {
	}

	/** Options are ready: the session is running. */
	public static synchronized void start(Modules all, File dir) {
		if (started == 0) {
			started = System.currentTimeMillis();
		}
		gameDir = dir;
		if (registry != all) {
			registry = all;
			all.onRegister(new Modules.RegistrationHook() {
				@Override
				public void registered(Module module) {
					stale = true;
				}

				@Override
				public void settingAdded(Module module, com.swoopclient.common.settings.Setting<?> setting) {
				}
			});
		}
		stale = false;
		StringBuilder ids = new StringBuilder("[");
		for (Module m : all.all()) {
			if (m.isUserEnabled() || m.isAlwaysOn()) {
				if (ids.length() > 1) {
					ids.append(',');
				}
				ids.append('"').append(m.id().replace("\"", "")).append('"');
			}
		}
		modules = ids.append(']').toString();
		write("running");
	}

	/** Every client tick: writes the file again if modules registered since it was written. */
	public static void refresh() {
		if (!stale) {
			return;
		}
		synchronized (Session.class) {
			if (!stale || started == 0) {
				return;
			}
			try {
				start(registry, gameDir);
			} catch (RuntimeException e) {
				// Forge constructs mods on worker threads: a module registering while the list is
				// read. Try again next tick.
				stale = true;
			}
		}
	}

	/** The game is shutting down normally. */
	public static synchronized void stopped() {
		if (started != 0) {
			write("stopped");
			started = 0;
		}
	}

	private static void write(String state) {
		File dir = new File(gameDir, "swoop");
		File file = new File(dir, "session.json");
		File tmp = new File(dir, "session.json.part");
		String json = "{\"v\":1,\"state\":\"" + state + "\",\"started\":" + started + ",\"modules\":" + modules + "}\n";
		try {
			if (!dir.isDirectory() && !dir.mkdirs()) {
				return;
			}
			try (Writer out = new OutputStreamWriter(new FileOutputStream(tmp), StandardCharsets.UTF_8)) {
				out.write(json);
			}
			com.swoopclient.common.AtomicFiles.replace(tmp, file);
		} catch (IOException e) {
			SwoopCore.LOG.debug("Could not write the session file", e);
		}
	}
}
