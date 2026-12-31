package com.swoopclient.mc.hud;

import com.swoopclient.mc.core.SwoopCore;
import com.swoopclient.common.hud.InfoElement;
import com.swoopclient.common.hud.Stopwatch;
import com.swoopclient.common.motion.Motion;
import com.swoopclient.common.motion.Tween;
import com.swoopclient.mc.gui.Draw;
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
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Swoop's HUD: every {@link HudModule}, drawn over the vanilla HUD and edited in {@link HudEditorScreen}. */
public final class Hud {
	public static final HudStyleModule STYLE = SwoopCore.MODULES.register(new HudStyleModule());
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
	public static final KeyMapping EDIT_KEY = Mc.key("Edit HUD", -1);
	/** Starts, stops and clears the Stopwatch element; unbound until the player picks a key. */
	public static final KeyMapping STOPWATCH_KEY = Mc.key("Stopwatch", -1);

	static {
		for (HudModule m : new HudModule[] {FPS, CPS, KEYSTROKES, ARMOR, POTIONS, COORDS, PING, CLOCK, COMBO, REACH, COMPASS}) {
			add(m);
		}
		for (InfoElement e : InfoElement.values()) {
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
		ALL.add(SwoopCore.MODULES.register(m));
		return m;
	}

	public static List<HudModule> all() {
		return Collections.unmodifiableList(ALL);
	}

	public static void tick(Minecraft client) {
		Combat.tick(client, ComboModule.TIMEOUT_MS);
		while (STOPWATCH_KEY.consumeClick()) {
			Stopwatch.INSTANCE.press(System.nanoTime() / 1000000L);
		}
		for (int i = 0; i < INFO.size(); i++) {
			INFO.get(i).tick();
		}
		while (EDIT_KEY.consumeClick()) {
			if (!(Mc.screen() instanceof HudEditorScreen)) {
				Mc.setScreen(new HudEditorScreen(Mc.screen()));
			}
		}
	}

	/**
	 * Swoop's "Potion effects" element replaces vanilla's effect icons in the top right corner
	 * (both would show the same effects, and the icons sit where the element does on small
	 * windows). Off or blocked by the server: vanilla's icons are back.
	 */
	public static boolean replacesVanillaEffects() {
		return POTIONS.isActive();
	}

	/** After the vanilla HUD each frame. */
	public static void render() {
		com.swoopclient.common.debug.FrameLog.GAME.frame(System.nanoTime());
		Minecraft client = Mc.client();
		if (com.swoopclient.mc.core.BuildFlags.DEV && com.swoopclient.mc.dev.HudPixelCheck.checkingF3()) {
			com.swoopclient.mc.dev.HudPixelCheck.frame();
		}
		// F3 covers the corners. Menus (both themes) sit over a clean screen, as in vanilla
		// clients; chat is the exception, since you keep playing with it open.
		if (Mc.debugScreen() || Mc.hudHidden()
				|| (Mc.screen() != null && !(Mc.screen() instanceof net.minecraft.client.gui.screens.ChatScreen))) {
			return;
		}
		if (com.swoopclient.mc.core.BuildFlags.DEV) {
			com.swoopclient.mc.dev.HudPixelCheck.frame();
		}
		Gfx.retain(MEMO);
		try {
			drawAll(client);
		} finally {
			Gfx.release();
		}
	}

	/** The HUD's text and panels, kept from frame to frame (see {@link Gfx.Memo}). */
	private static final Gfx.Memo MEMO = new Gfx.Memo();

	private static void drawAll(Minecraft client) {
		com.swoopclient.mc.waypoints.WaypointRenderer.render();
		int w = Mc.guiWidth();
		int h = Mc.guiHeight();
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
			Draw.push();
			Draw.translate(cx, cy);
			Draw.scale(sc, sc);
			Draw.translate(-cx, -cy);
			drawAt(client, m, left, top, false);
			Draw.pop();
			Draw.popAlpha();
		}
	}

	static void drawAt(Minecraft client, HudModule m, float left, float top, boolean preview) {
		Draw.push();
		Draw.translate(left, top);
		float s = m.scale.getFloat();
		Draw.scale(s, s);
		m.draw(client, preview);
		Draw.pop();
	}
}
