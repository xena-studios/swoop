package com.swoopclient.mc.safety;

import com.swoopclient.common.Module;
import com.swoopclient.common.Modules;
import com.swoopclient.mc.core.SwoopCore;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.Charset;

/**
 * Tells the launcher how a session ended. At startup this writes {@code <game>/swoop/session.json}
 * with {@code "state": "running"} and the modules that are on; a clean exit rewrites it as
 * {@code "stopped"}. If the launcher finds it still "running" after the game is gone, the game
 * crashed, and the launcher's safety net (swoop-core {@code safety.rs}) works out whether an
 * Swoop module is to blame.
 *
 * <p>A module registered after a write (a mod loaded later on Forge) marks the file stale, and
 * the next client tick ({@link #refresh}) writes it again with every module.
 */
public final class Session {
	private static final Charset UTF_8 = Charset.forName("UTF-8");
	private static long started;
	private static String modules = "[]";
	private static Modules registry;
	private static volatile boolean stale;

	private Session() {
	}

	/** Called by Swoop Core, and again by the full mod once its modules are registered. */
	public static synchronized void start(Modules all) {
		if (started == 0) {
			started = System.currentTimeMillis();
		}
		if (registry != all) {
			registry = all;
			all.onRegister(new Modules.RegistrationHook() {
				@Override
				public void registered(com.swoopclient.common.Module module) {
					stale = true;
				}

				@Override
				public void settingAdded(com.swoopclient.common.Module module, com.swoopclient.common.settings.Setting<?> setting) {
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
			if (stale && started != 0) {
				start(registry);
			}
		}
	}

	/** The game is shutting down normally. */
	public static synchronized void stopped() {
		if (started != 0) {
			write("stopped");
		}
	}

	private static void write(String state) {
		File dir = new File(com.swoopclient.mc.core.Platform.gameDir(), "swoop");
		File file = new File(dir, "session.json");
		File tmp = new File(dir, "session.json.part");
		String json = "{\"v\":1,\"state\":\"" + state + "\",\"started\":" + started + ",\"modules\":" + modules + "}\n";
		Writer out = null;
		try {
			if (!dir.isDirectory() && !dir.mkdirs()) {
				return;
			}
			out = new OutputStreamWriter(new FileOutputStream(tmp), UTF_8);
			out.write(json);
			out.close();
			out = null;
			com.swoopclient.common.AtomicFiles.replace(tmp, file);
		} catch (IOException e) {
			SwoopCore.LOGGER.debug("Could not write the session file", e);
		} finally {
			if (out != null) {
				try {
					out.close();
				} catch (IOException ignored) {
				}
			}
		}
	}
}
