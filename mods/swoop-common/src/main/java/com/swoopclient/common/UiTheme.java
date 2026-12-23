package com.swoopclient.common;

/**
 * How Swoop draws its menus (Swoop settings, Preferences, "Style"). The first two are Swoop's
 * own screens and share their layout and behaviour; they differ only in how things are painted.
 * <ul>
 * <li>{@link #SWOOP}: like the launcher: its typefaces, smooth rounded panels. The default.</li>
 * <li>{@link #PIXEL}: the same screens, chunky: Minecraft's pixel font and stepped edges, in
 * Swoop's colours.</li>
 * <li>{@link #CLASSIC}: Minecraft's own screens and widgets, so a resource pack's GUI textures
 * show. Shown as "Minecraft"; stored as "classic" so older configs keep their choice.</li>
 * </ul>
 */
public enum UiTheme {
	SWOOP("swoop", "Swoop", "Like the launcher."),
	PIXEL("pixel", "Pixel", "Chunky, with the pixel font."),
	CLASSIC("classic", "Minecraft", "Vanilla menus, for resource packs.");

	private final String id;
	private final String label;
	private final String description;

	UiTheme(String id, String label, String description) {
		this.id = id;
		this.label = label;
		this.description = description;
	}

	/** The value stored in config ({@code ui.theme}). */
	public String id() {
		return id;
	}

	public String label() {
		return label;
	}

	/** One line for the settings screen. */
	public String description() {
		return description;
	}

	/** True for the styles that draw Swoop's own screens (Swoop and Pixel). */
	public boolean ownScreens() {
		return this != CLASSIC;
	}

	/** The next style, for a control that cycles through them. */
	public UiTheme next() {
		return values()[(ordinal() + 1) % values().length];
	}

	/** Unknown or missing values fall back to Swoop. */
	public static UiTheme parse(String id) {
		for (UiTheme t : values()) {
			if (t.id.equalsIgnoreCase(id == null ? "" : id.trim())) {
				return t;
			}
		}
		return SWOOP;
	}
}
