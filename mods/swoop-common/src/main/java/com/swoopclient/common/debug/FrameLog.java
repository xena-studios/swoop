package com.swoopclient.common.debug;

/**
 * How long the last frames took, for the HUD. The same on every Minecraft version, where the
 * game's own record differs. Client thread only.
 */
public final class FrameLog {
	public static final FrameLog GAME = new FrameLog();

	private static final int FRAMES = 1000;
	/** Longer than any frame: the HUD wasn't being drawn (F1, a loading screen). */
	private static final long GAP_NANOS = 2_000_000_000L;

	private final long[] frames = new long[FRAMES];
	private final FrameStats stats = new FrameStats();
	private int next;
	private long last;

	/** Call once a frame. */
	public void frame(long nanos) {
		long took = nanos - last;
		if (last != 0 && took > 0 && took < GAP_NANOS) {
			frames[next] = took;
			next = (next + 1) % FRAMES;
		}
		last = nanos;
	}

	public FrameStats stats() {
		return stats.compute(frames, next, next);
	}
}
