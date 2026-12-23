package com.swoopclient.common.menus;

import com.google.gson.JsonObject;

/**
 * One button in a menu: a built-in one (Singleplayer, Options, ...) or a shortcut the player
 * added (join a server, open a world, ...).
 */
public final class MenuItem {
	public enum Kind {
		/** A button the menu always has; {@link #id} says which. */
		BUILTIN("builtin"),
		/** Join a server; {@link #arg} is its address. */
		JOIN_SERVER("join"),
		/** Open a singleplayer world; {@link #arg} is its folder name. */
		OPEN_WORLD("world"),
		/** Open Swoop settings. */
		SWOOP_SETTINGS("settings"),
		/** Open the screenshots folder. */
		SCREENSHOTS("screenshots");

		private final String id;

		Kind(String id) {
			this.id = id;
		}

		public String id() {
			return id;
		}

		static Kind parse(String id) {
			for (Kind k : values()) {
				if (k.id.equals(id)) {
					return k;
				}
			}
			return null;
		}
	}

	public final String id;
	public final Kind kind;
	/** Shortcut target (server address or world folder); empty for the rest. */
	public final String arg;
	/** Shortcut label; built-in buttons take their label from the game. */
	public final String label;
	/** The menu's main action, drawn in swoop. */
	public final boolean primary;
	/** Shares a row with the next half-width button where the layout pairs buttons. */
	public final boolean half;
	/** Which pixel icon to draw where the layout shows icons. */
	public final String icon;
	public boolean hidden;
	/** Where the player dragged it, or null to let the layout decide. */
	public Placement placement;

	public MenuItem(String id, Kind kind, String arg, String label, boolean primary, boolean half, String icon) {
		this.id = id;
		this.kind = kind;
		this.arg = arg == null ? "" : arg;
		this.label = label == null ? "" : label;
		this.primary = primary;
		this.half = half;
		this.icon = icon == null ? "" : icon;
	}

	/** Ids of buttons another mod put in the menu start with this (then the button's label key). */
	public static final String OTHER_MOD = "btn-";

	public static MenuItem builtin(String id, boolean primary, boolean half, String icon) {
		return new MenuItem(id, Kind.BUILTIN, "", "", primary, half, icon);
	}

	public boolean isShortcut() {
		return kind != Kind.BUILTIN;
	}

	/** A button another mod put in the menu (kept in the saved order once the player moves or hides it). */
	public boolean isOtherMod() {
		return kind == Kind.BUILTIN && id.startsWith(OTHER_MOD);
	}

	public MenuItem copy() {
		MenuItem c = new MenuItem(id, kind, arg, label, primary, half, icon);
		c.hidden = hidden;
		c.placement = placement;
		return c;
	}

	JsonObject toJson() {
		JsonObject o = new JsonObject();
		o.addProperty("id", id);
		if (isShortcut()) {
			o.addProperty("kind", kind.id());
			o.addProperty("arg", arg);
			o.addProperty("label", label);
		} else if (isOtherMod() && !label.isEmpty()) {
			o.addProperty("label", label);
		}
		if (hidden) {
			o.addProperty("hidden", true);
		}
		if (placement != null) {
			o.add("at", placement.toJson());
		}
		return o;
	}

	/** A saved shortcut, or null if the entry is broken. Built-in entries are read by {@link MenuLayout}. */
	static MenuItem shortcutFromJson(JsonObject o) {
		Kind kind = o.has("kind") ? Kind.parse(o.get("kind").getAsString()) : null;
		if (kind == null || kind == Kind.BUILTIN || !o.has("id")) {
			return null;
		}
		String arg = o.has("arg") ? o.get("arg").getAsString() : "";
		String label = o.has("label") ? o.get("label").getAsString() : "";
		return new MenuItem(o.get("id").getAsString(), kind, arg, label, false, false, iconFor(kind));
	}

	static String iconFor(Kind kind) {
		switch (kind) {
			case JOIN_SERVER:
				return "server";
			case OPEN_WORLD:
				return "world";
			case SWOOP_SETTINGS:
				return "swoop";
			case SCREENSHOTS:
				return "folder";
			default:
				return "";
		}
	}
}
