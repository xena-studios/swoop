package com.swoopclient.mc.hud;

import com.swoopclient.common.Brand;
import com.swoopclient.common.UiTheme;
import com.swoopclient.mc.gui.Theme;

import java.awt.Color;

/** A resolved style for one frame: the chosen kind with the player's options applied. */
public final class Style {
	/** Set while drawing previews: every element draws in this kind. */
	public static StyleKind preview;
	/** How fast chroma cycles: one turn of the hues every four seconds. */
	private static final float CHROMA_SPEED = 1;

	/** The kind as drawn: Panel under the Minecraft interface style draws as a Box. */
	public final StyleKind kind;
	/** "before" (label then value) or "hidden". */
	public final String labelPosition;
	public final float opacity;
	public final int padX;
	public final int padY;
	public final boolean shadow;
	public final boolean chroma;
	public final int text;
	public final int label;
	/** Drawn the Swoop interface style's way: smooth corners and the launcher's type. */
	public final boolean smooth;

	/** The settings and values this was resolved from, to tell when it is out of date. */
	private final StyleSettings source;
	private final StyleKind previewKind;
	private final Object[] inputs;

	private Style(StyleSettings s, StyleKind chosen) {
		UiTheme ui = uiStyle();
		kind = chosen == StyleKind.PANEL && ui == UiTheme.CLASSIC ? StyleKind.BOX : chosen;
		smooth = ui == UiTheme.SWOOP && (kind == StyleKind.PANEL || kind == StyleKind.BADGE);
		source = s;
		previewKind = preview;
		inputs = inputs(s);
		labelPosition = s.showLabel.isOn() ? "before" : "hidden";
		opacity = kind.hasBackground() ? s.opacity.getFloat() / 100f : 1;
		padX = kind.padding;
		padY = padX == 0 ? 0 : Math.max(1, padX - 1);
		shadow = kind.shadow;
		chroma = s.color.is("chroma");
		text = s.color.is("custom") ? s.text.argb() : kind.text;
		label = kind.labelColor;
	}

	private static UiTheme uiStyle() {
		try {
			return Theme.current();
		} catch (Throwable t) {
			return UiTheme.SWOOP;
		}
	}

	static Style of(StyleSettings own, StyleSettings shared) {
		StyleSettings s = own == null || own.custom == null || !own.custom.isOn() ? shared : own;
		return new Style(s, preview != null ? preview : StyleKind.of(s.kind.get()));
	}

	/**
	 * {@code last} when it still matches the settings (the same set, every value the same object,
	 * the same interface style), else a new style. Called every frame per element: no allocation
	 * when nothing changed.
	 */
	static Style of(Style last, StyleSettings own, StyleSettings shared) {
		StyleSettings s = own == null || own.custom == null || !own.custom.isOn() ? shared : own;
		if (last != null && last.source == s && last.previewKind == preview && last.sameInputs(s)) {
			return last;
		}
		return new Style(s, preview != null ? preview : StyleKind.of(s.kind.get()));
	}

	private static Object[] inputs(StyleSettings s) {
		return new Object[] {s.kind.get(), s.showLabel.get(), s.opacity.get(), s.color.get(), s.text.get(), uiStyle()};
	}

	private boolean sameInputs(StyleSettings s) {
		Object[] in = inputs;
		return in[0] == s.kind.get() && in[1] == s.showLabel.get() && in[2] == s.opacity.get()
				&& in[3] == s.color.get() && in[4] == s.text.get() && in[5] == uiStyle();
	}

	/** Label colour for text on the panel (Badge's own label colour is for its accent block). */
	public int panelLabel() {
		return kind == StyleKind.BADGE ? Brand.TEXT_MUTED : label;
	}

	/** The value colour, cycling through hues when chroma is on ({@code offset} shifts the phase). */
	public int valueColor(float offset) {
		if (!chroma) {
			return text;
		}
		float t = (System.currentTimeMillis() % 100000L) / 1000f;
		float hue = (t * 0.25f * CHROMA_SPEED + offset) % 1f;
		return 0xFF000000 | (Color.HSBtoRGB(hue, 0.55f, 1f) & 0xFFFFFF);
	}

	/** {@code argb} with its alpha scaled by the background opacity. */
	public int fade(int argb) {
		int a = Math.round((argb >>> 24) * opacity);
		return (a << 24) | (argb & 0xFFFFFF);
	}

	/** Extra height below the panel for the solid edge (the Pixel panel and the Badge). */
	public int edgeDepth() {
		boolean edged = (kind == StyleKind.PANEL && !smooth) || kind == StyleKind.BADGE;
		return edged && opacity > 0 ? 2 : 0;
	}
}
