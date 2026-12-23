package com.swoopclient.mc.dev;

import com.swoopclient.common.waypoints.Waypoint;
import com.swoopclient.common.waypoints.WaypointStore;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.hud.StyleKind;
import com.swoopclient.mc.menus.Pictures;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import com.swoopclient.mc.waypoints.Waypoints;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.client.server.IntegratedServer;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;

/**
 * Dev builds only ({@code SWOOP_HUD_PIXELS=<dir>}): checks that drawing the HUD retained
 * ({@link Gfx#retain}: kept text layouts, glyph runs and batched rectangles) gives the same
 * picture as drawing it the plain way. Opens the benchmark's saved world ("swoop-bench", left
 * by scripts/bench-modern.sh in the instance), gives the player armour and effects, adds a
 * waypoint, then for every HUD style and label position captures the frame drawn plain, then
 * retained, then plain again. Pixels that differ between the two plain frames (the world moving,
 * a number ticking) are left out; of the others, any change inside a HUD element, or a change of
 * more than 2 in a channel anywhere else, is a failure. Logs "SWOOP-HUDPIX ..." per case and a summary, writes the first case's frames as
 * PPM images to the directory, and quits. Sends no input.
 */
public final class HudPixelCheck {
	private static final String DIR = System.getenv("SWOOP_HUD_PIXELS");
	private static final String[] LABELS = {"before", "hidden"};
	/** Frames each way is held before it is captured (the capture may see the previous frame). */
	private static final int HOLD = 4;

	private static int stage;
	private static int ticks;
	private static int caseIndex;
	private static int frame;
	private static int[] plain1;
	private static int[] retained;
	private static int pending;
	private static int failures;
	private static int compared;
	private static final List<String> RESULTS = new ArrayList<>();
	private static String savedKind;
	private static Boolean savedLabel;
	private static Waypoint waypoint;

	private HudPixelCheck() {
	}

	public static boolean active() {
		return DIR != null;
	}

	/** Every client tick: opens the world and sets the scene up. */
	public static void tick(Minecraft client) {
		if (DIR == null) {
			return;
		}
		client.options.pauseOnLostFocus = false;
		ticks++;
		if (stage == 0 && Mc.screen() instanceof TitleScreen && ticks > 40) {
			stage = 1;
			ticks = 0;
			log("opening swoop-bench");
			//? if >=1.20.5 {
			client.createWorldOpenFlows().openWorld("swoop-bench", () -> client.stop());
			//?} else if >=1.20.3 {
			/*client.createWorldOpenFlows().checkForBackupAndLoad("swoop-bench", () -> client.stop());
			*///?} else if >=1.19 {
			/*client.createWorldOpenFlows().loadLevel(Mc.screen(), "swoop-bench");
			*///?} else if >=1.16 {
			/*client.loadLevel("swoop-bench");
			*///?} else {
			/*client.selectLevel("swoop-bench", "swoop-bench", null);
			*///?}
		} else if (stage == 1 && client.player != null && client.level != null && client.getSingleplayerServer() != null) {
			stage = 2;
			ticks = 0;
			IntegratedServer server = client.getSingleplayerServer();
			String name = client.player.getScoreboardName();
			String[] cmds = {
					"effect give " + name + " minecraft:speed 900 1",
					"effect give " + name + " minecraft:strength 600 0",
					"item replace entity " + name + " armor.head with minecraft:diamond_helmet",
					"item replace entity " + name + " armor.chest with minecraft:iron_chestplate",
					"item replace entity " + name + " armor.feet with minecraft:golden_boots",
			};
			//? if >=1.14 {
			server.execute(() -> {
				for (String c : cmds) {
					//? if >=1.19 {
					server.getCommands().performPrefixedCommand(server.createCommandSourceStack(), c);
					//?} else {
					/*server.getCommands().performCommand(server.createCommandSourceStack(), c);
					*///?}
				}
			});
			//?} else {
			/*SwoopCore.LOG.info("HUD pixel check: no effect or armour commands on 1.13 ({})", cmds.length);
			*///?}
			// Look up into the clear sky (the far terrain shimmers from frame to frame), with a
			// waypoint up ahead, so its label and beam are in the picture.
			Mc.setRotation(client.player, Mc.yaw(client.player), -45);
			client.player.xRotO = -45;
			String scope = Waypoints.scope(client);
			if (scope != null) {
				double yaw = Math.toRadians(Mc.yaw(client.player));
				int x = (int) Math.floor(Mc.x(client.player) - Math.sin(yaw) * 12);
				int z = (int) Math.floor(Mc.z(client.player) + Math.cos(yaw) * 12);
				waypoint = WaypointStore.create("Check", x, (int) (Mc.y(client.player) + client.player.getEyeHeight()) + 11, z, 0x55AAFF);
				Waypoints.store().put(scope, waypoint);
			}
			for (com.swoopclient.common.Module m : SwoopCore.MODULES.all()) {
				if (m.id().equals("clock") || m.id().equals("ping") || m.id().equals("combo") || m.id().equals("reach")) {
					m.setUserEnabled(true);
				}
			}
			savedKind = Hud.STYLE.settings.kind.get();
			savedLabel = Hud.STYLE.settings.showLabel.get();
		} else if (stage == 2 && ticks > 200) {
			stage = 3; // chunks around are in: start comparing (render thread, per frame)
			//? if >=26.4 {
			for (String line : new String[] {"Plain chat", "\u00a7aGreen, \u00a7lbold\u00a7r, \u00a7oitalic\u00a7r and \u00a7nunderlined", "\u00e4\u00f6\u00fc \u4f60\u597d \u2603"}) {
				client.player.sendSystemMessage(net.minecraft.network.chat.Component.literal(line)); // in the picture too
			}
			//?}
			setCase(0);
		}
	}

	/** Cases: every style and label position, the F3 screen (26.4 on), then one control with retained text nudged. */
	private static final int STYLES = StyleKind.values().length * LABELS.length;
	//? if >=26.4 {
	private static final int CASES = STYLES + 2;
	//?} else {
	/*private static final int CASES = STYLES + 1;
	*///?}

	private static boolean f3() {
		return caseIndex >= STYLES && !control();
	}

	/** Whether the F3 case is on, where the HUD itself draws nothing. */
	public static boolean checkingF3() {
		return DIR != null && stage == 3 && f3();
	}

	private static boolean control() {
		return caseIndex == CASES - 1;
	}

	private static void setCase(int i) {
		caseIndex = i;
		StyleKind[] kinds = StyleKind.values();
		int c = Math.min(i, STYLES - 1);
		//? if >=26.4 {
		Mc.client().debugEntries.setOverlayVisible(f3());
		//?}
		Hud.STYLE.settings.kind.set(kinds[c / LABELS.length].id);
		Hud.STYLE.settings.showLabel.set(!"hidden".equals(LABELS[c % LABELS.length]));
		frame = 0;
	}

	/** Every HUD frame, before it is drawn: plain, retained, plain, capturing each. */
	public static void frame() {
		if (DIR == null || stage != 3) {
			return;
		}
		if (pending > 0) {
			Gfx.devPlain = true; // waiting for captures: no more frames counted
			return;
		}
		frame++;
		int phase = (frame - 1) / HOLD; // 0 plain, 1 retained, 2 plain
		Gfx.devPlain = phase != 1;
		Gfx.devNudge = phase == 1 && control();
		if (frame % HOLD != 0) {
			return;
		}
		if (phase == 0) {
			hudRects();
		}
		pending++;
		final int p = phase;
		Pictures.captureFrame(1, px -> {
			pending--;
			if (p == 0) {
				plain1 = px;
			} else if (p == 1) {
				retained = px;
			} else {
				finishCase(px);
			}
		});
	}

	/** HUD elements' rectangles in frame pixels (x0, y0, x1, y1), 2 GUI pixels larger all round. */
	private static final List<int[]> RECTS = new ArrayList<>();

	private static void hudRects() {
		RECTS.clear();
		if (f3()) {
			return; // the HUD is hidden: the F3 text counts with the rest of the frame
		}
		Minecraft client = Mc.client();
		double k = Mc.window().getGuiScale();
		int w = Mc.guiWidth();
		int h = Mc.guiHeight();
		for (com.swoopclient.mc.hud.HudModule m : Hud.all()) {
			if (!m.isActive() || !m.hasContent(client)) {
				continue;
			}
			float l = m.left(client, w, false);
			float t = m.top(client, h, false);
			RECTS.add(new int[] {(int) Math.floor((l - 2) * k), (int) Math.floor((t - 2) * k),
					(int) Math.ceil((l + m.scaledWidth(client, false) + 2) * k), (int) Math.ceil((t + m.scaledHeight(client, false) + 2) * k)});
		}
	}

	private static boolean inHud(int x, int y) {
		for (int[] r : RECTS) {
			if (x >= r[0] && y >= r[1] && x < r[2] && y < r[3]) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Inside the HUD's rectangles any change counts; elsewhere (the waypoint, the world) only a
	 * change of more than 2 in a channel, since the far terrain shimmers by one level now and then.
	 */
	private static void finishCase(int[] plain2) {
		int c = Math.min(caseIndex, STYLES - 1);
		StyleKind kind = StyleKind.values()[c / LABELS.length];
		String label = control() ? "control" : f3() ? "f3" : LABELS[c % LABELS.length];
		int stable = 0;
		int diff = 0;
		int changed = 0;
		int hud = 0;
		int fw = plain1[0];
		for (int i = 2; i < plain1.length && i < plain2.length && i < retained.length; i++) {
			if (plain1[i] != plain2[i]) {
				changed++;
				continue;
			}
			stable++;
			int a = plain1[i];
			int b = retained[i];
			if (a == b) {
				continue;
			}
			int x = (i - 2) % fw;
			int y = (i - 2) / fw;
			if (inHud(x, y)) {
				hud++;
				diff++;
			} else if (Math.abs((a >> 16 & 255) - (b >> 16 & 255)) > 2 || Math.abs((a >> 8 & 255) - (b >> 8 & 255)) > 2
					|| Math.abs((a & 255) - (b & 255)) > 2) {
				diff++;
			}
		}
		if (control()) {
			// The nudged text must show up, or the check can't see anything.
			if (hud == 0) {
				failures++;
				log("control: the nudged text was not detected");
			}
		} else if (diff > 0) {
			failures++;
			write("fail-" + kind.id + "-" + label, plain1, retained);
		}
		if (caseIndex == 0) {
			write("first-" + kind.id + "-" + label, plain1, retained);
		}
		String line = "kind=" + kind.id + " label=" + label + " stable=" + stable + " moving=" + changed + " diff=" + diff
				+ " (hud " + hud + ", " + RECTS.size() + " elements)";
		RESULTS.add(line);
		log(line);
		if (!control()) {
			compared++;
		}
		if (caseIndex + 1 < CASES) {
			setCase(caseIndex + 1);
			return;
		}
		stage = 4;
		Gfx.devPlain = false;
		Gfx.devNudge = false;
		Hud.STYLE.settings.kind.set(savedKind);
		Hud.STYLE.settings.showLabel.set(savedLabel);
		if (waypoint != null && Waypoints.scope(Mc.client()) != null) {
			Waypoints.store().remove(Waypoints.scope(Mc.client()), waypoint.id());
		}
		log("summary cases=" + compared + " failures=" + failures);
		try {
			Files.write(new File(DIR, "hudpix.txt").toPath(), RESULTS);
		} catch (IOException e) {
			log("could not write results: " + e);
		}
		Mc.client().stop();
	}

	/** Both frames side by side as a binary PPM (plain left, retained right). */
	private static void write(String name, int[] a, int[] b) {
		int w = a[0];
		int h = a[1];
		byte[] head = ("P6\n" + (2 * w) + " " + h + "\n255\n").getBytes(java.nio.charset.StandardCharsets.US_ASCII);
		byte[] out = new byte[head.length + 2 * w * h * 3];
		System.arraycopy(head, 0, out, 0, head.length);
		int o = head.length;
		for (int y = 0; y < h; y++) {
			for (int side = 0; side < 2; side++) {
				int[] src = side == 0 ? a : b;
				for (int x = 0; x < w; x++) {
					int c = src[2 + y * w + x];
					out[o++] = (byte) (c >> 16);
					out[o++] = (byte) (c >> 8);
					out[o++] = (byte) c;
				}
			}
		}
		try {
			new File(DIR).mkdirs();
			Files.write(new File(DIR, name + ".ppm").toPath(), out);
		} catch (IOException e) {
			log("could not write " + name + ": " + e);
		}
	}

	private static void log(String s) {
		SwoopCore.LOG.info("SWOOP-HUDPIX {}", s);
	}
}
