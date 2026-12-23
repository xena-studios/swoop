package com.swoopclient.common;

/** Where a module is listed in Swoop settings. */
public enum Category {
	HUD("HUD"),
	PVP("PvP"),
	VISUAL("Visual"),
	PERFORMANCE("Performance"),
	QOL("Quality of life"),
	MENUS("Menus");

	private final String label;

	Category(String label) {
		this.label = label;
	}

	public String label() {
		return label;
	}
}
