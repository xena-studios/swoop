package com.swoopclient.mc.gui;

import com.swoopclient.common.Brand;
import com.swoopclient.common.motion.Ease;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.font.TextRenderer;

import java.util.Locale;

/**
 * What the current interface style looks like, in one place, so screens don't branch on it: the
 * colours, and the painters for the pieces every screen shares (button faces, status chips,
 * cards, the section rail, vanilla's buttons and sliders). Swoop and Pixel share every shape ({@link
 * Draw#rounded} makes it smooth or stepped); Minecraft gets vanilla's colours and the resource
 * pack's widgets.
 */
public final class UiStyle {
	/** The solid edge under a button face, which a press sinks into. */
	public static final int DEPTH = 2;

	/** How a status chip is coloured. */
	public enum Tone {
		/** Switched on, in use. */
		ON,
		/** Switched off, not in use, a plain fact. */
		OFF,
		/** Something to notice ("In development"). */
		WARN
	}

	private UiStyle() {
	}

	/** Swoop's own look (the Swoop or Pixel style) rather than Minecraft's. */
	public static boolean own() {
		return Theme.swoop();
	}

	public static int text() {
		return own() ? Brand.TEXT : 0xFFFFFFFF;
	}

	public static int muted() {
		return own() ? Brand.TEXT_MUTED : 0xFFA0A0A0;
	}

	/** The picked or active thing (a preset's name, a favourite's star). */
	public static int highlight() {
		return own() ? Brand.ACCENT : 0xFFFFFF55;
	}

	/** Text and icons under the pointer. */
	public static int hover() {
		return own() ? Brand.ACCENT_STRONG : 0xFFFFFFA0;
	}

	/** Bad news: a server's reason for turning a module off. */
	public static int danger() {
		return own() ? Brand.DANGER : 0xFFFF8080;
	}

	private static TextRenderer font() {
		return MinecraftClient.getInstance().textRenderer;
	}

	// ---------------------------------------------------------------- buttons

	/**
	 * A button face in the Swoop or Pixel style: a solid edge under a face that sinks {@code
	 * sink} pixels when pressed (Pixel adds a one-pixel rim). Returns the colour for its label.
	 * {@code hover} is 0..1, so callers can ease it.
	 */
	public static int buttonFace(int x, int y, int w, int h, boolean primary, boolean active, float hover, int sink) {
		int face;
		int edge;
		int text;
		int rim = 0;
		if (!active) {
			face = Brand.MUTED;
			edge = Brand.EDGE;
			text = Brand.TEXT_MUTED;
		} else if (primary) {
			face = Ease.lerpColor(Brand.ACCENT, Brand.ACCENT_STRONG, hover);
			edge = Brand.ACCENT_EDGE;
			text = Brand.ON_ACCENT;
		} else {
			face = Ease.lerpColor(Brand.MUTED, Brand.LIFT, hover);
			edge = Brand.EDGE;
			text = Ease.lerpColor(Brand.TEXT, Brand.ACCENT_STRONG, hover);
			// A one-pixel rim so dark buttons stand off a dark panel.
			rim = Ease.lerpColor(Brand.LIFT_STRONG, Brand.ACCENT, hover);
		}
		Draw.rounded(x, y + DEPTH, w, h - DEPTH, edge);
		Draw.rounded(x, y + sink, w, h - DEPTH, face);
		if (rim != 0 && !Draw.smooth()) {
			Draw.rect(x + 2, y + sink, w - 4, 1, rim);
		}
		return text;
	}

	/**
	 * A whole button with its label centred. In the Minecraft style it's the resource pack's
	 * vanilla button (always 20 tall).
	 */
	public static void button(int x, int y, int w, int h, String label, boolean primary, boolean active, float hover, int sink) {
		if (!own()) {
			ClassicUi.button(MinecraftClient.getInstance(), x, y, w, label, !active ? 0 : hover > 0.5f ? 2 : 1);
			return;
		}
		int color = buttonFace(x, y, w, h, primary, active, hover, sink);
		int tw = UiText.width(font(), label, UiText.Face.STRONG);
		UiText.text(font(), label, x + (w - tw) / 2, y + sink + (h - DEPTH - 7) / 2, color, UiText.Face.STRONG);
	}

	/**
	 * A button that switches something, its state spelled out beside the label: "Singleplayer
	 * [ ON ]". In the Minecraft style, vanilla's way: "Singleplayer: ON".
	 */
	public static void toggleButton(int x, int y, int w, int h, String label, boolean on, float hover) {
		if (!own()) {
			button(x, y, w, h, label + ": " + (on ? "ON" : "OFF"), false, true, hover, 0);
			return;
		}
		int color = buttonFace(x, y, w, h, false, true, hover, 0);
		int lw = UiText.width(font(), label, UiText.Face.STRONG);
		int total = lw + 6 + chipWidth(on ? "On" : "Off");
		int tx = x + (w - total) / 2;
		int ty = y + (h - DEPTH - 7) / 2;
		UiText.text(font(), label, tx, ty, color, UiText.Face.STRONG);
		chip(on ? "On" : "Off", tx + lw + 6, ty, on ? Tone.ON : Tone.OFF);
	}

	/** The width {@link #toggleButton} needs, padding included (the same on or off, so nothing moves). */
	public static int toggleButtonWidth(String label, boolean on) {
		if (!own()) {
			return UiText.width(font(), label + ": OFF") + 12;
		}
		return UiText.width(font(), label, UiText.Face.STRONG) + 6 + Math.max(chipWidth("On"), chipWidth("Off")) + 12;
	}

	/**
	 * Vanilla's slider in the Swoop or Pixel style: a sunken well filled up to {@code fraction},
	 * a thin accent handle at the end of the fill (broken around the label, so it never hides it),
	 * and the label.
	 */
	public static void slider(int x, int y, int w, int h, float fraction, String label, boolean active, boolean hovered) {
		int face = h - DEPTH;
		Draw.rounded(x, y + DEPTH, w, face, Brand.EDGE);
		Draw.rounded(x, y, w, face, Brand.SUNKEN);
		int knobW = 2;
		int kx = x + 2 + Math.round(Math.max(0, Math.min(1, fraction)) * (w - 4 - knobW));
		Draw.rounded(x, y, kx + knobW - x, face, hovered ? Brand.LIFT_STRONG : Brand.LIFT);
		// The handle stops short of the label's line, above and below it.
		int knob = !active ? Brand.TEXT_MUTED : hovered ? Brand.ACCENT_STRONG : Brand.ACCENT;
		int textTop = y + (face - 8) / 2;
		Draw.rect(kx, y + 2, knobW, textTop - 1 - (y + 2), knob);
		Draw.rect(kx, textTop + 10, knobW, y + face - 2 - (textTop + 10), knob);
		int tw = UiText.width(font(), label, UiText.Face.STRONG);
		UiText.text(font(), label, x + (w - tw) / 2, y + (face - 7) / 2, active ? Brand.TEXT : Brand.TEXT_MUTED, UiText.Face.STRONG);
	}

	// ---------------------------------------------------------------- controls and surfaces

	/** The width of a switch in the Swoop and Pixel styles. */
	public static final int SWITCH_W = 22;

	/**
	 * An on/off switch at the right of {@code x..x+w}: a thumb that slides across a track that
	 * fills with the accent ({@code t} 0..1, eased by the caller). Minecraft: vanilla's ON/OFF button.
	 */
	public static void toggle(int x, int y, int w, boolean on, float t, float hover) {
		if (!own()) {
			ClassicUi.button(MinecraftClient.getInstance(), x, y, w, on ? "ON" : "OFF", hover > 0.5f ? 2 : 1);
			return;
		}
		int sx = x + w - SWITCH_W;
		int offTrack = Ease.lerpColor(Brand.LIFT, Brand.LIFT_STRONG, hover);
		int onTrack = Ease.lerpColor(Brand.ACCENT, Brand.ACCENT_STRONG, hover);
		Draw.rounded(sx, y, SWITCH_W, 12, Ease.lerpColor(offTrack, onTrack, t));
		int thumbX = Math.round(Ease.lerp(sx + 2, sx + SWITCH_W - 10, t));
		Draw.rounded(thumbX, y + 2, 8, 8, Ease.lerpColor(Brand.TEXT_MUTED, Brand.ON_ACCENT, t));
	}

	/**
	 * A setting's slider: a thin track filled up to the handle at {@code fraction}, the value
	 * beside it. Minecraft: vanilla's slider. Returns the track's width (the part to drag).
	 */
	public static int valueSlider(int x, int y, int w, float fraction, String value, boolean hovered) {
		if (!own()) {
			ClassicUi.slider(MinecraftClient.getInstance(), x, y, w, fraction, value, hovered);
			return w;
		}
		int vw = UiText.width(font(), value);
		int trackW = w - vw - 6;
		Draw.rounded(x, y + 5, trackW, 3, Brand.LIFT);
		int fill = Math.round(fraction * trackW);
		Draw.rounded(x, y + 5, Math.max(3, fill), 3, Brand.ACCENT);
		int kx = x + Math.max(0, Math.min(trackW - 6, fill - 3));
		Draw.rounded(kx, y + 2, 6, 9, hovered ? Brand.ACCENT_STRONG : Brand.TEXT);
		UiText.text(font(), value, x + w - vw, y + 2, Brand.TEXT, false);
		return trackW;
	}

	/** A tab or filter chip (Mods' categories): a small button, the accent when picked. */
	public static void tab(int x, int y, int w, int h, String label, boolean on, float hover) {
		if (own()) {
			if (on) {
				Draw.block(x, y, w, h, DEPTH, Brand.ACCENT, Brand.ACCENT_EDGE);
			} else {
				Draw.block(x, y, w, h, DEPTH, Ease.lerpColor(Brand.SUNKEN, Brand.MUTED, hover), Brand.EDGE);
			}
			int tw = UiText.width(font(), label, UiText.Face.STRONG);
			UiText.text(font(), label, x + (w - tw) / 2, y + (h - DEPTH - 7) / 2, on ? Brand.ON_ACCENT
					: Ease.lerpColor(Brand.TEXT_MUTED, Brand.TEXT, hover), UiText.Face.STRONG);
		} else {
			Draw.rect(x, y, w, h, on ? 0x80FFFFFF : hover > 0.5f ? 0x50000000 : 0x30000000);
			UiText.text(font(), label, x + (w - UiText.width(font(), label)) / 2, y + (h - 8) / 2, on ? 0x202020 : 0xE0E0E0, !on);
		}
	}

	/** The width {@link #tab} needs, padding included. */
	public static int tabWidth(String label) {
		return (own() ? UiText.width(font(), label, UiText.Face.STRONG) : UiText.width(font(), label)) + 14;
	}

	/** How big a page's title is. */
	private static final float TITLE = 16f;

	/** A page's title, as the launcher sets its own. Pixel: Minecraft's font, on the same line. */
	public static void title(String s, int x, int y, int argb) {
		if (Draw.smooth()) {
			UiText.drawOrVanilla(s, x, y, TITLE, UiText.Face.HEADING, argb);
		} else {
			UiText.text(font(), s, x, y + 5, argb, false);
		}
	}

	/** The width of {@link #title}. */
	public static int titleWidth(String s) {
		return Draw.smooth() ? (int) Math.ceil(UiText.widthOrVanilla(s, TITLE, UiText.Face.HEADING)) : UiText.width(font(), s);
	}

	/** A screen's main panel, on a solid edge. Minecraft: a dark see-through box. */
	public static void panel(int x, int y, int w, int h) {
		if (own()) {
			// A hairline around it: Swoop's own backdrop is as dark as the panel.
			Draw.rounded(x - 1, y - 1, w + 2, h + 2, Brand.withAlpha(Brand.RULE, 0.7f));
			Draw.block(x, y, w, h, 3, Brand.BG, Brand.EDGE);
		} else {
			Draw.rect(x, y, w, h, 0x90000000);
		}
	}

	/** The width of {@link #rail}. */
	public static final int RAIL_W = 56;

	/** The dark strip down a panel's left side that holds its sections, like the launcher's. */
	public static void rail(int x, int y, int h) {
		int face = h - 3;
		if (Draw.smooth()) {
			float r = Draw.radius(RAIL_W * 4, face);
			Draw.round(x, y, RAIL_W + r, face, r, Brand.SUNKEN);
		} else {
			Draw.rounded(x, y, RAIL_W + 10, face, Brand.SUNKEN);
		}
		Draw.rect(x + RAIL_W, y, 11, face, Brand.BG);
		Draw.rect(x + RAIL_W, y, 1, face, Brand.withAlpha(Brand.RULE, 0.6f));
	}

	/** A card in a list or grid (a module), a little lighter under the pointer. */
	public static void card(int x, int y, int w, int h, float hover) {
		if (own()) {
			Draw.block(x, y, w, h, DEPTH, Ease.lerpColor(Brand.RAISED, Brand.MUTED, hover * 0.7f), Brand.EDGE);
		} else {
			Draw.rect(x, y, w, h, hover > 0.5f ? 0x50000000 : 0x30000000);
		}
	}

	/** The ring around the picked or focused card, drawn before the card itself. */
	public static void ring(int x, int y, int w, int h, float shown) {
		if (shown > 0.01f) {
			Draw.rounded(x - 1, y - 1, w + 2, h + 2, Brand.withAlpha(own() ? Brand.ACCENT : 0xFFFFFFFF, shown));
		}
	}

	/** How big a module icon's tile is. */
	public static final int TILE = 20;

	/** The tile a module's icon sits in: lit when the module is on ({@code on} 0..1). */
	public static void tile(int x, int y, float on) {
		if (own()) {
			Draw.rounded(x, y, TILE, TILE, Ease.lerpColor(Brand.SUNKEN, Brand.LIFT, on));
		}
	}

	/** The box you type in, and the well a value sits in. */
	public static void well(int x, int y, int w, int h) {
		Draw.rounded(x, y, w, h, Brand.SUNKEN);
	}

	// ---------------------------------------------------------------- chips

	/**
	 * A status spelled out, as the launcher and the site show it: {@code [ IN USE ]}, the
	 * brackets dimmed. Returns its width.
	 */
	public static int chip(String label, int x, int y, Tone tone) {
		String s = label.toUpperCase(Locale.ROOT);
		int color = chipColor(tone);
		int bracket = own() ? Brand.withAlpha(color, 0.55f) : color;
		boolean shadow = !own();
		int open = width("[");
		int gap = gap();
		int lw = width(s);
		draw("[", x, y, bracket, shadow);
		draw(s, x + open + gap, y, color, shadow);
		draw("]", x + open + gap + lw + gap, y, bracket, shadow);
		return open + gap + lw + gap + width("]");
	}

	public static int chipWidth(String label) {
		return width("[") + gap() + width(label.toUpperCase(Locale.ROOT)) + gap() + width("]");
	}

	private static int chipColor(Tone tone) {
		switch (tone) {
			case ON:
				return own() ? Brand.OK : 0xFF55FF55;
			case WARN:
				return own() ? Brand.WARN : 0xFFFFFF55;
			case OFF:
			default:
				return muted();
		}
	}

	private static int gap() {
		return Draw.smooth() ? 3 : 4;
	}

	/** Chips use Pixelify in the Swoop style (the launcher's label face), Minecraft's font otherwise. */
	private static int width(String s) {
		return UiText.width(font(), s, UiText.Face.LABEL);
	}

	private static void draw(String s, int x, int y, int color, boolean shadow) {
		if (shadow) {
			UiText.text(font(), s, x, y, color, true);
		} else {
			UiText.text(font(), s, x, y, color, UiText.Face.LABEL);
		}
	}
}
