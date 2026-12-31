package com.swoopclient.common.hud;

/**
 * The HUD elements that are one labelled value ("Light 7"). The same list on every Minecraft
 * version: each one's id, names and place are here, {@link InfoReader} works out its text, and
 * each mod only answers {@link InfoSource}'s questions.
 * <p>
 * All off by default, in two columns either side of the middle, so several can be switched on
 * without covering each other or the elements that are on from the start, down to a 854x480
 * window at the largest GUI scale it allows. The row at 0.08 is left to the compass.
 */
public enum InfoElement {
	LOW_FPS("lowfps", "1% low FPS", "1% low", "Your frame rate in the slowest moments, which is what a stutter feels like.", "88 FPS", 0.27, 0.72, false),
	FRAME_TIME("frametime", "Frame time", "Frame", "How long each frame takes to draw.", "6.9 ms", 0.27, 0.79, false),
	TPS("tps", "Server TPS", "TPS", "How well the server is keeping up. 20 is full speed.", "20.0", 0.66, 0.72, false),
	MEMORY("memory", "Memory", "Memory", "How much of the memory given to the game is in use.", "41%", 0.27, 0, false),
	SESSION("session", "Session time", "Session", "How long the game has been running.", "1:24:05", 0.27, 0.16, false),
	STOPWATCH("stopwatch", "Stopwatch", "Stopwatch", "Starts, stops and clears with one key, which you pick in Controls.", "0:12.4", 0.27, 0.24, false),
	SERVER("server", "Server address", "Server", "The address of the server you're on.", "play.example.net", 0.27, 0.32, true),
	ONLINE("online", "Players online", "Online", "How many players are in the server's player list.", "24", 0.27, 0.4, true),
	WORLD_TIME("worldtime", "World time", "World time", "The time of day in the world. The sun rises around 6:00.", "14:30", 0.27, 0.48, true),
	DAY("day", "Day counter", "Day", "How many days the world has seen.", "12", 0.27, 0.56, true),
	LIGHT("light", "Light level", "Light", "The light from torches and other blocks where you stand.", "7", 0.27, 0.64, true),

	SPEED("speed", "Speed", "Speed", "How fast you're moving over the ground, in blocks per second.", "5.6 b/s", 0.73, 0, true),
	ROTATION("rotation", "Rotation", "Rotation", "The exact direction you're looking, as yaw and pitch.", "-90.0 / 12.5", 0.66, 0.16, true),
	NETHER_COORDS("nethercoords", "Nether coordinates", "Nether", "Where you'd come out through a portal, in the Nether or the Overworld.", "16, -43", 0.66, 0.24, true),
	SATURATION("saturation", "Saturation", "Saturation", "The hidden food value that's used up before your hunger bar.", "12.8", 0.66, 0.32, true),
	XP("xp", "XP to next level", "Next level", "How much more XP you need for the next level.", "37 XP", 0.66, 0.4, true),
	ARROWS("arrows", "Arrow count", "Arrows", "How many arrows you're carrying.", "64", 0.66, 0.48, true),
	HELD_ITEMS("helditems", "Held item count", "Held item", "How many of the item in your hand you're carrying in total.", "192", 0.66, 0.56, true),
	TOTEMS("totems", "Totem count", "Totems", "How many totems of undying you're carrying.", "3", 0.66, 0.64, true),
	FREE_SLOTS("freeslots", "Free slots", "Free slots", "How many inventory slots are empty.", "9", 0.66, 0.79, true);

	public final String id;
	public final String title;
	public final String label;
	public final String description;
	/** Shown in the HUD editor when there's nothing real to show. */
	public final String sample;
	public final double x;
	public final double y;
	public final boolean serverBlockable;

	InfoElement(String id, String title, String label, String description, String sample, double x, double y, boolean serverBlockable) {
		this.id = id;
		this.title = title;
		this.label = label;
		this.description = description;
		this.sample = sample;
		this.x = x;
		this.y = y;
		this.serverBlockable = serverBlockable;
	}
}
