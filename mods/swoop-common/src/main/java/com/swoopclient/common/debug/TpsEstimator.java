package com.swoopclient.common.debug;

/**
 * Estimates a server's ticks per second from how fast its world time advances.
 * <p>
 * Feed it only the times the server sends (every 20 server ticks), stamped when they arrive:
 * the client also advances its world time itself each tick, which says nothing about the
 * server. The estimate compares the world time now with the world time a few seconds ago
 * against the wall clock in between. It reports
 * nothing until enough time has passed, and caps at 20 (a server can't run faster than that).
 * The daylight cycle being off doesn't matter: total world time always advances.
 */
public final class TpsEstimator {
	/** The server being played on, for F3 and the HUD. */
	public static final TpsEstimator SERVER = new TpsEstimator();

	private static final int SLOTS = 16;
	/** Compare against a sample at least this old. */
	private static final long WINDOW_NANOS = 5_000_000_000L;
	/** And never older than this (after a pause, start fresh). */
	private static final long MAX_AGE_NANOS = 15_000_000_000L;

	private final long[] times = new long[SLOTS];
	private final long[] ticks = new long[SLOTS];
	private int head;
	private int size;
	private long lastTicks = Long.MIN_VALUE;
	private double tps = Double.NaN;

	/** Forget everything (a new world or server). */
	public synchronized void reset() {
		head = 0;
		size = 0;
		lastTicks = Long.MIN_VALUE;
		tps = Double.NaN;
	}

	/** Record the world time {@code worldTicks} seen at {@code nanos}; call for each time the server sends. */
	public synchronized void sample(long worldTicks, long nanos) {
		if (worldTicks == lastTicks) {
			return; // no new time from the server yet
		}
		if (lastTicks != Long.MIN_VALUE && worldTicks < lastTicks) {
			reset(); // time went backwards: another world
		}
		lastTicks = worldTicks;
		times[head] = nanos;
		ticks[head] = worldTicks;
		head = (head + 1) % SLOTS;
		size = Math.min(SLOTS, size + 1);

		// The newest sample at least WINDOW old.
		for (int k = 1; k < size; k++) {
			int i = Math.floorMod(head - 1 - k, SLOTS);
			long age = nanos - times[i];
			if (age > MAX_AGE_NANOS) {
				break;
			}
			if (age >= WINDOW_NANOS) {
				double rate = (worldTicks - ticks[i]) / (age / 1e9);
				tps = Math.max(0, Math.min(20, rate));
				return;
			}
		}
	}

	/** The estimate, or NaN while there isn't enough data. */
	public synchronized double tps() {
		return tps;
	}
}
