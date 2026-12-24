package com.swoopclient.mc.core;

import com.swoopclient.common.SwoopConfig;
import com.swoopclient.common.profiles.Profile;
import com.swoopclient.common.profiles.ProfileStore;
import com.swoopclient.common.profiles.ProfileSwitcher;
import com.swoopclient.mc.serverapi.Toasts;

import java.io.File;
import java.io.IOException;

/**
 * Profiles in game (switching: {@link ProfileSwitcher}, spec: docs/rshift-menu.md). One file per
 * player, shared by every instance: the launcher passes its path as {@code -Dswoop.profiles}; on
 * its own the mod keeps it in the game's config folder.
 */
public final class Profiles {
	private static final ProfileSwitcher SWITCHER = new ProfileSwitcher(SwoopCore.MODULES, new ProfileSwitcher.Game() {
		@Override
		public File file() {
			return Profiles.file();
		}

		@Override
		public SwoopConfig config() {
			return SwoopCore.config();
		}

		@Override
		public void writeConfig() {
			SwoopCore.writeConfig();
		}

		@Override
		public void notice(String title, String text, long millis) {
			Toasts.show(title, text, millis);
		}

		@Override
		public void saveFailed(IOException e) {
			SwoopCore.LOG.warn("Swoop: could not save profiles to {}", Profiles.file(), e);
		}
	});

	private Profiles() {
	}

	public static File file() {
		String p = System.getProperty("swoop.profiles");
		if (p != null && !p.trim().isEmpty()) {
			return new File(p.trim());
		}
		return new File(com.swoopclient.mc.core.loader.LoaderImpl.configDir().toFile(), "swoop-profiles.json");
	}

	/** The store, read fresh (another instance may have changed it). */
	public static ProfileStore store() {
		return SWITCHER.store();
	}

	/** The store as last read, without touching the disk (for drawing every frame). */
	public static ProfileStore cached() {
		return SWITCHER.cached();
	}

	/** Save the store, logging rather than failing. */
	public static void save() {
		SWITCHER.save();
	}

	/** Settings changed: keep the active profile in step (called from SwoopCore.saveConfig). */
	static void settingsSaved() {
		SWITCHER.settingsSaved();
	}

	/** Use {@code p} (null: the instance's own settings), live, with a toast saying why. */
	public static void use(Profile p, String why) {
		SWITCHER.use(p, why);
	}

	/** Joined a world: {@code server} is the address, or null in singleplayer. */
	public static void onJoin(String server) {
		SWITCHER.onJoin(server);
	}

	/** The server suggested a profile (ServerApi passes on one suggestion per connection). */
	public static void onHint(String hint) {
		SWITCHER.onHint(hint);
	}

	/** Left the world: put back the profile that was in use before an automatic switch. */
	public static void onLeave() {
		SWITCHER.onLeave();
	}
}
