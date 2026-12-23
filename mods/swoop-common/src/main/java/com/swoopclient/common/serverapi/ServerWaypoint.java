package com.swoopclient.common.serverapi;

/** A waypoint a server placed for the player. Removed when the player leaves the server. */
public final class ServerWaypoint {
	public final String id;
	public final String name;
	public final int x;
	public final int y;
	public final int z;
	/** RGB, e.g. 0xF5A524. */
	public final int color;
	/** World (dimension) name the server uses, or "" for any. */
	public final String world;

	public ServerWaypoint(String id, String name, int x, int y, int z, int color, String world) {
		this.id = id;
		this.name = name;
		this.x = x;
		this.y = y;
		this.z = z;
		this.color = color & 0xFFFFFF;
		this.world = world == null ? "" : world;
	}

	@Override
	public String toString() {
		return name + " (" + x + ", " + y + ", " + z + ")";
	}
}
