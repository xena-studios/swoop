package com.swoopclient.mc.hud.modules;

import com.swoopclient.common.Brand;
import com.swoopclient.common.hud.TextSlot;
import com.swoopclient.common.settings.BoolSetting;
import com.swoopclient.common.settings.ColorSetting;
import com.swoopclient.common.settings.EnumSetting;
import com.swoopclient.mc.gui.Draw;
import com.swoopclient.mc.hud.Clicks;
import com.swoopclient.mc.hud.HudModule;
import com.swoopclient.mc.hud.HudPainter;
import com.swoopclient.mc.hud.Style;
import com.swoopclient.mc.hud.StyleKind;
import com.swoopclient.mc.platform.Gfx;
import com.swoopclient.mc.platform.Mc;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;

/**
 * WASD, the mouse buttons (with clicks per second) and the space bar, lighting up as pressed.
 * Keys take the shape of the chosen style; pressed keys fill with the highlight colour.
 */
public final class KeystrokesModule extends HudModule {
	private static final int KEY = 20;
	private static final int GAP = 2;
	private static final int WIDTH = KEY * 3 + GAP * 2;
	private static final int MOUSE_H = 22;
	private static final int SPACE_H = 10;
	/** Seconds for a key's light to fade. */
	private static final float FADE = 0.12F;

	private final EnumSetting keys;
	private final BoolSetting cps;
	private final ColorSetting pressedColor;

	/** Light level per key, 0–1: W A S D LMB RMB SPACE. */
	private final float[] light = new float[7];
	private final boolean[] down = new boolean[7];
	private final TextSlot leftCps = new TextSlot();
	private final TextSlot rightCps = new TextSlot();
	/** Key names, looked up again only when the key's display name changes. */
	private final Object[] nameOf = new Object[4];
	private final String[] names = new String[4];
	private long namedAt;
	private int namedGen;
	private long lastFrame = System.nanoTime();

	public KeystrokesModule() {
		super("keystrokes", "Keystrokes", true, 0, 0.64);
		describe("Movement keys, mouse buttons and space, as you press them.");
		keys = add(new EnumSetting("keys", "Keys", "all",
				new String[] {"wasd", "mouse", "all"},
				new String[] {"WASD only", "WASD and mouse", "WASD, mouse and space"}));
		cps = add(new BoolSetting("cps", "Clicks per second on mouse buttons", true));
		pressedColor = add(new ColorSetting("pressedColor", "Pressed colour", Brand.ACCENT, true));
	}

	/** Text on a pressed key: dark on a light colour, light on a dark one. */
	private int pressedText() {
		int c = pressedColor.argb();
		float lum = (0.299f * (c >> 16 & 255) + 0.587f * (c >> 8 & 255) + 0.114f * (c & 255)) / 255f;
		return lum > 0.55f ? Brand.ON_ACCENT : Brand.TEXT;
	}

	private boolean mouse() {
		return !keys.is("wasd");
	}

	private boolean space() {
		return keys.is("all");
	}

	@Override
	public int width(Minecraft client, boolean preview) {
		return WIDTH;
	}

	@Override
	public int height(Minecraft client, boolean preview) {
		int h = KEY * 2 + GAP;
		if (mouse()) {
			h += GAP + MOUSE_H;
		}
		if (space()) {
			h += GAP + SPACE_H;
		}
		return h;
	}

	@Override
	public void draw(Minecraft client, boolean preview) {
		Style s = style();
		Options o = client.options;
		boolean live = !preview || Mc.screen() == null;
		boolean[] down = this.down;
		down[0] = live && o.keyUp.isDown();
		down[1] = live && o.keyLeft.isDown();
		down[2] = live && o.keyDown.isDown();
		down[3] = live && o.keyRight.isDown();
		down[4] = live && o.keyAttack.isDown();
		down[5] = live && o.keyUse.isDown();
		down[6] = live && o.keyJump.isDown();
		long now = System.nanoTime();
		float dt = Math.min(0.1F, (now - lastFrame) / 1e9F);
		lastFrame = now;
		for (int i = 0; i < light.length; i++) {
			light[i] = down[i] ? 1 : Math.max(0, light[i] - dt / FADE);
		}

		key(client, s, KEY + GAP, 0, KEY, KEY, name(0, o.keyUp), null, light[0], 0);
		int row = KEY + GAP;
		key(client, s, 0, row, KEY, KEY, name(1, o.keyLeft), null, light[1], 1);
		key(client, s, KEY + GAP, row, KEY, KEY, name(2, o.keyDown), null, light[2], 2);
		key(client, s, 2 * (KEY + GAP), row, KEY, KEY, name(3, o.keyRight), null, light[3], 3);
		int y = row + KEY + GAP;
		if (mouse()) {
			int half = (WIDTH - GAP) / 2;
			String l = cps.isOn() ? leftCps.of(Clicks.left(), " CPS") : null;
			String r = cps.isOn() ? rightCps.of(Clicks.right(), " CPS") : null;
			key(client, s, 0, y, half, MOUSE_H, "LMB", l, light[4], 4);
			key(client, s, half + GAP, y, WIDTH - half - GAP, MOUSE_H, "RMB", r, light[5], 5);
			y += MOUSE_H + GAP;
		}
		if (space()) {
			key(client, s, 0, y, WIDTH, SPACE_H, null, null, light[6], 6);
			int bar = blend(s.valueColor(0.6f), pressedText(), light[6]);
			Draw.rect(WIDTH / 2 - 9, y + SPACE_H / 2 - 1, 18, 1, bar);
		}
	}

	private void key(Minecraft client, Style s, int x, int y, int w, int h, String label, String sub, float lit, int i) {
		int fill = lit > 0 ? blend(s.fade(s.kind.background) | 0x01000000, pressedColor.argb(), lit) : 0;
		HudPainter.cell(s, x, y, w, h, fill);
		int text = blend(s.valueColor(i * 0.1f), pressedText(), lit);
		if (label == null) {
			return;
		}
		int lw = Draw.width(label);
		boolean sink = lit > 0.5f && (s.kind == StyleKind.PANEL || s.kind == StyleKind.BADGE);
		int dy = sink ? 1 : 0;
		if (sub == null) {
			HudPainter.text(client, s, label, x + (w - lw) / 2f, y + (h - 8) / 2f + dy, text);
			return;
		}
		HudPainter.text(client, s, label, x + (w - lw) / 2f, y + 3 + dy, text);
		// The CPS line at half size, under the label.
		Draw.push();
		Draw.translate(x + w / 2f, y + 13 + dy);
		Draw.scale(0.5F, 0.5F);
		int sw = Draw.width(sub);
		Draw.text(sub, -sw / 2f, 0, text, s.shadow);
		Draw.pop();
	}

	/**
	 * The key's name, at most 3 characters ("W", "Spa"). Looked up again when the binding or
	 * the font (language) changes, and once a second (a new keyboard layout).
	 */
	private String name(int slot, KeyMapping key) {
		String bound = key.saveString();
		long second = System.currentTimeMillis() / 1000;
		int gen = Gfx.fontGeneration();
		if (bound != nameOf[slot] || names[slot] == null || second != namedAt || gen != namedGen) {
			if (second != namedAt || gen != namedGen) {
				java.util.Arrays.fill(nameOf, null);
				namedAt = second;
				namedGen = gen;
			}
			String n = Mc.keyLabel(key);
			n = n.length() > 3 ? n.substring(0, 3) : n;
			names[slot] = n.equals(names[slot]) ? names[slot] : n;
			nameOf[slot] = bound;
		}
		return names[slot];
	}

	/** Blend two ARGB colours. */
	private static int blend(int a, int b, float t) {
		if (t <= 0) {
			return a;
		}
		if (t >= 1) {
			return b;
		}
		int out = 0;
		for (int shift = 0; shift <= 24; shift += 8) {
			int ca = a >>> shift & 255;
			int cb = b >>> shift & 255;
			out |= Math.round(ca + (cb - ca) * t) << shift;
		}
		return out;
	}
}
