package com.swoopclient.mc.hud;

import com.swoopclient.common.Brand;

/**
 * The four looks a HUD element can take. Saved configs from before (seven kinds) are read as
 * the nearest of these (see {@link StyleSettings}).
 */
public enum StyleKind {
	/**
	 * The default: follows the interface style. Swoop draws a soft rounded panel with the
	 * launcher's type, Pixel a chunky panel on a solid edge with the pixel font, Minecraft a box.
	 */
	PANEL("panel", "Panel", "Follows the interface style.", Brand.TEXT, Brand.TEXT_MUTED, 0xEB181715, Brand.EDGE, false, 4),
	/** A translucent dark box with white text, the look other clients use. */
	BOX("box", "Box", "A see-through dark box.", 0xFFFFFFFF, 0xFFBDBDBD, 0x70000000, 0, true, 3),
	/** Plain text with a shadow. */
	TEXT("text", "Text", "Just the text, with a shadow.", 0xFFFFFFFF, 0xFFBDBDBD, 0, 0, true, 0),
	/** A two-part chip: the label on an accent block, the value on a dark one. */
	BADGE("badge", "Badge", "The label and value as a two-part chip.", Brand.TEXT, Brand.ON_ACCENT, 0xEB181715, Brand.EDGE, false, 4);

	public final String id;
	public final String label;
	public final String description;
	public final int text;
	public final int labelColor;
	public final int background;
	/** The solid bottom edge (0 for none). */
	public final int edge;
	public final boolean shadow;
	public final int padding;

	StyleKind(String id, String label, String description, int text, int labelColor, int background, int edge, boolean shadow, int padding) {
		this.id = id;
		this.label = label;
		this.description = description;
		this.text = text;
		this.labelColor = labelColor;
		this.background = background;
		this.edge = edge;
		this.shadow = shadow;
		this.padding = padding;
	}

	/** The kind for a saved id, old ones included; unknown values give the default (Panel). */
	public static StyleKind of(String id) {
		for (StyleKind k : values()) {
			if (k.id.equals(id)) {
				return k;
			}
		}
		String now = migrated(id);
		for (StyleKind k : values()) {
			if (k.id.equals(now)) {
				return k;
			}
		}
		return PANEL;
	}

	/** What an old kind id means now: Pill and Outline were panels, Bracket and Minimal plain text. */
	static String migrated(String old) {
		if ("swoop".equals(old) || "pill".equals(old) || "outline".equals(old)) {
			return "panel";
		}
		if ("classic".equals(old)) {
			return "box";
		}
		if ("minimal".equals(old) || "bracket".equals(old)) {
			return "text";
		}
		return old;
	}

	/** Whether the background opacity setting means anything for this kind. */
	public boolean hasBackground() {
		return this == PANEL || this == BOX;
	}

	public static String[] ids() {
		String[] out = new String[values().length];
		for (int i = 0; i < out.length; i++) {
			out[i] = values()[i].id;
		}
		return out;
	}

	public static String[] labels() {
		String[] out = new String[values().length];
		for (int i = 0; i < out.length; i++) {
			out[i] = values()[i].label;
		}
		return out;
	}
}
