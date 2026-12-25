package com.swoopclient.common.hud;

/** A stopwatch on one key: start, stop, clear. */
public final class Stopwatch {
	public static final Stopwatch INSTANCE = new Stopwatch();

	private boolean running;
	private long since;
	private long stoppedAt;

	public void press(long nowMillis) {
		if (running) {
			running = false;
			stoppedAt = nowMillis - since;
		} else if (stoppedAt > 0) {
			stoppedAt = 0;
		} else {
			running = true;
			since = nowMillis;
		}
	}

	public long millis(long nowMillis) {
		return running ? nowMillis - since : stoppedAt;
	}
}
