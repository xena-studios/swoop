package com.swoopclient.mc.dev;

import com.swoopclient.common.Category;
import com.swoopclient.common.Module;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.settings.ColorSetting;
import com.swoopclient.common.settings.Setting;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.gui.SwoopSettingsScreen;
import com.swoopclient.mc.menus.SwoopTitleScreen;
import com.swoopclient.mc.gui.Interface;
import com.swoopclient.mc.hud.Hud;
import com.swoopclient.mc.hud.HudEditorScreen;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.serverapi.Toasts;
import net.minecraft.client.MinecraftClient;
import net.minecraft.world.level.LevelGeneratorType;
import net.minecraft.world.level.LevelInfo;

/**
 * Development only: compiled out of release builds, and off unless SWOOP_MOTION_SHOTS is set. Plays Swoop's menus through a fixed
 * script from inside the game (no OS input) and saves every frame of each animation to
 * screenshots/motion-*.png. While it runs, the motion clock is virtual and advances exactly
 * 1/60 s per frame, so the saved frames are an even 60 fps sequence even though writing each
 * one takes far longer than a frame.
 */
public final class MotionDevShots {
	public static final boolean ENABLED = System.getenv("SWOOP_MOTION_SHOTS") != null;
	private static final long FRAME = 16_666_667L;
	private static long virtual = System.nanoTime();

	private static int step;
	private static int hudCase;
	private static int wait;
	private static int recordLeft;
	private static String recordName;
	private static int recordFrame;
	private static SwoopSettingsScreen settings;
	private static HudEditorScreen editor;
	private static Module expanded;
	private static Module colourModule;
	private static SwoopSettingsScreen classic;
	private static float dragX;
	private static float dragY;
	private static float dragToX;
	private static float dragToY;
	private static int dragFrames;

	static {
		if (ENABLED) {
			Motion.setClock(new Motion.Clock() {
				@Override
				public long nanos() {
					return virtual;
				}
			});
		}
	}

	private MotionDevShots() {
	}

	public static void beforeFrame() {
		virtual += FRAME;
	}

	/** End of a finished frame: save it if recording, else run the next step of the script. */
	public static void afterFrame(MinecraftClient c) {
		c.options.pauseOnLostFocus = false;
		if (recordLeft > 0) {
			Shots.save(c, String.format("motion-%s-%03d.png", recordName, recordFrame++));
			recordLeft--;
			if (dragFrames > 0 && editor != null) {
				dragFrames--;
				float k = 1f / (dragFrames + 1);
				dragX += (dragToX - dragX) * k;
				dragY += (dragToY - dragY) * k;
				editor.debugMove(Math.round(dragX), Math.round(dragY));
			}
			return;
		}
		if (wait > 0) {
			wait--;
			return;
		}
		try {
			run(c);
		} catch (Throwable t) {
			SwoopMod.LOGGER.warn("[motion-shots] step {} failed", step, t);
			step++;
		}
	}

	private static void record(String name, int frames) {
		recordName = name;
		recordFrame = 0;
		recordLeft = frames;
		log("recording " + name + " (" + frames + " frames)");
	}

	private static void run(MinecraftClient c) {
		switch (step) {
			case 0:
				if (c.currentScreen instanceof SwoopTitleScreen) {
					record("a-intro", 54);
					step++;
				}
				return;
			case 1:
				settings = new SwoopSettingsScreen(c.currentScreen);
				c.setScreen(settings);
				record("b-to-settings", 24);
				break;
			case 2:
				settings.debugTab(Category.PVP);
				record("c-tab", 20);
				break;
			case 3:
				expanded = firstWithSettings(Category.PVP);
				settings.debugExpand(expanded);
				record("d-expand", 20);
				break;
			case 4:
				expanded.setUserEnabled(!expanded.isUserEnabled());
				record("e-switch", 14);
				break;
			case 5:
				expanded.setUserEnabled(!expanded.isUserEnabled());
				settings.debugExpand(expanded);
				record("f-collapse", 18);
				break;
			case 6:
				// Reopen settings scrolled to a module with a colour option.
				colourModule = withColor();
				settings = new SwoopSettingsScreen(settings, colourModule);
				c.setScreen(settings);
				wait = 30;
				break;
			case 7:
				settings.debugOpenColor(colourModule, firstColor(colourModule).key());
				record("g-picker", 22);
				break;
			case 8:
				settings.debugClosePicker();
				record("h-picker-close", 16);
				break;
			case 9:
				editor = new HudEditorScreen(settings);
				c.setScreen(editor);
				record("i-to-editor", 24);
				break;
			case 10:
				editor.debugPicker(true);
				record("j-style-open", 20);
				break;
			case 11:
				editor.debugPicker(false);
				record("k-style-close", 14);
				break;
			case 12:
				c.setScreen(settings);
				record("l-back-to-settings", 24);
				break;
			case 13:
				c.setScreen(null);
				record("m-back-home", 24);
				break;
			case 14:
				c.startIntegratedServer("SwoopMotion", "SwoopMotion",
						Shots.world(1234L, false, false, LevelGeneratorType.FLAT));
				break;
			case 15:
				if (c.world == null || c.player == null || c.currentScreen != null) {
					return;
				}
				wait = 90;
				break;
			case 16:
				Toasts.show("This server turned off", "Zoom, Fullbright", 1100);
				record("n-toast-1", 14);
				break;
			case 17:
				Toasts.show("Notice", "Restart in 5 minutes", 2200);
				record("n-toast-2", 100);
				break;
			case 18:
				Hud.CLOCK.setUserEnabled(true);
				record("o-hud-in", 20);
				break;
			case 19:
				Hud.CLOCK.setUserEnabled(false);
				record("p-hud-out", 16);
				break;
			case 20:
				editor = new HudEditorScreen(null);
				c.setScreen(editor);
				record("q-editor-open", 18);
				break;
			case 21: {
				HudModule m = Hud.FPS;
				float l = m.left(c, editor.width, true);
				float t = m.top(c, editor.height, true);
				dragX = l + 4;
				dragY = t + 4;
				editor.debugPress(Math.round(dragX), Math.round(dragY));
				// Toward the middle of the screen, where it snaps to the centre lines.
				dragToX = editor.width / 2f - m.scaledWidth(c, true) / 2f + 4 + 3;
				dragToY = editor.height / 2f - m.scaledHeight(c, true) / 2f + 4 - 2;
				dragFrames = 26;
				record("r-drag", 30);
				break;
			}
			case 22:
				editor.debugRelease(Math.round(dragX), Math.round(dragY));
				record("s-drop", 14);
				break;
			case 23:
				Hud.FPS.resetLayout();
				SwoopMod.saveConfig();
				c.setScreen(null);
				record("t-to-game", 14);
				break;
			case 24:
				Interface.MODULE.reduceMotion.set(true);
				c.setScreen(new SwoopSettingsScreen(null));
				record("u-reduced", 4);
				break;
			case 25:
				Interface.MODULE.reduceMotion.set(false);
				c.setScreen(null);
				wait = 10;
				break;
			case 26: {
				SwoopSettingsScreen prefs = new SwoopSettingsScreen(null);
				c.setScreen(prefs);
				prefs.debugSection(SwoopSettingsScreen.Section.PREFERENCES);
				record("x-swoop-prefs", 16);
				break;
			}
			case 27: {
				// The Pixel style: the same screens, chunky.
				com.swoopclient.mc.gui.Theme.set(com.swoopclient.common.UiTheme.PIXEL);
				SwoopSettingsScreen pixel = new SwoopSettingsScreen(null);
				c.setScreen(pixel);
				pixel.debugTab(Category.PVP);
				record("x-pixel-mods", 16);
				break;
			}
			case 28:
				((SwoopSettingsScreen) c.currentScreen).debugSection(SwoopSettingsScreen.Section.PREFERENCES);
				record("x-pixel-prefs", 16);
				break;
			case 29:
				c.setScreen(new SwoopTitleScreen());
				record("x-pixel-title", 16);
				break;
			case 30:
				com.swoopclient.mc.gui.Theme.set(com.swoopclient.common.UiTheme.SWOOP);
				c.setScreen(new SwoopTitleScreen());
				record("x-swoop-title", 16);
				break;
			case 31: {
				// Every HUD style under every interface style, in game.
				com.swoopclient.common.UiTheme[] uis = com.swoopclient.common.UiTheme.values();
				com.swoopclient.mc.hud.StyleKind[] kinds = com.swoopclient.mc.hud.StyleKind.values();
				int n = uis.length * kinds.length;
				if (hudCase == n || hudCase == n + 1) {
					// Minecraft's own options screen, its plain buttons painted in Swoop's styles.
					com.swoopclient.common.UiTheme ui = hudCase == n ? com.swoopclient.common.UiTheme.SWOOP : com.swoopclient.common.UiTheme.PIXEL;
					com.swoopclient.mc.gui.Theme.set(ui);
					c.setScreen(new net.minecraft.client.gui.screen.SettingsScreen(null, c.options));
					hudCase++;
					record("z-options-" + ui.id(), 20);
					return;
				}
				if (hudCase > n + 1) {
					Hud.STYLE.settings.kind.reset();
					com.swoopclient.mc.gui.Theme.set(com.swoopclient.common.UiTheme.SWOOP);
					break;
				}
				com.swoopclient.common.UiTheme ui = uis[hudCase / kinds.length];
				com.swoopclient.mc.hud.StyleKind kind = kinds[hudCase % kinds.length];
				com.swoopclient.mc.gui.Theme.set(ui);
				Hud.STYLE.settings.kind.set(kind.id);
				c.setScreen(null);
				hudCase++;
				record("y-hud-" + ui.id() + "-" + kind.id, 20);
				return; // stay on this step until every pair is saved
			}
			case 32:
				// Classic keeps vanilla's instant cuts: no fade, no slide.
				com.swoopclient.mc.gui.Theme.set(com.swoopclient.common.UiTheme.CLASSIC);
				classic = new SwoopSettingsScreen(null);
				c.setScreen(classic);
				record("v-classic", 4);
				break;
			case 33:
				classic.debugTab(Category.PVP);
				classic.debugExpand(firstWithSettings(Category.PVP));
				record("w-classic-expand", 16);
				break;
			case 34:
				com.swoopclient.mc.gui.Theme.set(com.swoopclient.common.UiTheme.SWOOP);
				c.setScreen(null);
				wait = 10;
				break;
			case 35:
				log("done");
				c.scheduleStop();
				break;
			default:
				return;
		}
		step++;
	}

	private static Module firstWithSettings(Category cat) {
		for (Module m : SwoopMod.MODULES.in(cat)) {
			for (Setting<?> s : m.settings()) {
				if (s.isShown()) {
					return m;
				}
			}
		}
		return SwoopMod.MODULES.in(cat).get(0);
	}

	private static Module withColor() {
		for (Module m : SwoopMod.MODULES.all()) {
			for (Setting<?> s : m.settings()) {
				if (s instanceof ColorSetting && s.isShown()) {
					return m;
				}
			}
		}
		throw new IllegalStateException("no module shows a colour setting");
	}

	private static Setting<?> firstColor(Module m) {
		for (Setting<?> s : m.settings()) {
			if (s instanceof ColorSetting && s.isShown()) {
				return s;
			}
		}
		throw new IllegalStateException("no colour setting on " + m.id());
	}

	private static void log(String msg) {
		SwoopMod.LOGGER.info("[motion-shots] {}", msg);
	}
}
