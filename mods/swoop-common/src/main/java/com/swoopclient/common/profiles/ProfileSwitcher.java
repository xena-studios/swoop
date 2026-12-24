package com.swoopclient.common.profiles;

import com.swoopclient.common.Modules;
import com.swoopclient.common.SwoopConfig;

import java.io.File;
import java.io.IOException;

/**
 * Which profile is in use, and when it changes (spec: docs/rshift-menu.md). Switching applies the
 * profile live, saves, and shows a notice. Joining a server picks a profile by the player's rules,
 * then the server's suggestion, then the default; leaving puts back what was in use before. A
 * server's suggestion is only used for the visit: the file keeps the player's own choice.
 */
public final class ProfileSwitcher {
	/** What switching needs from the game. */
	public interface Game {
		/** Where the profiles are kept. */
		File file();

		SwoopConfig config();

		/** Saves the settings as they are now. */
		void writeConfig();

		void notice(String title, String text, long millis);

		void saveFailed(IOException e);
	}

	private final Modules modules;
	private final Game game;
	private ProfileStore store;
	/** Active profile id before an automatic switch ("" for none), or null when nothing was switched. */
	private String beforeAuto;
	/** The current server picked its profile by the player's own rule (server hints are ignored then). */
	private boolean ruleMatched;
	private String address;

	public ProfileSwitcher(Modules modules, Game game) {
		this.modules = modules;
		this.game = game;
	}

	/** The store, read fresh (another instance may have changed it). */
	public synchronized ProfileStore store() {
		if (store == null) {
			store = new ProfileStore(game.file());
		}
		store.reload();
		return store;
	}

	/** The store as last read, without touching the disk (for drawing every frame). */
	public synchronized ProfileStore cached() {
		if (store == null) {
			return store();
		}
		return store;
	}

	/** Save the store, logging rather than failing. */
	public synchronized void save() {
		try {
			cached().save();
		} catch (IOException e) {
			game.saveFailed(e);
		}
	}

	/** Settings changed: keep the active profile in step (the game saved them). */
	public synchronized void settingsSaved() {
		if (store != null && store.active() != null) {
			store.captureActive(modules, game.config());
			save();
		}
	}

	/** Use {@code p} (null: the instance's own settings), live, with a toast saying why. */
	public synchronized void use(Profile p, String why) {
		use(p, why, false);
	}

	/** {@code temporary}: only for now (a server's suggestion); the saved choice stays the player's. */
	private void use(Profile p, String why, boolean temporary) {
		ProfileStore s = cached();
		Profile current = s.active();
		if (current != null) {
			s.captureActive(modules, game.config()); // keep edits made since the last save
		}
		if (temporary) {
			s.applyTemporarily(p, modules, game.config());
		} else {
			s.apply(p, modules, game.config());
		}
		game.writeConfig();
		save();
		if (p != null) {
			game.notice("Profile: " + p.name(), why == null ? "" : why, 3000);
		} else if (current != null) {
			game.notice("Profile off", "Using this instance's own settings.", 2500);
		}
	}

	// ------------------------------------------------------------ automatic switching

	/** Joined a world: {@code server} is the address, or null in singleplayer. */
	public synchronized void onJoin(String server) {
		address = server;
		ProfileStore s = store();
		Profile rule = ProfileRules.pick(s.all(), null, server, null);
		ruleMatched = rule != null;
		Profile pick = rule != null ? rule : ProfileRules.pick(s.all(), s.defaultProfile() == null ? null : s.defaultProfile().id(), server, null);
		autoUse(s, pick, server == null ? "For singleplayer" : rule != null ? "For " + server : "Your default profile", false);
	}

	/** The server suggested a profile (ServerApi passes on one suggestion per connection). */
	public synchronized void onHint(String hint) {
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
	public synchronized void onLeave() {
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

	private void autoUse(ProfileStore s, Profile p, String why, boolean temporary) {
		if (p == null || p == s.active()) {
			return;
		}
		if (beforeAuto == null) {
			beforeAuto = s.active() == null ? "" : s.active().id();
		}
		use(p, why, temporary);
	}
}
