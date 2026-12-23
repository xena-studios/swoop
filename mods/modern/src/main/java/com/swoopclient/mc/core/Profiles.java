package com.swoopclient.mc.core;

import com.swoopclient.common.profiles.Profile;
import com.swoopclient.common.profiles.ProfileRules;
import com.swoopclient.common.profiles.ProfileStore;
import com.swoopclient.mc.serverapi.Toasts;

import java.io.File;
import java.io.IOException;

/**
 * Profiles in game (model: common.profiles, spec: docs/rshift-menu.md). One file per player,
 * shared by every instance: the launcher passes its path as {@code -Dswoop.profiles}; on its own
 * the mod keeps it in the game's config folder. Switching applies the profile live, saves, and
 * shows a toast. Joining a server picks a profile by the player's rules, then the server's
 * suggestion, then the default; leaving puts back what was in use before. A server's suggestion
 * is only used for the visit: the file keeps the player's own choice.
 */
public final class Profiles {
	private static ProfileStore store;
	/** Active profile id before an automatic switch ("" for none), or null when nothing was switched. */
	private static String beforeAuto;
	/** The current server picked its profile by the player's own rule (server hints are ignored then). */
	private static boolean ruleMatched;
	private static String address;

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
	public static synchronized ProfileStore store() {
		if (store == null) {
			store = new ProfileStore(file());
		}
		store.reload();
		return store;
	}

	/** The store as last read, without touching the disk (for drawing every frame). */
	public static synchronized ProfileStore cached() {
		if (store == null) {
			return store();
		}
		return store;
	}

	/** Save the store, logging rather than failing. */
	public static synchronized void save() {
		try {
			cached().save();
		} catch (IOException e) {
			SwoopCore.LOG.warn("Swoop: could not save profiles to {}", file(), e);
		}
	}

	/** Settings changed: keep the active profile in step (called from SwoopCore.saveConfig). */
	static synchronized void settingsSaved() {
		if (store != null && store.active() != null) {
			store.captureActive(SwoopCore.MODULES, SwoopCore.config());
			save();
		}
	}

	/** Use {@code p} (null: the instance's own settings), live, with a toast saying why. */
	public static synchronized void use(Profile p, String why) {
		use(p, why, false);
	}

	/** {@code temporary}: only for now (a server's suggestion); the saved choice stays the player's. */
	private static void use(Profile p, String why, boolean temporary) {
		ProfileStore s = cached();
		Profile current = s.active();
		if (current != null) {
			s.captureActive(SwoopCore.MODULES, SwoopCore.config()); // keep edits made since the last save
		}
		if (temporary) {
			s.applyTemporarily(p, SwoopCore.MODULES, SwoopCore.config());
		} else {
			s.apply(p, SwoopCore.MODULES, SwoopCore.config());
		}
		SwoopCore.writeConfig();
		save();
		if (p != null) {
			Toasts.show("Profile: " + p.name(), why == null ? "" : why, 3000);
		} else if (current != null) {
			Toasts.show("Profile off", "Using this instance's own settings.", 2500);
		}
	}

	// ------------------------------------------------------------ automatic switching

	/** Joined a world: {@code server} is the address, or null in singleplayer. */
	public static synchronized void onJoin(String server) {
		address = server;
		ProfileStore s = store();
		Profile rule = ProfileRules.pick(s.all(), null, server, null);
		ruleMatched = rule != null;
		Profile pick = rule != null ? rule : ProfileRules.pick(s.all(), s.defaultProfile() == null ? null : s.defaultProfile().id(), server, null);
		autoUse(s, pick, server == null ? "For singleplayer" : rule != null ? "For " + server : "Your default profile", false);
	}

	/** The server suggested a profile (ServerApi passes on one suggestion per connection). */
	public static synchronized void onHint(String hint) {
		if (ruleMatched || hint == null || address == null) {
			return;
		}
		ProfileStore s = cached();
		Profile p = ProfileRules.pick(s.all(), null, address, hint);
		if (p != null) {
			autoUse(s, p, "Suggested by this server", true);
		}
	}

	/** Left the world: put back the profile that was in use before an automatic switch. */
	public static synchronized void onLeave() {
		address = null;
		ruleMatched = false;
		if (beforeAuto != null) {
			String back = beforeAuto;
			beforeAuto = null;
			ProfileStore s = store();
			Profile p = back.isEmpty() ? null : s.get(back);
			if (s.active() != p) {
				use(p, "Back from the server");
			}
		}
		cached().endTemporary();
	}

	private static void autoUse(ProfileStore s, Profile p, String why, boolean temporary) {
		if (p == null || p == s.active()) {
			return;
		}
		if (beforeAuto == null) {
			beforeAuto = s.active() == null ? "" : s.active().id();
		}
		use(p, why, temporary);
	}
}
