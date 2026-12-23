package com.swoopclient.mc.debug;

/**
 * 1.8 and 1.8.1 keep no frame times (1.8.2 added MetricsData). Better F3's graphs read this instead: the
 * same ring of 240 frame lengths in nanoseconds, with 1.8's names, filled by FrameTimesMixin.
 */
public final class FrameTimes {
	public static final FrameTimes INSTANCE = new FrameTimes();

	private final long[] samples = new long[240];
	private int startIndex;
	private int sampleCount;
	private int writeIndex;
	private long last;

	/** Called at the start of each frame. */
	public void frame() {
		long now = System.nanoTime();
		if (last != 0) {
			pushSample(now - last);
		}
		last = now;
	}

	public void pushSample(long time) {
		samples[writeIndex] = time;
		writeIndex++;
		if (writeIndex == 240) {
			writeIndex = 0;
		}
		if (sampleCount < 240) {
			startIndex = 0;
			sampleCount++;
		} else {
			startIndex = wrapIndex(writeIndex + 1);
		}
	}

	public int getStartIndex() {
		return startIndex;
	}

	public int getCurrentIndex() {
		return writeIndex;
	}

	public int wrapIndex(int index) {
		return index % 240;
	}

	public long[] getSamples() {
		return samples;
	}
}
