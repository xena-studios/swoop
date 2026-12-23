package com.swoopclient.mc.dev;

import com.swoopclient.common.menus.MenuItem;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.menus.Shortcuts;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.platform.Opts;
import com.swoopclient.mc.serverapi.Toasts;
import com.swoopclient.mc.tweaks.Tweaks;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.toasts.SystemToast;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.network.chat.Component;

/**
 * Dev builds only ({@code SWOOP_MODERN_SHOTS=fit:host:port}): Swoop's UI fits the screen. On a
 * server, at 854x480 with GUI scale auto and 2, 640x480 (GUI 320x240) and 1920x1080 (auto and 2): Swoop notices
 * stacked with a tall vanilla toast (each in its own slots, nothing past an edge); the HUD
 * defaults with Toggle Sprint's status and chat beside the hotbar; edit mode with an element
 * under the bar (the bar moves). Logs "SWOOP-FIT ..." lines. Leaves the window at 854x480, GUI
 * scale auto, and the HUD at its defaults.
 */
final class FitShots {
	/** Window width, height, GUI scale (0 = auto), label. */
	private static final Object[][] SIZES = {
			{854, 480, 0, "854-auto"},
			{854, 480, 2, "854-gui2"},
			{640, 480, 0, "640-auto"}, // GUI 320x240, the narrowest the game allows
			{1920, 1080, 0, "large-auto"},
			{1920, 1080, 2, "large-gui2"},
	};
	private final String server;
	private int step;
	private int sub;
	private int size;

	FitShots(String server) {
		this.server = server;
	}

	private static void log(String what, Object... args) {
		SwoopCore.LOG.info("SWOOP-FIT " + what, args);
	}

	private static void resize(Minecraft client, int w, int h, int scale) {
		Opts.setGuiScale(scale);
		//? if >=1.17 {
		Mc.window().setWindowed(w, h);
		//?}
		//? if >=26 {
		client.resizeGui();
		//?} else if >=1.14 {
		/*client.resizeDisplay();
		*///?}
	}

	private static void clearToasts(Minecraft client) {
		Mc.clearToasts();
	}

	/** A vanilla notice several lines tall, like "Chat messages can't be verified". */
	private static void vanillaToast(Minecraft client) {
		Component title = Mc.text("Vanilla notice, several lines");
		Component text = Mc.text("A vanilla toast taller than one slot, to check that the toasts below it stay in their own slots");
		//? if >=1.20.3 {
		Mc.addToast(new SystemToast(SystemToast.SystemToastId.PERIODIC_NOTIFICATION, title, text));
		//?} else if >=1.18 {
		/*client.getToasts().addToast(SystemToast.multiline(client, SystemToast.SystemToastIds.PERIODIC_NOTIFICATION, title, text));
		*///?} else if >=1.16 {
		/*client.getToasts().addToast(SystemToast.multiline(client, SystemToast.SystemToastIds.TUTORIAL_HINT, title, text));
		*///?} else {
		/*client.getToasts().addToast(new SystemToast(SystemToast.SystemToastIds.TUTORIAL_HINT, title, text));
		*///?}
	}

	private static HudModule module(String id) {
		for (HudModule m : Hud.all()) {
			if (m.id().equals(id)) {
				return m;
			}
		}
		throw new IllegalStateException("no HUD module " + id);
	}

	private static void resetHud() {
		for (HudModule m : Hud.all()) {
			m.resetLayout();
		}
		SwoopCore.saveConfig();
	}

	private static int bar() {
		return ((HudEditorScreen) Mc.screen()).debugButton("Done")[1];
	}

	/** Waits {@code ticks} ticks in this step; true once they've passed. */
	private boolean waited(int ticks) {
		if (sub++ < ticks) {
			step--;
			return false;
		}
		sub = 0;
		return true;
	}

	/** "" to go on after a few ticks, "." on the next tick, a shot name to capture, null when done. */
	String tick(Minecraft client) {
		switch (step++) {
			case 0:
				resetHud();
				Shortcuts.run(new TitleScreen(), new MenuItem("dev", MenuItem.Kind.JOIN_SERVER, server, "Dev", false, false, "server"));
				sub = 0;
				return "";
			case 1:
				if (client.player == null) {
					step--;
					return ".";
				}
				if (!waited(40)) {
					return ".";
				}
				if (Mc.screen() != null) {
					Mc.setScreen(null);
				}
				for (String c : new String[] {"gamemode creative", "difficulty peaceful", "time set 6000"}) {
					Mc.command(c);
				}
				return "";
			case 2:
				// The join's own toasts (chat can't be verified, the server's profile hint) go first.
				if (!waited(260)) {
					return ".";
				}
				clearToasts(client);
				return "";
			// ---- notices at each size ----
			case 3: {
				Object[] s = SIZES[size];
				resize(client, (Integer) s[0], (Integer) s[1], (Integer) s[2]);
				return "";
			}
			case 4:
				if (!waited(20)) {
					return ".";
				}
				clearToasts(client);
				// Swoop (two slots), vanilla several lines tall (two slots), Swoop with a title only
				// (one slot, last): without the slot fix the vanilla toast sat over the last one.
				Toasts.show("Profile: Building", "Suggested by averyveryveryverylongservername.example.net", 9000);
				return ".";
			case 5:
				if (!waited(3)) { // Swoop's notice reaches the toast list on the next tick
					return ".";
				}
				vanillaToast(client);
				return ".";
			case 6:
				if (!waited(3)) {
					return ".";
				}
				Toasts.show("Server rules changed for this world", "", 9000);
				return ".";
			case 7:
				if (!waited(50)) { // past the slide in
					return ".";
				}
				log("size {} window {}x{} gui {}x{} scale {}", SIZES[size][3], Mc.window().getWidth(), Mc.window().getHeight(),
						Mc.guiWidth(), Mc.guiHeight(), Mc.guiScale());
				return "toasts-" + SIZES[size][3];
			case 8:
				clearToasts(client);
				if (++size < SIZES.length) {
					step = 3;
				}
				return "";
			// ---- HUD defaults in play, edit mode ----
			case 9:
				resize(client, 854, 480, 0);
				Tweaks.toggleSprint.setUserEnabled(true);
				//? if >=1.15 {
				client.options.keySprint.setDown(true);
				//?}
				for (int i = 0; i < 6; i++) {
					Mc.command("time set " + (6000 + i));
				}
				return "";
			case 10:
				if (!waited(20)) {
					return ".";
				}
				// Status beside the chat (lines from the commands) and the hotbar.
				log("sprint status {}", Tweaks.status(client));
				return "hud-defaults";
			case 11:
				Mc.setScreen(null);
				resize(client, 1024, 768, 0); // GUI 341x256: the hotbar reaches x 79
				return "";
			case 12:
				if (!waited(20)) {
					return ".";
				}
				return "hud-defaults-1024";
			case 13:
				resize(client, 854, 480, 0);
				//? if >=1.15 {
				client.options.keySprint.setDown(false);
				//?}
				return "";
			case 14:
				if (!waited(10)) {
					return ".";
				}
				SwoopCore.openMenu(client); // edit mode
				return "";
			case 15:
				if (!waited(100)) { // the hint has faded
					return ".";
				}
				return "edit-defaults";
			case 16:
				// An element in the bottom left, under the bar, with the top edge taken (FPS, CPS):
				// the bar rises just above it (armour moved up out of that band first).
				module("sprintstatus").y.set(1.0);
				module("armor").y.set(0.45);
				SwoopCore.saveConfig();
				return "";
			case 17:
				if (!waited(20)) {
					return ".";
				}
				log("bar (Done's centre y) with status at the bottom: {} of {}", bar(), Mc.guiHeight());
				return "edit-bar-raised";
			case 18:
				// The top edge clear: the bar goes there.
				for (String id : new String[] {"fps", "cps", "coords", "potions"}) {
					module(id).y.set(0.5);
				}
				SwoopCore.saveConfig();
				return "";
			case 19:
				if (!waited(20)) {
					return ".";
				}
				log("bar with the top clear: {}", bar());
				return "edit-bar-top";
			case 20:
				// Nowhere clear for the bar: the elements under it are drawn over it.
				resetHud();
				module("sprintstatus").y.set(1.0);
				module("cps").y.set(0.6);
				module("keystrokes").y.set(1.0);
				SwoopCore.saveConfig();
				return "";
			case 21:
				if (!waited(20)) {
					return ".";
				}
				log("bar with no clear place: {}", bar());
				return "edit-bar-over";
			case 22:
				resetHud();
				Mc.setScreen(null);
				return "";
			default:
				return null;
		}
	}
}
