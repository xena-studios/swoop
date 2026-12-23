package com.swoopclient.common.social;

/**
 * What happens after asking the launcher to accept an invite. Called on the bridge thread (or
 * at once, on the caller's thread, when there's no launcher to ask), so hand the work to the
 * client thread.
 */
public interface JoinHandler {
	/** Connect the game to this server. */
	void join(String server);

	/** It didn't work; {@code message} is a sentence for the player. */
	void failed(String message);
}
