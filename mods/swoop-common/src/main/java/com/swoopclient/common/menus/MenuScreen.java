package com.swoopclient.common.menus;

/** The menus whose layout a player can change. */
public enum MenuScreen {
	TITLE("title", "Title screen"),
	PAUSE("pause", "Pause menu");

	private final String id;
	private final String label;

	MenuScreen(String id, String label) {
		this.id = id;
		this.label = label;
	}

	public String id() {
		return id;
	}

	public String label() {
		return label;
	}
}
