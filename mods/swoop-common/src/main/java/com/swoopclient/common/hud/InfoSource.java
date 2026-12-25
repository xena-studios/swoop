package com.swoopclient.common.hud;

/** What {@link InfoReader} asks the game for. Everything but {@link #inWorld} is only asked in a world. */
public interface InfoSource {
	boolean inWorld();

	/** The server hides positions from this player (reducedDebugInfo). */
	boolean positionHidden();

	double x();

	double z();

	/** Degrees, any number of turns. */
	float yaw();

	float pitch();

	/** -1 the Nether, 0 the Overworld, anything else another dimension. */
	int dimension();

	/** The world's age in day ticks (24000 a day). */
	long dayTime();

	/** Block light where the player stands, 0 to 15. */
	int blockLight();

	/** The joined server's address, or null in singleplayer. */
	String server();

	/** Players in the server's list, you included. */
	int online();

	float saturation();

	int xpNeededForLevel();

	/** How much of the level is done, 0 to 1. */
	float xpProgress();

	/** Arrows of every kind in the inventory. */
	int arrows();

	int totems();

	/** How many of the held item the inventory holds; 0 with an empty hand. */
	int heldItems();

	/** Empty slots of the inventory's 36. */
	int freeSlots();
}
