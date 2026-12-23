package com.swoopclient.common.social;

/** A friend as the launcher describes them over the bridge. Immutable. */
public final class Friend {
	public static final String OFFLINE = "offline";
	public static final String ONLINE = "online";
	public static final String IN_GAME = "in_game";

	private final String uuid;
	private final String name;
	private final String state;
	private final String server;

	public Friend(String uuid, String name, String state, String server) {
		this.uuid = uuid;
		this.name = name;
		this.state = state == null ? OFFLINE : state;
		this.server = server;
	}

	/** 32 lowercase hex characters. */
	public String uuid() {
		return uuid;
	}

	/** Their Minecraft name, or null when the launcher didn't know it. */
	public String name() {
		return name;
	}

	/** {@link #OFFLINE}, {@link #ONLINE} (in the launcher) or {@link #IN_GAME}. */
	public String state() {
		return state;
	}

	/** The server they're on, when they share it; else null. */
	public String server() {
		return server;
	}

	/** Where they are, for the Friends screen: "On pvp.example.net", "In a game", "In the launcher", "Offline". */
	public String where() {
		if (IN_GAME.equals(state)) {
			return server != null && !server.isEmpty() ? "On " + server : "In a game";
		}
		return ONLINE.equals(state) ? "In the launcher" : "Offline";
	}

	public boolean online() {
		return !OFFLINE.equals(state);
	}

	@Override
	public String toString() {
		return "Friend{" + name + " " + state + (server == null ? "" : " " + server) + "}";
	}
}
