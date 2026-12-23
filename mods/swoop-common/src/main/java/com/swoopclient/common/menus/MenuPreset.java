package com.swoopclient.common.menus;

/**
 * A starting arrangement for a menu. The player can move things around on top of any of them;
 * those changes are kept per preset, so switching presets never loses them.
 */
public enum MenuPreset {
	/** Vanilla's positions: a column of buttons under the logo. */
	CLASSIC("classic", "Classic", "Buttons where Minecraft puts them."),
	/** A panel in the middle, under the logo (the default). */
	CENTRED("centred", "Centred", "A panel in the middle, under the logo."),
	/** A button column on the left, with cards on the right. */
	SIDEBAR("sidebar", "Sidebar", "A column on the left, with servers on the right."),
	/** The logo in the middle and an icon bar along the bottom. */
	DOCK("dock", "Dock", "An icon bar along the bottom."),
	/** A small stack with no panel, for small windows. */
	COMPACT("compact", "Compact", "A small stack, for small windows.");

	private final String id;
	private final String label;
	private final String description;

	MenuPreset(String id, String label, String description) {
		this.id = id;
		this.label = label;
		this.description = description;
	}

	public String id() {
		return id;
	}

	public String label() {
		return label;
	}

	public String description() {
		return description;
	}

	/** Unknown or missing values fall back to Centred. */
	public static MenuPreset parse(String id) {
		for (MenuPreset p : values()) {
			if (p.id.equals(id)) {
				return p;
			}
		}
		return CENTRED;
	}

	public static String[] ids() {
		MenuPreset[] all = values();
		String[] out = new String[all.length];
		for (int i = 0; i < all.length; i++) {
			out[i] = all[i].id;
		}
		return out;
	}

	public static String[] labels() {
		MenuPreset[] all = values();
		String[] out = new String[all.length];
		for (int i = 0; i < all.length; i++) {
			out[i] = all[i].label;
		}
		return out;
	}
}
