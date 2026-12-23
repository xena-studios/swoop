package com.swoopclient.mc.perf.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.util.ScreenshotUtils;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;

/**
 * Development only (left out of release jars). The bits of the dev drivers the benchmark needs, and
 * a short walk of the performance settings: with {@code SWOOP_PERF_SHOTS=1} it waits for the title
 * screen, opens Swoop's settings on the Performance section ({@code screenshots/perf-settings.png}),
 * turns entity culling off and on again, checking swoop.json each time, and quits. No OS input.
 */
public final class PerfShots {
	public static final boolean ENABLED = "1".equals(System.getenv("SWOOP_PERF_SHOTS"));
	private static int ticks;
	private static int step;

	private PerfShots() {
	}

	public static void tick(MinecraftClient c) {
		ticks++;
		c.options.pauseOnLostFocus = false;
		switch (step) {
			case 0:
				if (c.currentScreen instanceof TitleScreen || c.currentScreen != null && c.world == null
						&& c.currentScreen.getClass().getSimpleName().endsWith("TitleScreen")) {
					if (ticks > 60) {
						next();
					}
				} else {
					ticks = 0;
				}
				break;
			case 1:
				c.setScreen(new SwoopSettingsScreen(c.currentScreen, Category.PERFORMANCE));
				next();
				break;
			case 2:
				if (ticks == 30) {
					save(c, "perf-settings");
					log("states " + states());
					toggle();
					toggle();
				}
				if (ticks == 40) {
					log("done");
					c.scheduleStop();
					next();
				}
				break;
			default:
				break;
		}
	}

	private static void next() {
		step++;
		ticks = 0;
	}

	private static String states() {
		StringBuilder b = new StringBuilder();
		for (Module m : SwoopCore.MODULES.in(Category.PERFORMANCE)) {
			b.append(m.id()).append('=').append(m.isActive() ? "on" : m.providedBy() != null ? "provided by " + m.providedBy() : "off").append(' ');
		}
		return b.toString().trim();
	}

	/** Turns entity culling over as its switch does, and says what swoop.json has then. */
	private static void toggle() {
		Module m = SwoopCore.MODULES.get("perf.entityculling");
		m.setUserEnabled(!m.isUserEnabled());
		SwoopCore.saveConfig();
		String file;
		try {
			String text = new String(java.nio.file.Files.readAllBytes(SwoopCore.config().file().toPath()), "UTF-8");
			file = String.valueOf(new com.google.gson.JsonParser().parse(text).getAsJsonObject().getAsJsonObject("modules").getAsJsonObject(m.id()));
		} catch (Exception e) {
			file = "unreadable (" + e + ")";
		}
		log("toggled: " + states() + " | file " + file);
	}

	private static void log(String msg) {
		SwoopCore.LOGGER.info("[perfshots] {}", msg);
	}

	/** Saves the current frame to screenshots/<file>.png. */
	public static void save(MinecraftClient c, String file) {
		String name = file.endsWith(".png") ? file : file + ".png";
		//? if >=1.9 {
		/*ScreenshotUtils.method_12154(c.runDirectory, name, c.width, c.height, c.getFramebuffer());
		*///?} else {
		ScreenshotUtils.saveScreenshot(c.runDirectory, name, c.width, c.height, c.getFramebuffer());
		//?}
	}

	public static void clearChat(MinecraftClient c) {
		//? if >=1.11 {
		/*c.inGameHud.getChatHud().clear(false);
		*///?} else {
		c.inGameHud.getChatHud().clear();
		//?}
	}

	/** A singleplayer world: creative unless `survival`. */
	public static LevelInfo world(long seed, boolean survival, boolean structures, LevelGeneratorType type) {
		//? if >=1.10 || <1.8.2 {
		/*return new LevelInfo(seed, survival ? net.minecraft.world.GameMode.SURVIVAL : net.minecraft.world.GameMode.CREATIVE, structures, false, type);
		*///?} else {
		return new LevelInfo(seed, survival ? LevelInfo.GameMode.SURVIVAL : LevelInfo.GameMode.CREATIVE, structures, false, type);
		//?}
	}
}
