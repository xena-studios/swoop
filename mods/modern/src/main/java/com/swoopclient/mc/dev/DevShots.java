package com.swoopclient.mc.dev;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.common.Category;
import com.swoopclient.common.UiTheme;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.gui.Theme;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;

/**
 * Dev builds only: a scripted walk through Swoop's screens for visual checks, with no OS input.
 * {@code SWOOP_MODERN_SHOTS=menus} visits the settings and HUD editor from the title screen;
 * {@code =hud} waits until you're in a world (join with --server) and shows every HUD module.
 * Each step logs "SWOOP-SHOT <name>" when it's ready; scripts/modern-shots.sh captures the
 * game's window (by PID) on that line. The game quits at the end.
 * {@code =api} is for a server running Swoop Beacon: it captures the HUD (with the server's
 * notification toast) and the HUD settings with the server's blocked modules, and logs what
 * the server sent. {@code =cosmetics:host:port} walks Swoop's cape and wings ({@link CosmeticsShots}).
 * {@code =gallery} (or {@code SWOOP_GALLERY} set) shows every shared piece of the interface in
 * every style ({@link GalleryShots}). {@code =listing:host:port} takes the screenshots for Swoop's
 * pages on Modrinth ({@link ListingShots}).
 */
public final class DevShots {
	/** {@code SWOOP_GALLERY} on its own is the gallery walk ({@link GalleryShots}). */
	private static final String RAW = System.getenv("SWOOP_MODERN_SHOTS") != null ? System.getenv("SWOOP_MODERN_SHOTS")
			: System.getenv("SWOOP_GALLERY") != null ? "gallery" : null;
	/** "layouts:host:port" carries the server to join after the title-screen shots. */
	private static final String MODE = RAW == null ? null : RAW.contains(":") ? RAW.substring(0, RAW.indexOf(':')) : RAW;
	private static LayoutShots layouts;
	private static TweaksShots tweaks;
	private static FpsShots fpsShots;
	private static WaypointShots waypointShots;
	private static SkinsShots skinsShots;
	private static CosmeticsShots cosmeticsShots;
	private static LocalSkinShots localSkinShots;
	private static RShiftShots rshiftShots;
	private static PolishShots polishShots;
	private static FitShots fitShots;
	private static GalleryShots galleryShots;
	private static ListingShots listingShots;
	/** Runs every tick while a walk needs it (also while a shot waits to be captured). */
	static Runnable during;
	private static String layoutShot;
	private static boolean startupShot;
	private static int step;
	private static int wait = 60;
	/** The shot waiting for the capture script's acknowledgement (see modern-shots.sh). */
	private static String pending;
	private static int pendingTicks;

	private DevShots() {
	}

	/** A scripted check is running (the window then opens without taking focus). */
	public static boolean active() {
		return MODE != null;
	}

	public static void tick(Minecraft client) {
		if (MODE == null) {
			return;
		}
		// Unfocused test windows would pause the game and cover the HUD with the pause menu.
		client.options.pauseOnLostFocus = false;
		if (!"layouts".equals(MODE) && Mc.screen() instanceof net.minecraft.client.gui.screens.PauseScreen) {
			Mc.setScreen(null);
		}
		if (tweaks != null && tweaks.during != null && client.player != null) {
			tweaks.during.run();
		}
		if (during != null && client.player != null) {
			during.run();
		}
		if (pending != null) {
			if (!acked(pending) && ++pendingTicks < 600) {
				return; // hold this screen until it's captured (or 30 s pass)
			}
			pending = null;
		}
		if (Mc.screen() instanceof net.minecraft.client.gui.screens.DeathScreen && client.player != null) {
			client.player.respawn(); // test servers can have mobs
			Mc.setScreen(null);
		}
		if (Mc.screen() instanceof net.minecraft.client.gui.screens.DisconnectedScreen) {
			//? if >=1.14 {
			SwoopCore.LOG.info("SWOOP-SHOT done (disconnected: {})", Mc.screen().getNarrationMessage()
					//? if >=1.17 {
					.getString()
					//?}
					);
			//?} else {
			/*SwoopCore.LOG.info("SWOOP-SHOT done (disconnected)");
			*///?}
			client.stop(); // a failed join would otherwise wait forever
			return;
		}
		if (wait > 0) {
			wait--;
			return;
		}
		if ("menus".equals(MODE)) {
			menus(client);
		} else if ("hud".equals(MODE)) {
			hud(client);
		} else if ("api".equals(MODE)) {
			api(client);
		} else if ("layouts".equals(MODE)) {
			layouts(client);
		} else if ("tweaks".equals(MODE)) {
			tweaks(client);
		} else if ("waypoints".equals(MODE)) {
			waypoints(client);
		} else if ("skins".equals(MODE)) {
			skins(client);
		} else if ("cosmetics".equals(MODE)) {
			cosmetics(client);
		} else if ("localskin".equals(MODE) || "localskin-other".equals(MODE)) {
			localSkin(client);
		} else if ("rshift".equals(MODE)) {
			rshift(client);
		} else if ("polish".equals(MODE)) {
			polish(client);
		} else if ("fit".equals(MODE)) {
			fit(client);
		} else if ("gallery".equals(MODE)) {
			gallery(client);
		} else if ("listing".equals(MODE)) {
			listing(client);
		} else if ("modlist".equals(MODE)) {
			modList(client);
		} else if ("fps".equals(MODE)) {
			if (fpsShots == null) {
				fpsShots = new FpsShots();
			}
			if (!fpsShots.tick(client)) {
				SwoopCore.LOG.info("SWOOP-SHOT done");
				client.stop();
			}
		}
	}

	/**
	 * Forge only: opens Swoop's settings the way the mods screen's Config button does (through the
	 * config screen Swoop Core registered with Forge), from the title screen.
	 */
	private static void modList(Minecraft client) {
		if (Mc.loading() || (step == 0 && !(Mc.screen() instanceof TitleScreen))) {
			return;
		}
		switch (step) {
			case 0:
				try {
					Object screen = Class.forName("com.swoopclient.mc.dev.forge.ForgeConfigButton").getMethod("open").invoke(null);
					SwoopCore.LOG.info("SWOOP-MODLIST config screen: {}", screen);
				} catch (ReflectiveOperationException e) {
					SwoopCore.LOG.info("SWOOP-MODLIST no config screen: {}", e);
				}
				step++;
				wait = 30;
				break;
			case 1:
				shot("modlist-config", 10);
				break;
			default:
				SwoopCore.LOG.info("SWOOP-SHOT done");
				client.stop();
		}
	}

	/** Where a player stands on the test servers' flat worlds (y=4 before 1.18's deeper worlds). */
	//? if >=1.18 {
	static final int GROUND = -60;
	//?} else {
	/*static final int GROUND = 4;
	*///?}

	/** Camera view: 0 first person, 1 third person behind, 2 third person in front (F5 order). */
	static void camera(Minecraft client, int view) {
		//? if >=1.16 {
		client.options.setCameraType(net.minecraft.client.CameraType.values()[view]);
		//?} else {
		/*client.options.thirdPersonView = view;
		*///?}
	}

	private static void shot(String name, int nextWaitTicks) {
		SwoopCore.LOG.info("SWOOP-SHOT {}", name);
		step++;
		pending = name;
		pendingTicks = 0;
		wait = nextWaitTicks;
	}

	/** modern-shots.sh writes the shot's name to swoop-shots.ack in the game folder once captured. */
	private static boolean acked(String name) {
		try {
			java.io.File f = new java.io.File(Mc.client().gameDirectory, "swoop-shots.ack");
			return f.isFile() && new String(java.nio.file.Files.readAllBytes(f.toPath()), "UTF-8").trim().equals(name);
		} catch (Exception e) {
			return false;
		}
	}

	private static void menus(Minecraft client) {
		if (Mc.loading() || (step == 0 && !(Mc.screen() instanceof TitleScreen))) {
			return; // still loading
		}
		// A resource reload can put the title screen back over ours: reopen it.
		boolean wantsSettings = (step >= 2 && step <= 5) || step == 50;
		if (wantsSettings && !(Mc.screen() instanceof SwoopSettingsScreen)) {
			Mc.setScreen(new SwoopSettingsScreen(new TitleScreen()));
			if (step >= 4) {
				((SwoopSettingsScreen) Mc.screen()).debugTab(step == 50 ? Category.QOL : Category.HUD);
			}
			wait = 30;
			return;
		}
		switch (step) {
			case 0:
				Theme.set(UiTheme.SWOOP);
				shot("title", 30);
				break;
			case 1:
				Mc.setScreen(new SwoopSettingsScreen(Mc.screen()));
				step++;
				wait = 30;
				break;
			case 2:
				shot("settings-swoop", 10);
				break;
			case 3:
				((SwoopSettingsScreen) Mc.screen()).debugTab(Category.HUD);
				((SwoopSettingsScreen) Mc.screen()).debugExpand(Hud.FPS);
				step++;
				wait = 30;
				break;
			case 4:
				shot("settings-hud", 10);
				break;
			case 5:
				((SwoopSettingsScreen) Mc.screen()).debugTab(Category.QOL);
				step = 50;
				wait = 30;
				break;
			case 50:
				shot("settings-qol", 10);
				step = 5 + 100;
				break;
			case 105:
				Mc.setScreen(new HudEditorScreen(new TitleScreen()));
				step++;
				wait = 30;
				break;
			case 106:
				shot("editor", 10);
				step = 7;
				break;
			case 7:
				if (!(Mc.screen() instanceof HudEditorScreen)) {
					SwoopCore.LOG.info("SWOOP-SHOT note: {} replaced the editor; reopening", Mc.screen());
					Mc.setScreen(new HudEditorScreen(new TitleScreen()));
					wait = 30;
					break;
				}
				((HudEditorScreen) Mc.screen()).debugPick(null);
				step++;
				wait = 30;
				break;
			case 8:
				shot("editor-styles", 10);
				break;
			case 9:
				Theme.set(UiTheme.CLASSIC);
				Mc.setScreen(new SwoopSettingsScreen(new TitleScreen()));
				step++;
				wait = 30;
				break;
			case 10:
				shot("settings-classic", 10);
				break;
			case 11:
				Theme.set(UiTheme.SWOOP);
				Mc.setScreen(new SwoopSettingsScreen(new TitleScreen()));
				((SwoopSettingsScreen) Mc.screen()).debugSection(SwoopSettingsScreen.Section.PREFERENCES);
				step++;
				wait = 30;
				break;
			case 12:
				shot("settings-prefs", 10);
				break;
			case 13:
				// The Pixel style: the same screens, chunky.
				Theme.set(UiTheme.PIXEL);
				Mc.setScreen(new SwoopSettingsScreen(new TitleScreen()));
				step++;
				wait = 30;
				break;
			case 14:
				shot("settings-pixel", 10);
				break;
			case 15:
				Mc.setScreen(new TitleScreen());
				step++;
				wait = 40;
				break;
			case 16:
				shot("title-pixel", 10);
				break;
			default:
				Theme.set(UiTheme.SWOOP);
				SwoopCore.LOG.info("SWOOP-SHOT done");
				client.stop();
		}
	}

	private static void polish(Minecraft client) {
		if (polishShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			polishShots = new PolishShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = polishShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (s.equals(".")) {
			wait = 0;
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 10;
		} else {
			wait = 8;
		}
	}

	private static void fit(Minecraft client) {
		if (fitShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			fitShots = new FitShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = fitShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (s.equals(".")) {
			wait = 0;
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 10;
		} else {
			wait = 8;
		}
	}

	private static void gallery(Minecraft client) {
		if (galleryShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			galleryShots = new GalleryShots();
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = galleryShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (s.equals(".")) {
			wait = 0;
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 2;
		} else {
			wait = 8;
		}
	}

	private static void listing(Minecraft client) {
		if (listingShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			listingShots = new ListingShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			ListingShots.save(client, layoutShot);
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = listingShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 20;
		} else {
			wait = 8;
		}
	}

	private static void rshift(Minecraft client) {
		if (rshiftShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			rshiftShots = new RShiftShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = rshiftShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (s.equals(".")) {
			wait = 0;
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 10;
		} else {
			wait = 8;
		}
	}

	private static void skins(Minecraft client) {
		if (skinsShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			skinsShots = new SkinsShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = skinsShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 10;
		} else {
			wait = 0;
		}
	}

	private static void cosmetics(Minecraft client) {
		if (cosmeticsShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			cosmeticsShots = new CosmeticsShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = cosmeticsShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 10;
		} else {
			wait = 0;
		}
	}

	private static void localSkin(Minecraft client) {
		if (localSkinShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			localSkinShots = new LocalSkinShots(RAW.substring(RAW.indexOf(':') + 1), "localskin-other".equals(MODE));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = localSkinShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 10;
		} else {
			wait = 0;
		}
	}

	private static void waypoints(Minecraft client) {
		if (waypointShots == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			waypointShots = new WaypointShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = waypointShots.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 20;
		} else {
			wait = 2;
		}
	}

	private static void tweaks(Minecraft client) {
		if (tweaks == null) {
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return;
			}
			tweaks = new TweaksShots(RAW.substring(RAW.indexOf(':') + 1));
		}
		if (layoutShot != null) {
			shot(layoutShot, 2);
			layoutShot = null;
			return;
		}
		String s = tweaks.tick(client);
		if (s == null) {
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 20;
		} else {
			wait = 2;
		}
	}

	private static void layouts(Minecraft client) {
		if (layouts == null) {
			if (Mc.loading() && !startupShot) {
				startupShot = true;
				shot("startup", 2); // Swoop's loading overlay, while the game starts
				return;
			}
			if (Mc.loading() || !(Mc.screen() instanceof TitleScreen)) {
				return; // still loading
			}
			layouts = new LayoutShots(RAW.contains(":") ? RAW.substring(RAW.indexOf(':') + 1) : null);
		}
		if (layoutShot != null) {
			shot(layoutShot, 2); // the screen has had time to draw (and finish its entrance)
			layoutShot = null;
			return;
		}
		String s = layouts.tick(client);
		if (s == null) {
			Theme.set(UiTheme.SWOOP);
			SwoopCore.LOG.info("SWOOP-SHOT done");
			client.stop();
		} else if (s.startsWith("!")) {
			shot(s.substring(1), 2); // now: it won't last
		} else if (!s.isEmpty()) {
			layoutShot = s;
			wait = 25;
		} else {
			wait = 2;
		}
	}

	private static void hud(Minecraft client) {
		if (step == 0 && (client.player == null || Mc.screen() != null)) {
			return; // not in a world yet
		}
		switch (step) {
			case 0:
				for (HudModule m : Hud.all()) {
					m.resetLayout();
					m.setUserEnabled(true);
				}
				// Something for the counting elements to count (when the player is an operator).
				Mc.command("give @s arrow 70");
				step++;
				wait = 20;
				break;
			case 1:
				Mc.command("give @s totem_of_undying 2");
				com.swoopclient.common.hud.Stopwatch.INSTANCE.press(System.nanoTime() / 1000000L);
				step++;
				wait = 60;
				break;
			case 2:
				shot("hud-all", 10);
				break;
			case 3:
				Mc.setScreen(new HudEditorScreen(null));
				step++;
				wait = 30;
				break;
			case 4:
				shot("hud-editor", 10);
				break;
			default:
				SwoopCore.LOG.info("SWOOP-SHOT done");
				client.stop();
		}
	}

	private static void api(Minecraft client) {
		if (step == 0 && (client.player == null || Mc.screen() != null)) {
			return; // not in a world yet
		}
		switch (step) {
			case 0:
				step++;
				wait = 60; // the walk script sends /swoop notify after the join (or the player does, when opped)
				if (System.getenv("SWOOP_SHOTS_NOTIFY") != null) {
					Mc.command("swoop notify @s Server notice|Sent with /swoop notify from the test server");
				}
				break;
			case 1:
				StringBuilder blocked = new StringBuilder();
				for (HudModule m : Hud.all()) {
					if (m.isBlockedByServer()) {
						blocked.append(m.id()).append(' ');
					}
				}
				SwoopCore.LOG.info("SWOOP-API blocked=[{}] waypoints={}", blocked.toString().trim(),
						com.swoopclient.mc.serverapi.ServerApiClient.waypoints().all().size());
				shot("api-hud", 10);
				break;
			case 2:
				Mc.setScreen(new SwoopSettingsScreen(null));
				((SwoopSettingsScreen) Mc.screen()).debugTab(Category.HUD);
				step++;
				wait = 30;
				break;
			case 3:
				shot("api-settings", 10);
				break;
			default:
				SwoopCore.LOG.info("SWOOP-SHOT done");
				client.stop();
		}
	}
}
