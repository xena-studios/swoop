package com.swoopclient.common.waypoints;

/**
 * A named spot in one world and dimension ({@link Scope}). Positions are block coordinates.
 * The player's own and death waypoints are saved; server waypoints live only while connected.
 */
public final class Waypoint {
	public enum Kind {
		/** Made by the player. */
		USER,
		/** Where the player last died. */
		DEATH,
		/** Sent by the server (Swoop server API); never saved. */
		SERVER
	}

	private final String id;
	private final Kind kind;
	private String name;
	private int x;
	private int y;
	private int z;
	/** RGB, no alpha. */
	private int color;
	private boolean visible = true;

	public Waypoint(String id, Kind kind, String name, int x, int y, int z, int color) {
		if (id == null || id.isEmpty()) {
			throw new IllegalArgumentException("waypoint id is required");
		}
		this.id = id;
		this.kind = kind == null ? Kind.USER : kind;
		setName(name);
		setPos(x, y, z);
		setColor(color);
	}

	public String id() {
		return id;
	}

	public Kind kind() {
		return kind;
	}

	public String name() {
		return name;
	}

	/** Trimmed, at most {@link #MAX_NAME} characters; blank becomes "Waypoint". */
	public void setName(String name) {
		String n = name == null ? "" : name.trim();
		if (n.length() > MAX_NAME) {
			n = n.substring(0, MAX_NAME);
		}
		this.name = n.isEmpty() ? "Waypoint" : n;
	}

	public static final int MAX_NAME = 32;

	public int x() {
		return x;
	}

	public int y() {
		return y;
	}

	public int z() {
		return z;
	}

	public void setPos(int x, int y, int z) {
		this.x = x;
		this.y = y;
		this.z = z;
	}

	/** RGB. */
	public int color() {
		return color;
	}

	public void setColor(int rgb) {
		this.color = rgb & 0xFFFFFF;
	}

	public boolean visible() {
		return visible;
	}

	public void setVisible(boolean visible) {
		this.visible = visible;
	}

	/** Distance in blocks from a point to the centre of the waypoint's block. */
	public double distanceTo(double px, double py, double pz) {
		double dx = x + 0.5 - px;
		double dy = y + 0.5 - py;
		double dz = z + 0.5 - pz;
		return Math.sqrt(dx * dx + dy * dy + dz * dz);
	}

	@Override
	public String toString() {
		return name + " (" + x + ", " + y + ", " + z + ")";
	}
}
