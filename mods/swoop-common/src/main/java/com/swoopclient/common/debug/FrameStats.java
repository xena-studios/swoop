package com.swoopclient.common.debug;

/**
 * Frame-time statistics over Minecraft's frame-time ring buffer (nanoseconds per frame).
 * Allocation-free: call {@link #compute} each frame and read the fields.
 */
public final class FrameStats {
	/** Milliseconds. */
	public double minMs;
	public double avgMs;
	public double maxMs;
	/** Average FPS over the 1% slowest frames ("1% low"). */
	public double low1Fps;
	public int count;

	private long[] sorted = new long[0];

	/**
	 * Read the {@code samples} ring from {@code start} (oldest) up to, but not including,
	 * {@code end} (where the next sample goes). Zero samples are ignored.
	 */
	public FrameStats compute(long[] samples, int start, int end) {
		int n = samples.length;
		if (sorted.length != n) {
			sorted = new long[n];
		}
		count = 0;
		long min = Long.MAX_VALUE;
		long max = 0;
		long sum = 0;
		int i = Math.floorMod(start, n);
		int stop = Math.floorMod(end, n);
		for (int k = 0; k < n; k++) {
			if (k > 0 && i == stop) {
				break;
			}
			long v = samples[i];
			if (v > 0) {
				sorted[count++] = v;
				sum += v;
				min = Math.min(min, v);
				max = Math.max(max, v);
			}
			i = (i + 1) % n;
		}
		if (count == 0) {
			minMs = avgMs = maxMs = low1Fps = 0;
			return this;
		}
		minMs = min / 1e6;
		maxMs = max / 1e6;
		avgMs = sum / (double) count / 1e6;
		java.util.Arrays.sort(sorted, 0, count);
		int worst = Math.max(1, count / 100);
		long worstSum = 0;
		for (int k = count - worst; k < count; k++) {
			worstSum += sorted[k];
		}
		low1Fps = 1e9 / (worstSum / (double) worst);
		return this;
	}

	/** Frame time (nanoseconds) to frames per second, 0 for no sample. */
	public static double fps(long nanos) {
		return nanos <= 0 ? 0 : 1e9 / nanos;
	}
}
