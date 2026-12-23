package com.swoopclient.common.menus;

/** What's drawn behind a menu. */
public enum MenuBackground {
	/** Swoop's animated backdrop. */
	SWOOP("swoop", "Swoop"),
	/** The world: live and dimmed in the pause menu, the last one you played (blurred) on the title screen. */
	WORLD("world", "World"),
	/** One flat colour. */
	SOLID("solid", "Solid colour"),
	/** A picture from config/swoop/backgrounds. */
	IMAGE("image", "Picture");

	private final String id;
	private final String label;

	MenuBackground(String id, String label) {
		this.id = id;
		this.label = label;
	}

	public String id() {
		return id;
	}

	public String label() {
		return label;
	}

	public MenuBackground next() {
		MenuBackground[] all = values();
		return all[(ordinal() + 1) % all.length];
	}

	public static MenuBackground parse(String id, MenuBackground fallback) {
		for (MenuBackground b : values()) {
			if (b.id.equals(id)) {
				return b;
			}
		}
		return fallback;
	}
}
