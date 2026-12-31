package com.swoopclient.mc.hud;

import com.mojang.blaze3d.platform.GlStateManager;
import com.swoopclient.common.hud.InfoElement;
import com.swoopclient.common.hud.Stopwatch;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.SwoopMod;
import com.swoopclient.mc.hud.modules.ArmorModule;
import com.swoopclient.mc.hud.modules.ClockModule;
import com.swoopclient.mc.hud.modules.ComboModule;
import com.swoopclient.mc.hud.modules.CompassModule;
import com.swoopclient.mc.hud.modules.CoordsModule;
import com.swoopclient.mc.hud.modules.CpsModule;
import com.swoopclient.mc.hud.modules.FpsModule;
import com.swoopclient.mc.hud.modules.InfoModule;
import com.swoopclient.mc.hud.modules.KeystrokesModule;
import com.swoopclient.mc.hud.modules.PingModule;
import com.swoopclient.mc.hud.modules.PotionsModule;
import com.swoopclient.mc.hud.modules.ReachModule;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.KeyBinding;
import net.minecraft.client.util.Window;
import org.lwjgl.input.Keyboard;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Swoop's HUD: every {@link HudModule}, drawn over the vanilla HUD and edited in {@link HudEditorScreen}. */
public final class Hud {
	public static final HudStyleModule STYLE = SwoopMod.MODULES.register(new HudStyleModule());
	public static final FpsModule FPS = new FpsModule();
	public static final CpsModule CPS = new CpsModule();
	public static final KeystrokesModule KEYSTROKES = new KeystrokesModule();
	public static final ArmorModule ARMOR = new ArmorModule();
	public static final PotionsModule POTIONS = new PotionsModule();
	public static final CoordsModule COORDS = new CoordsModule();
	public static final PingModule PING = new PingModule();
	public static final ClockModule CLOCK = new ClockModule();
	public static final ComboModule COMBO = new ComboModule();
	public static final ReachModule REACH = new ReachModule();
	public static final CompassModule COMPASS = new CompassModule();
	private static final List<InfoModule> INFO = new ArrayList<InfoModule>();

	private static final List<HudModule> ALL = new ArrayList<HudModule>();
	/** Each element's presence, 0..1: switching one on fades and grows it in; off, the reverse. */
	private static final java.util.Map<HudModule, Tween> SHOWN = new java.util.IdentityHashMap<HudModule, Tween>();

	/** Opens the HUD editor. Listed under "Swoop" in Controls; unbound until the player picks a key. */
	public static final KeyBinding EDIT_KEY = new KeyBinding("Edit HUD", Keyboard.KEY_NONE, "Swoop");
	/** Starts, stops and clears the Stopwatch element; unbound until the player picks a key. */
	public static final KeyBinding STOPWATCH_KEY = new KeyBinding("Stopwatch", Keyboard.KEY_NONE, "Swoop");

	static {
		for (HudModule m : new HudModule[] {FPS, CPS, KEYSTROKES, ARMOR, POTIONS, COORDS, PING, CLOCK, COMBO, REACH, COMPASS}) {
			add(m);
		}
		for (InfoElement e : InfoElement.values()) {
			//? if <1.11 {
			if (e == InfoElement.TOTEMS) {
				continue; // totems came with 1.11
			}
			//?}
			INFO.add(add(new InfoModule(e)));
		}
	}

	private Hud() {
	}

	/** Registers the HUD modules (by loading this class). */
	public static void init() {
	}

	/** Adds a HUD element from another feature (e.g. Better F3's pinned lines). */
	public static <T extends HudModule> T add(T m) {
		m.initStyle();
		ALL.add(SwoopMod.MODULES.register(m));
		return m;
	}

	public static List<HudModule> all() {
		return Collections.unmodifiableList(ALL);
	}

	public static void tick(MinecraftClient client) {
		Combat.tick(client, ComboModule.TIMEOUT_MS);
		if (com.swoopclient.mc.core.BuildFlags.DEV) com.swoopclient.mc.dev.HudDevShots.tick(client);
		while (STOPWATCH_KEY.wasPressed()) {
			Stopwatch.INSTANCE.press(System.nanoTime() / 1000000L);
		}
		for (int i = 0; i < INFO.size(); i++) {
			INFO.get(i).tick();
		}
		while (EDIT_KEY.wasPressed()) {
			if (!(client.currentScreen instanceof HudEditorScreen)) {
				client.setScreen(new HudEditorScreen(client.currentScreen));
			}
		}
	}

	/** After the vanilla HUD each frame. */
	public static void render(MinecraftClient client) {
		com.swoopclient.common.debug.FrameLog.GAME.frame(System.nanoTime());
		// F3 covers the corners. Menus (both themes) sit over a clean screen, as in vanilla
		// clients; chat is the exception, since you keep playing with it open.
		if (client.options.debugEnabled
				|| (client.currentScreen != null && !(client.currentScreen instanceof net.minecraft.client.gui.screen.ChatScreen))) {
			return;
		}
		Window window = Draw.window(client);
		int w = window.getWidth();
		int h = window.getHeight();
		for (int i = 0; i < ALL.size(); i++) {
			HudModule m = ALL.get(i);
			boolean visible = m.isActive() && m.hasContent(client);
			Tween t = SHOWN.get(m);
			if (t == null) {
				t = new Tween(visible ? 1 : 0);
				SHOWN.put(m, t);
			}
			float shown = t.animateTo(visible ? 1 : 0, visible ? Motion.MEDIUM : Motion.SMALL).get();
			if (shown <= 0.001f || (!visible && !m.isActive() && shown < 0.02f)) {
				continue;
			}
			if (!visible && !m.isActive()) {
				// Switched off: it shrinks and fades where it was.
			} else if (!visible) {
				// Nothing to show (no potions left): skip the content-dependent draw.
				continue;
			}
			float left = m.left(client, w, false);
			float top = m.top(client, h, false);
			if (shown >= 0.999f) {
				drawAt(client, m, left, top, false);
				continue;
			}
			float cx = left + m.scaledWidth(client, false) / 2;
			float cy = top + m.scaledHeight(client, false) / 2;
			float sc = 0.9f + 0.1f * shown;
			Draw.pushAlpha(shown);
			GlStateManager.pushMatrix();
			GlStateManager.translate(cx, cy, 0);
			GlStateManager.scale(sc, sc, 1);
			GlStateManager.translate(-cx, -cy, 0);
			drawAt(client, m, left, top, false);
			GlStateManager.popMatrix();
			Draw.popAlpha();
		}
	}

	static void drawAt(MinecraftClient client, HudModule m, float left, float top, boolean preview) {
		GlStateManager.pushMatrix();
		GlStateManager.translate(left, top, 0);
		float s = m.scale.getFloat();
		GlStateManager.scale(s, s, 1);
		GlStateManager.enableBlend();
		GlStateManager.color(1, 1, 1, 1);
		m.draw(client, preview);
		GlStateManager.popMatrix();
		GlStateManager.color(1, 1, 1, 1);
	}
}
